/** Only tenant 1 is enabled until every legacy SQL path is tenant-scoped and isolation tests pass. */
export const isTenantEnabled = (tenantId: number): boolean =>
  Number.isSafeInteger(tenantId) && tenantId === 1;
