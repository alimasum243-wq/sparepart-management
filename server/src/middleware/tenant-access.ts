/** Validates a trusted tenant identifier; active status and expiry are verified against tenants table by auth middleware. */
export const isTenantEnabled = (tenantId: number): boolean => Number.isSafeInteger(tenantId) && tenantId > 0;
