-- Password recovery OTPs are one-time, hashed, expiring, and attempt-limited.
CREATE TABLE IF NOT EXISTS auth_password_reset_tokens (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  code_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  attempts INT NOT NULL DEFAULT 0,
  locked_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_auth_password_reset_user (user_id, consumed_at, expires_at),
  KEY idx_auth_password_reset_expiry (expires_at)
) ENGINE=InnoDB;

-- Upgrade a previously-created draft table safely if it predates persistent OTP lockout.
ALTER TABLE auth_password_reset_tokens ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0;
ALTER TABLE auth_password_reset_tokens ADD COLUMN IF NOT EXISTS locked_at DATETIME NULL;
