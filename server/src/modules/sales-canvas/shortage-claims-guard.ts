import type { RequestHandler } from 'express';

export const SHORTAGE_CLAIMS_DISABLED_MESSAGE =
  'Fitur klaim kekurangan dinonaktifkan sementara sampai perlakuan akuntansinya ditetapkan.';

export function shortageClaimsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ENABLE_SHORTAGE_CLAIMS === 'true';
}

export const requireShortageClaimsEnabled: RequestHandler = (_req, res, next) => {
  if (!shortageClaimsEnabled()) {
    return res.status(403).json({
      ok: false,
      enabled: false,
      message: SHORTAGE_CLAIMS_DISABLED_MESSAGE,
    });
  }
  return next();
};
