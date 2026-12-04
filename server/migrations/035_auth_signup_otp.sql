-- Registration OTP storage: hashed OTPs, expiry, bounded attempts, and one-time verification tokens.
CREATE TABLE IF NOT EXISTS auth_signup_otp_tokens (
 id BIGINT NOT NULL AUTO_INCREMENT,
 email VARCHAR(190) NOT NULL,
 phone VARCHAR(20) NOT NULL,
 code_hash CHAR(64) NOT NULL,
 expires_at DATETIME NOT NULL,
 attempts INT NOT NULL DEFAULT 0,
 locked_at DATETIME NULL,
 consumed_at DATETIME NULL,
 verification_token_hash CHAR(64) NULL,
 verification_expires_at DATETIME NULL,
 verification_token_used_at DATETIME NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (id),
 KEY idx_auth_signup_email_phone (email, phone, consumed_at, expires_at),
 KEY idx_auth_signup_verification (verification_token_hash, verification_expires_at)
) ENGINE=InnoDB;
