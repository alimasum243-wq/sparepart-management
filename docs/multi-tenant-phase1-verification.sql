-- Multi-Tenant Phase 1: read-only verification queries.
-- Run SELECT statements in TiDB Cloud before approving/merging migration 030.
-- These queries do not modify schema or data. Do NOT execute migration DDL here.

-- 1) Preflight: record current row counts before migration.
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'auth_sessions', COUNT(*) FROM auth_sessions
UNION ALL SELECT 'audit_logs', COUNT(*) FROM audit_logs;

-- 2) Preflight: inspect current username indexes before replacing global uniqueness.
SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE,
       GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE
ORDER BY INDEX_NAME;

-- 3) Post-migration: Tenant #1 must be Hj. Umiyati with DISTRIBUTOR plan.
SELECT id, tenant_code, business_name, plan_tier, status, expires_at
FROM tenants WHERE id = 1;

-- 4) Post-migration: existing rows must remain assigned to Tenant #1.
SELECT 'users' AS table_name, COUNT(*) AS rows_total,
       SUM(tenant_id = 1) AS tenant_1_rows, SUM(tenant_id <> 1 OR tenant_id IS NULL) AS unexpected_rows
FROM users
UNION ALL
SELECT 'auth_sessions', COUNT(*), SUM(tenant_id = 1), SUM(tenant_id <> 1 OR tenant_id IS NULL) FROM auth_sessions
UNION ALL
SELECT 'audit_logs', COUNT(*), SUM(tenant_id = 1), SUM(tenant_id <> 1 OR tenant_id IS NULL) FROM audit_logs;

-- 5) Post-migration: required tenant columns and indexes.
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('users', 'auth_sessions', 'audit_logs')
  AND COLUMN_NAME = 'tenant_id'
ORDER BY TABLE_NAME;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE,
       GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS indexed_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND ((TABLE_NAME = 'users' AND INDEX_NAME IN ('uq_users_username', 'uq_users_tenant_username', 'idx_users_tenant_id'))
    OR (TABLE_NAME = 'auth_sessions' AND INDEX_NAME = 'idx_auth_sessions_tenant_id')
    OR (TABLE_NAME = 'audit_logs' AND INDEX_NAME = 'idx_audit_logs_tenant_id'))
GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE
ORDER BY TABLE_NAME, INDEX_NAME;

-- 6) Post-migration: there must be no duplicate username within a tenant.
SELECT tenant_id, username, COUNT(*) AS duplicate_count
FROM users
GROUP BY tenant_id, username
HAVING COUNT(*) > 1;

-- Expected: query 6 returns zero rows; query 4 unexpected_rows is zero.
-- If Tenant #1 identity or row counts are unexpected, STOP and do not merge/apply.
