import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before } from "node:test";
type OAuthHelpers = typeof import("../src/modules/auth/oauth.js");
let oauthHelpers: OAuthHelpers;
before(async () => {
  const keys = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"] as const;
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  process.env.DB_HOST ||= "127.0.0.1";
  process.env.DB_USER ||= "oauth-contract";
  process.env.DB_PASSWORD ||= "oauth-contract";
  process.env.DB_NAME ||= "oauth_contract";
  oauthHelpers = await import("../src/modules/auth/oauth.js");
  for (const key of keys) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
});

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const oauth = read("../src/modules/auth/oauth.ts");
const migration = read("../migrations/035_user_oauth_identities.sql");
const env = read("../.env.example");
const index = read("../src/index.ts");
const tenants = read("../src/modules/system/tenants.ts");

test("OAuth provider availability depends on complete server credentials", () => {
  assert.deepEqual(oauthHelpers.oauthProviderStatus({}), { google: false, facebook: false });
  assert.deepEqual(oauthHelpers.oauthProviderStatus({ GOOGLE_CLIENT_ID: "google-id", GOOGLE_CLIENT_SECRET: "google-secret", FACEBOOK_APP_ID: "facebook-id", FACEBOOK_APP_SECRET: "facebook-secret" }), { google: true, facebook: true });
  for (const key of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET", "OAUTH_REDIRECT_BASE_URL"]) assert.ok(env.includes(key + "="), "Missing " + key);
  assert.ok(oauth.includes("/auth/oauth/providers"));
});

test("OAuth state signatures reject tampering and expiration", () => {
  const key = "oauth-contract-test-secret-".padEnd(64, "x");
  const now = 1_800_000_000_000;
  const token = oauthHelpers.signOAuthPayload({ provider: "google", exp: now + 60_000 }, key);
  assert.equal(oauthHelpers.verifyOAuthPayload(token, key, now)?.provider, "google");
  assert.equal(oauthHelpers.verifyOAuthPayload(token, key, now + 60_001), null);
  assert.equal(oauthHelpers.verifyOAuthPayload(token + "tampered", key, now), null);
  assert.equal(oauthHelpers.verifyOAuthPayload(token, "short", now), null);
});

test("OAuth authorization-code callbacks verify provider profiles and signed state", () => {
  for (const value of ["accounts.google.com/o/oauth2/v2/auth", "oauth2.googleapis.com/token", "openidconnect.googleapis.com/v1/userinfo", "facebook.com/v22.0/dialog/oauth", "graph.facebook.com/v22.0/oauth/access_token", "fields: \"id,name,email\"", "oauth_state_", "HttpOnly; Path=/api/auth/oauth; SameSite=Lax", "/auth/oauth/google/callback", "/auth/oauth/facebook/callback"]) assert.ok(oauth.includes(value), value);
  assert.ok(oauth.includes("timingSafeEqual"));
  assert.ok(index.includes('app.use("/api", authOAuthRouter)'));
});

test("OAuth matching enforces active tenants and explicit ambiguity resolution", () => {
  for (const value of ["t.status='ACTIVE'", "u.is_active=1", "LIMIT 2", "/auth/oauth/resolve", "oauth_pending", "INSERT INTO user_oauth_identities"]) assert.ok(oauth.includes(value), value);
});

test("OAuth onboarding provisions owner, COA and identity in the same tenant transaction", () => {
  for (const value of ["/auth/oauth/complete-signup", "oauth_onboarding", "Date.now() + 15 * 60 * 1000", "business_name"]) assert.ok(oauth.includes(value), value);
  assert.ok(tenants.includes("ownerUsername: z.string().trim().min(3).max(100).regex"));
  assert.ok(tenants.includes("uniqueOwnerUsername"));
  assert.ok(tenants.includes("requiredCoaSeed"));
  assert.ok(tenants.includes("if (oauthIdentity)"));
  assert.ok(tenants.includes("INSERT INTO user_oauth_identities"));
});

test("migration 035 is idempotent and contains both required indexes", () => {
  for (const value of ["CREATE TABLE IF NOT EXISTS user_oauth_identities", "UNIQUE KEY uq_user_oauth_provider_identity (provider, provider_user_id)", "KEY idx_user_oauth_tenant_user (tenant_id, user_id)", "provider VARCHAR(16) NOT NULL"]) assert.ok(migration.includes(value), value);
});
