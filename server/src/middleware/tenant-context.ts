import type { Request, Response, NextFunction } from 'express';

type TenantIdentity = { tenantId?: number };
export type TenantRequest = Request & {
  tenantId?: number;
  identity?: TenantIdentity;
};

/**
 * Must run after authMiddleware. It refuses requests without the tenant
 * resolved from the active database user/session; request headers and token
 * payloads are never accepted as tenant authorities.
 */
export function tenantContextMiddleware(req: TenantRequest, res: Response, next: NextFunction): void {
  const authenticatedTenantId = Number(req.identity?.tenantId);
  const requestTenantId = Number(req.tenantId);

  if (!Number.isSafeInteger(authenticatedTenantId) || authenticatedTenantId <= 0 ||
      requestTenantId !== authenticatedTenantId) {
    res.status(401).json({ ok: false, message: 'Konteks tenant tidak valid. Silakan login kembali.' });
    return;
  }

  req.tenantId = authenticatedTenantId;
  next();
}
