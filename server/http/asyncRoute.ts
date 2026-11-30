import type { NextFunction, Request, Response } from 'express';

/**
 * Express 4 does not forward a rejected promise from an async handler. Without this
 * wrapper a rejection becomes an unhandled rejection, which ends the Node process.
 * The wrapper passes the rejection to next(), so the JSON error handler answers.
 */
export function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => unknown,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    Promise.resolve()
      .then(() => handler(req, res, next))
      .catch(next);
  };
}
