import { Router, type Request, type Response } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import { createReadApi } from './readApi';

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

function asBoolean(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error('Expected a boolean environment value');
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
    router.use(createReadApi(db, { adminToken: env.ADMIN_TOKEN || undefined }));
  } else {
    router.use((_req: Request, res: Response) => {
      res.status(404).json({ success: false, error: { code: 'not_found', message: 'resource not found' } });
    });
  }

  return router;
}
