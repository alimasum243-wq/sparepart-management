-- 035_user_oauth_identities.sql
-- Additive, idempotent OAuth identity mapping. No changes to existing user/session rows.
-- provider_user_id is globally unique per provider to prevent cross-tenant identity reuse.

CREATE TABLE IF NOT EXISTS user_oauth_identities (
  id BIGINT NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  provider VARCHAR(16) NOT NULL,
  provider_user_id VARCHAR(191) NOT NULL,
  email VARCHAR(190) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_oauth_provider_identity (provider, provider_user_id),
  KEY idx_user_oauth_tenant_user (tenant_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
