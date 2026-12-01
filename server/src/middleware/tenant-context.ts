import type { Request, Response, NextFunction } from 'express';

export type TenantRequest = Request & { tenantId?: number };

/** Tenant identity is populated only by authMiddleware after reading users. */
export function tenantContextMiddleware(_req: TenantRequest, _res: Response, next: NextFunction): void {
  next();
}
