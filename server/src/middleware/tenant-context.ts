import type { Request, Response, NextFunction } from 'express';

export type TenantRequest = Request & { tenantId?: string };

/** Adds the current single-tenant compatibility context. This does not alter SQL or schema. */
export function tenantContextMiddleware(req: TenantRequest, _res: Response, next: NextFunction): void {
  req.tenantId = 'default-tenant';
  next();
}
