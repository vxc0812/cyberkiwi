import { Router, type Request, type Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { PrismaClient } from '../../generated/prisma/client';
import { createReadApi, sendError } from './readApi';
import { principalOf } from '../auth/middleware';

export interface RawReadApiEnvironment {
  NODE_ENV?: string;
  PUBLIC_BRIEFING_DEPLOYMENT?: string;
  ENABLE_RAW_READ_API?: string;
  ADMIN_TOKEN?: string;
}

export interface RawReadApiConfig {
  enabled: boolean;
  publicBriefingDeployment: boolean;
}

const READ_API_WINDOW_MS = 60 * 1000;
const READ_API_MAX_REQUESTS = 60;
const PUBLIC_BRIEFING_LIMIT = 20;

function asBoolean(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error('Expected a boolean environment value');
}

/** Anonymous access is limited to the current headline page; filters and detail routes stay private. */
export function isPublicBriefingRequest(req: Request): boolean {
  if (req.method !== 'GET' || req.path !== '/public/headlines') return false;
  const keys = Object.keys(req.query);
  if (keys.some((key) => key !== 'limit')) return false;
  const rawLimit = req.query.limit;
  if (rawLimit === undefined) return true;
  if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit)) return false;
  const limit = Number(rawLimit);
  return limit >= 1 && limit <= PUBLIC_BRIEFING_LIMIT;
}

/**
 * Raw ingestion clusters are never mounted implicitly. Local development opts
 * in through the dev launcher; internal deployments must set the flag directly.
 * Public deployments remain protected by the separate deployment guard.
 */
export function rawReadApiConfig(env: RawReadApiEnvironment = process.env): RawReadApiConfig {
  const isProduction = env.NODE_ENV === 'production';
  const publicBriefingDeployment = asBoolean(env.PUBLIC_BRIEFING_DEPLOYMENT) ?? isProduction;
  const requested = asBoolean(env.ENABLE_RAW_READ_API) === true;
  return {
    enabled: requested && !publicBriefingDeployment,
    publicBriefingDeployment,
  };
}

/**
 * Mounts the raw read API only for an explicitly non-public deployment. The
 * fallback is deliberately JSON 404s so the production SPA does not turn an
 * accidental raw API request into an HTML 200 response.
 */
export function createRawReadApiBoundary(
  db: PrismaClient,
  env: RawReadApiEnvironment = process.env,
): Router {
  const router = Router();
  const config = rawReadApiConfig(env);

  if (config.enabled) {
    // The global API limiter protects anonymous traffic by IP. This second limiter keys authenticated
    // reads by user, so one signed-in user's burst cannot consume another user's quota behind a proxy.
    router.use(rateLimit({
      windowMs: READ_API_WINDOW_MS,
      max: READ_API_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req, res) => {
        const principal = principalOf(res);
        return principal ? `read-user:${principal.userId}` : `read-ip:${ipKeyGenerator(req.ip || 'unknown')}`;
      },
      message: { success: false, error: { code: 'rate_limited', message: 'Too many read requests, please slow down' } },
    }));
    router.use((req: Request, res: Response, next) => {
      if (!principalOf(res) && !isPublicBriefingRequest(req)) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(401).json({ success: false, error: { code: 'unauthorized', message: 'missing or invalid credentials' } });
        return;
      }
      next();
    });
    router.use((req: Request, res: Response, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        sendError(res, 'method_not_allowed');
        return;
      }
      next();
    });
    router.use(createReadApi(db, { adminToken: env.ADMIN_TOKEN || undefined }));
  } else {
    router.use((_req: Request, res: Response) => {
      res.status(404).json({ success: false, error: { code: 'not_found', message: 'resource not found' } });
    });
  }

  return router;
}
