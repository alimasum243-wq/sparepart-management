import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const recoverySource=readFileSync("src/modules/auth/recovery.ts","utf8");
const migration=readFileSync("migrations/032_auth_password_reset_tokens.sql","utf8");
const index=readFileSync("src/index.ts","utf8");

test("public auth recovery endpoints are mounted before authenticated owner routes",()=>{
 assert.match(index,/app\.use\("\/api", authRecoveryRouter\);\s*app\.use\("\/api", distributorRouter\);/);
 assert.match(recoverySource,/router\.post\('\/auth\/request-access'/);
 assert.match(recoverySource,/router\.post\('\/auth\/forgot-password'/);
 assert.match(recoverySource,/router\.post\('\/auth\/reset-password'/);
});

test("password reset OTP is hashed, expiring, one-time and revokes sessions",()=>{
 assert.match(recoverySource,/createHash\('sha256'\)/);
 assert.match(recoverySource,/INTERVAL 10 MINUTE/);
 assert.match(recoverySource,/consumed_at IS NULL/);
 assert.match(recoverySource,/UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP/);
 assert.match(recoverySource,/PASSWORD_RESET/);
 assert.match(migration,/code_hash CHAR\(64\)/);
 assert.match(migration,/expires_at DATETIME NOT NULL/);
 assert.match(migration,/consumed_at DATETIME NULL/);
 assert.match(migration,/attempts INT NOT NULL DEFAULT 0/);
 assert.match(migration,/locked_at DATETIME NULL/);
 assert.match(recoverySource,/attempts\)>=5/);
 assert.match(recoverySource,/forgot-user:/);
 assert.doesNotMatch(recoverySource,/tenant_id=1/);
});

test("access request cannot set roles or create a login directly",()=>{
 const handler=recoverySource.slice(recoverySource.indexOf("router.post('/auth/request-access'"),recoverySource.indexOf("router.post('/auth/forgot-password'"));
 assert.doesNotMatch(handler,/INSERT INTO users/);
 assert.doesNotMatch(handler,/role\s*:/i);
 assert.match(handler,/AUTH_ACCESS_REQUEST_TO/);
});
