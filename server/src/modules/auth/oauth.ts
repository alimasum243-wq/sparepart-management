import { Router, type Request, type Response } from "express";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { pool } from "../../db.js";
import { provisionTenant } from "../system/tenants.js";
import { secret, sign, setAuthCookie } from "../sales-canvas/shared.js";

type Provider = "google" | "facebook";
type OAuthProfile = { provider: Provider; providerUserId: string; email: string; fullName: string };
type SignedPayload = Record<string, unknown> & { exp: number };
type OAuthUser = RowDataPacket & {
  id: number;
  tenant_id: number;
  username: string;
  full_name: string;
  role: string;
  distributor_id: number | null;
  tenant_code: string;
  business_name: string;
};

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const providerNames: Provider[] = ["google", "facebook"];

export function oauthProviderStatus(env: Record<string, string | undefined> = process.env) {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()),
    facebook: Boolean(env.FACEBOOK_APP_ID?.trim() && env.FACEBOOK_APP_SECRET?.trim())
  };
}

export function signOAuthPayload(value: SignedPayload, signingSecret: string): string {
  if (signingSecret.length < 32) throw new Error("AUTH_TOKEN_SECRET harus minimal 32 karakter untuk OAuth.");
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  const signature = createHmac("sha256", signingSecret).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function verifyOAuthPayload(token: string, signingSecret: string, now = Date.now()): SignedPayload | null {
  if (signingSecret.length < 32) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  const expected = createHmac("sha256", signingSecret).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SignedPayload;
    if (!Number.isFinite(value.exp) || value.exp <= now) return null;
    return value;
  } catch {
    return null;
  }
}

function readCookie(req: Request, name: string): string {
  return String(req.headers.cookie || "").split(";").map(part => part.trim())
    .find(part => part.startsWith(name + "="))?.slice(name.length + 1) || "";
}

function cookieHeader(name: string, value: string, maxAge: number): string {
  return name + "=" + value + "; HttpOnly; Path=/api/auth/oauth; SameSite=Lax; Max-Age=" + maxAge +
    (process.env.NODE_ENV === "production" ? "; Secure" : "");
}

function appendCookie(res: Response, name: string, value: string, maxAge: number): void {
  res.append("Set-Cookie", cookieHeader(name, value, maxAge));
}

function clearCookie(res: Response, name: string): void {
  appendCookie(res, name, "", 0);
}

function safeBaseUrl(req: Request): string {
  const configured = String(process.env.OAUTH_REDIRECT_BASE_URL || "").trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return url.origin;
    } catch {
      // Use the validated request/client origin when the optional override is malformed.
    }
  }

  const allowed = String(process.env.CLIENT_ORIGIN || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const host = req.get("host") || "";
  const source = req.get("origin") || req.get("referer");
  if (source) {
    try {
      const sourceUrl = new URL(source);
      const sourceOrigin = sourceUrl.origin;
      if (allowed.includes(sourceOrigin)) return sourceOrigin;
      if (!allowed.length && sourceUrl.host === host &&
          (sourceUrl.protocol === "https:" || sourceUrl.hostname === "localhost" || sourceUrl.hostname === "127.0.0.1")) {
        return sourceOrigin;
      }
    } catch {
      // Fall through to a configured same-origin default.
    }
  }
  for (const candidate of allowed) {
    try {
      const url = new URL(candidate);
      if (url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return url.origin;
    } catch {
      // Ignore invalid CLIENT_ORIGIN entries.
    }
  }
  if (/^[a-zA-Z0-9.:[\]-]+$/.test(host)) {
    try {
      const origin = new URL(req.protocol + "://" + host);
      if (origin.protocol === "https:" || origin.hostname === "localhost" || origin.hostname === "127.0.0.1") return origin.origin;
    } catch {
      // Use the safe local fallback below.
    }
  }
  return "http://localhost:5173";
}

function redirectTo(req: Request, res: Response, path: string): void {
  res.redirect(302, new URL(path, safeBaseUrl(req)).toString());
}

function redirectError(req: Request, res: Response, code: string, flow: string = "login"): void {
  const page = flow === "signup" ? "/daftar-usaha" : "/login";
  redirectTo(req, res, page + "?oauth_error=" + encodeURIComponent(code));
}

function providerCredentials(provider: Provider) {
  return provider === "google"
    ? { clientId: process.env.GOOGLE_CLIENT_ID || "", clientSecret: process.env.GOOGLE_CLIENT_SECRET || "" }
    : { clientId: process.env.FACEBOOK_APP_ID || "", clientSecret: process.env.FACEBOOK_APP_SECRET || "" };
}

function providerEnabled(provider: Provider): boolean {
  return oauthProviderStatus()[provider];
}

function callbackUrl(baseUrl: string, provider: Provider): string {
  return new URL("/api/auth/oauth/" + provider + "/callback", baseUrl).toString();
}

function signedCookie(req: Request, name: string): SignedPayload | null {
  return verifyOAuthPayload(readCookie(req, name), process.env.AUTH_TOKEN_SECRET || "");
}

function setSignedCookie(res: Response, name: string, payload: SignedPayload, maxAge: number): void {
  appendCookie(res, name, signOAuthPayload(payload, process.env.AUTH_TOKEN_SECRET || ""), maxAge);
}

function isProvider(value: unknown): value is Provider {
  return typeof value === "string" && providerNames.includes(value as Provider);
}

async function startOAuth(req: Request, res: Response, provider: Provider): Promise<void> {
  const flow = String(req.query.flow || "login") === "signup" ? "signup" : "login";
  if (!providerEnabled(provider)) {
    redirectError(req, res, provider + "_unavailable", flow);
    return;
  }
  if (!secret || secret.length < 32) {
    redirectError(req, res, "server_auth_not_configured", flow);
    return;
  }
  try {
    const baseUrl = safeBaseUrl(req);
    const redirectUri = callbackUrl(baseUrl, provider);
    const state = randomBytes(32).toString("base64url");
    const tenantCode = String(req.query.tenant_code || "").trim().toUpperCase();
    if (tenantCode && !/^[A-Z0-9-]{3,30}$/.test(tenantCode)) {
      redirectError(req, res, "invalid_tenant_code", flow);
      return;
    }
    setSignedCookie(res, "oauth_state_" + provider, {
      state, provider, redirectUri, returnPath: flow, tenantCode, exp: Date.now() + 10 * 60 * 1000
    }, 600);

    const credentials = providerCredentials(provider);
    const authorization = provider === "google"
      ? new URL("https://accounts.google.com/o/oauth2/v2/auth")
      : new URL("https://www.facebook.com/v22.0/dialog/oauth");
    authorization.searchParams.set("client_id", credentials.clientId);
    authorization.searchParams.set("redirect_uri", redirectUri);
    authorization.searchParams.set("response_type", "code");
    authorization.searchParams.set("state", state);
    authorization.searchParams.set("scope", provider === "google" ? "openid email profile" : "email,public_profile");
    if (provider === "google") authorization.searchParams.set("prompt", "select_account");
    res.redirect(302, authorization.toString());
  } catch {
    redirectError(req, res, "redirect_not_configured", flow);
  }
}

async function exchangeProfile(provider: Provider, code: string, redirectUri: string): Promise<OAuthProfile> {
  const credentials = providerCredentials(provider);
  if (provider === "google") {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: credentials.clientId, client_secret: credentials.clientSecret,
        redirect_uri: redirectUri, grant_type: "authorization_code"
      })
    });
    if (!tokenResponse.ok) throw new Error("Token Google tidak dapat diverifikasi.");
    const tokenData = await tokenResponse.json() as { access_token?: string };
    if (!tokenData.access_token) throw new Error("Token Google tidak tersedia.");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: "Bearer " + tokenData.access_token }
    });
    if (!profileResponse.ok) throw new Error("Profil Google tidak dapat diverifikasi.");
    const profile = await profileResponse.json() as { sub?: string; email?: string; email_verified?: boolean; name?: string };
    const email = String(profile.email || "").trim().toLowerCase();
    if (!profile.sub || !profile.email_verified || !emailPattern.test(email)) throw new Error("Google tidak memberikan email terverifikasi.");
    return { provider, providerUserId: String(profile.sub), email, fullName: String(profile.name || email.split("@")[0]).trim() };
  }

  const tokenUrl = new URL("https://graph.facebook.com/v22.0/oauth/access_token");
  tokenUrl.search = new URLSearchParams({
    client_id: credentials.clientId, client_secret: credentials.clientSecret,
    redirect_uri: redirectUri, code
  }).toString();
  const tokenResponse = await fetch(tokenUrl);
  if (!tokenResponse.ok) throw new Error("Token Facebook tidak dapat diverifikasi.");
  const tokenData = await tokenResponse.json() as { access_token?: string };
  if (!tokenData.access_token) throw new Error("Token Facebook tidak tersedia.");
  const profileUrl = new URL("https://graph.facebook.com/me");
  profileUrl.search = new URLSearchParams({ fields: "id,name,email", access_token: tokenData.access_token }).toString();
  const profileResponse = await fetch(profileUrl);
  if (!profileResponse.ok) throw new Error("Profil Facebook tidak dapat diverifikasi.");
  const profile = await profileResponse.json() as { id?: string; name?: string; email?: string };
  const email = String(profile.email || "").trim().toLowerCase();
  if (!profile.id || !emailPattern.test(email)) throw new Error("Facebook tidak memberikan alamat email. Gunakan metode masuk lain.");
  return { provider, providerUserId: String(profile.id), email, fullName: String(profile.name || email.split("@")[0]).trim() };
}

async function issueSession(res: Response, user: OAuthUser): Promise<void> {
  if (!secret) throw new Error("AUTH_TOKEN_SECRET belum dikonfigurasi.");
  const sessionId = randomBytes(16).toString("hex");
  const identity = {
    id: Number(user.id), tenantId: Number(user.tenant_id), username: String(user.username),
    role: String(user.role), distributorId: user.distributor_id == null ? null : Number(user.distributor_id),
    tenantCode: String(user.tenant_code), businessName: String(user.business_name)
  };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      "INSERT INTO auth_sessions (session_id,user_id,tenant_id,expires_at) VALUES (?,?,?,DATE_ADD(CURRENT_TIMESTAMP,INTERVAL 12 HOUR))",
      [sessionId, identity.id, identity.tenantId]
    );
    await conn.execute(
      "INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'LOGIN','USER',?,?)",
      [identity.tenantId, identity.id, identity.id, "Login OAuth berhasil: " + identity.username]
    );
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  setAuthCookie(res, sign(identity, sessionId));
}

async function loadLinkedUser(provider: Provider, providerUserId: string, tenantCode = ""): Promise<OAuthUser | null> {
  const [rows] = await pool.execute<OAuthUser[]>(
    `SELECT u.id,u.tenant_id,u.username,u.full_name,u.role,u.distributor_id,t.tenant_code,t.business_name
     FROM user_oauth_identities oi
     JOIN users u ON u.id=oi.user_id AND u.tenant_id=oi.tenant_id
     JOIN tenants t ON t.id=oi.tenant_id AND t.status='ACTIVE'
     WHERE oi.provider=? AND oi.provider_user_id=? AND u.is_active=1
       AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP)
       AND (?='' OR t.tenant_code=?)
     LIMIT 1`,
    [provider, providerUserId, tenantCode, tenantCode]
  );
  return rows[0] || null;
}

async function findUsersByEmail(email: string, tenantCode = ""): Promise<OAuthUser[]> {
  const [rows] = await pool.execute<OAuthUser[]>(
    `SELECT u.id,u.tenant_id,u.username,u.full_name,u.role,u.distributor_id,t.tenant_code,t.business_name
     FROM users u JOIN tenants t ON t.id=u.tenant_id AND t.status='ACTIVE'
     WHERE LOWER(u.email)=? AND u.is_active=1
       AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP)
       AND (?='' OR t.tenant_code=?)
     ORDER BY u.tenant_id,u.id LIMIT 2`,
    [email, tenantCode, tenantCode]
  );
  return rows;
}

async function linkIdentityAndLogin(profile: OAuthProfile, user: OAuthUser, res: Response): Promise<void> {
  if (!secret) throw new Error("AUTH_TOKEN_SECRET belum dikonfigurasi.");
  const conn = await pool.getConnection();
  const sessionId = randomBytes(16).toString("hex");
  try {
    await conn.beginTransaction();
    const [active] = await conn.execute<OAuthUser[]>(
      `SELECT u.id,u.tenant_id,u.username,u.full_name,u.role,u.distributor_id,t.tenant_code,t.business_name
       FROM users u JOIN tenants t ON t.id=u.tenant_id AND t.status='ACTIVE'
       WHERE u.id=? AND u.tenant_id=? AND u.is_active=1
         AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP) LIMIT 1 FOR UPDATE`,
      [Number(user.id), Number(user.tenant_id)]
    );
    if (!active.length) throw new Error("Akun usaha tidak aktif.");
    await conn.execute(
      "INSERT INTO user_oauth_identities (tenant_id,user_id,provider,provider_user_id,email) VALUES (?,?,?,?,?)",
      [Number(user.tenant_id), Number(user.id), profile.provider, profile.providerUserId, profile.email]
    );
    const current = active[0];
    await conn.execute(
      "INSERT INTO auth_sessions (session_id,user_id,tenant_id,expires_at) VALUES (?,?,?,DATE_ADD(CURRENT_TIMESTAMP,INTERVAL 12 HOUR))",
      [sessionId, Number(current.id), Number(current.tenant_id)]
    );
    await conn.execute(
      "INSERT INTO audit_logs (tenant_id,user_id,action,entity_type,entity_id,description) VALUES (?,?, 'LOGIN','USER',?,?)",
      [Number(current.tenant_id), Number(current.id), Number(current.id), "Akun OAuth ditautkan dan login: " + profile.provider]
    );
    await conn.commit();
    const identity = {
      id: Number(current.id), tenantId: Number(current.tenant_id), username: String(current.username),
      role: String(current.role), distributorId: current.distributor_id == null ? null : Number(current.distributor_id),
      tenantCode: String(current.tenant_code), businessName: String(current.business_name)
    };
    setAuthCookie(res, sign(identity, sessionId));
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function oauthIdentityExists(provider: Provider, providerUserId: string): Promise<boolean> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    "SELECT id FROM user_oauth_identities WHERE provider=? AND provider_user_id=? LIMIT 1",
    [provider, providerUserId]
  );
  return rows.length > 0;
}

async function loginExistingIdentity(provider: Provider, providerUserId: string, tenantCode: string, res: Response): Promise<boolean> {
  const user = await loadLinkedUser(provider, providerUserId);
  if (!user) return false;
  if (tenantCode && user.tenant_code !== tenantCode) throw new Error("tenant_code_not_matched");
  await issueSession(res, user);
  return true;
}

async function handleProfile(req: Request, res: Response, provider: Provider): Promise<void> {
  const stateCookie = signedCookie(req, "oauth_state_" + provider);
  clearCookie(res, "oauth_state_" + provider);
  const state = String(req.query.state || "");
  const code = String(req.query.code || "");
  if (!stateCookie || stateCookie.provider !== provider || stateCookie.state !== state || !code) {
    redirectError(req, res, "invalid_state");
    return;
  }
  const baseUrl = safeBaseUrl(req);
  const redirectUri = String(stateCookie.redirectUri || "");
  if (redirectUri !== callbackUrl(baseUrl, provider)) {
    redirectError(req, res, "invalid_state");
    return;
  }
  const tenantCode = String(stateCookie.tenantCode || "");
  try {
    const profile = await exchangeProfile(provider, code, redirectUri);
    if (await loginExistingIdentity(provider, profile.providerUserId, tenantCode, res)) {
      clearCookie(res, "oauth_state_" + provider);
      redirectTo(req, res, "/dashboard");
      return;
    }
    if (await oauthIdentityExists(provider, profile.providerUserId)) {
      redirectError(req, res, "account_unavailable");
      return;
    }

    const allMatches = await findUsersByEmail(profile.email);
    if (tenantCode) {
      const selected = await findUsersByEmail(profile.email, tenantCode);
      if (selected.length === 1) {
        await linkIdentityAndLogin(profile, selected[0], res);
        clearCookie(res, "oauth_state_" + provider);
        redirectTo(req, res, "/dashboard");
        return;
      }
      if (allMatches.length) {
        redirectError(req, res, "tenant_code_not_matched");
        return;
      }
    } else if (allMatches.length === 1) {
      await linkIdentityAndLogin(profile, allMatches[0], res);
      clearCookie(res, "oauth_state_" + provider);
      redirectTo(req, res, "/dashboard");
      return;
    } else if (allMatches.length > 1) {
      setSignedCookie(res, "oauth_pending", {
        provider: profile.provider, providerUserId: profile.providerUserId,
        email: profile.email, fullName: profile.fullName, exp: Date.now() + 15 * 60 * 1000
      }, 900);
      redirectError(req, res, "ambiguous");
      return;
    }

    setSignedCookie(res, "oauth_onboarding", {
      provider: profile.provider, providerUserId: profile.providerUserId,
      email: profile.email, fullName: profile.fullName, exp: Date.now() + 15 * 60 * 1000
    }, 900);
    redirectTo(req, res, "/daftar-usaha?oauth=profile");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirectError(req, res, message.includes("tenant_code_not_matched") ? "tenant_code_not_matched" : message.includes("email") ? "email_unavailable" : "verification_failed");
  }
}

async function loginUserById(res: Response, userId: number, tenantId: number): Promise<void> {
  const [rows] = await pool.execute<OAuthUser[]>(
    `SELECT u.id,u.tenant_id,u.username,u.full_name,u.role,u.distributor_id,t.tenant_code,t.business_name
     FROM users u JOIN tenants t ON t.id=u.tenant_id AND t.status='ACTIVE'
     WHERE u.id=? AND u.tenant_id=? AND u.is_active=1
       AND (t.expires_at IS NULL OR t.expires_at>CURRENT_TIMESTAMP) LIMIT 1`,
    [userId, tenantId]
  );
  if (!rows.length) throw new Error("Akun hasil pendaftaran tidak aktif.");
  await issueSession(res, rows[0]);
}

async function generateTenantCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = "ENZ-" + randomBytes(4).toString("hex").toUpperCase();
    const [rows] = await pool.execute<RowDataPacket[]>("SELECT id FROM tenants WHERE tenant_code=? LIMIT 1", [code]);
    if (!rows.length) return code;
  }
  throw new Error("Kode usaha tidak dapat dibuat. Silakan coba kembali.");
}

router.get("/auth/oauth/providers", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json({ ok: true, providers: oauthProviderStatus() });
});

router.get("/auth/oauth/google", (req, res) => { void startOAuth(req, res, "google"); });
router.get("/auth/oauth/facebook", (req, res) => { void startOAuth(req, res, "facebook"); });
router.get("/auth/oauth/google/callback", (req, res) => { void handleProfile(req, res, "google"); });
router.get("/auth/oauth/facebook/callback", (req, res) => { void handleProfile(req, res, "facebook"); });

router.post("/auth/oauth/resolve", async (req, res) => {
  const pending = signedCookie(req, "oauth_pending");
  const tenantCode = String(req.body?.tenant_code || "").trim().toUpperCase();
  if (!pending || !isProvider(pending.provider) || !pending.providerUserId || !pending.email ||
      !/^[A-Z0-9-]{3,30}$/.test(tenantCode)) {
    return res.status(400).json({ ok: false, message: "Sesi pemilihan usaha tidak valid atau sudah kedaluwarsa. Ulangi masuk dengan Google/Facebook." });
  }
  try {
    const matches = await findUsersByEmail(String(pending.email), tenantCode);
    if (matches.length !== 1) {
      return res.status(matches.length > 1 ? 409 : 404).json({ ok: false, message: "Email tersebut tidak ditemukan pada tepat satu akun aktif dengan kode usaha itu." });
    }
    await linkIdentityAndLogin({
      provider: pending.provider, providerUserId: String(pending.providerUserId),
      email: String(pending.email), fullName: String(pending.fullName || "")
    }, matches[0], res);
    clearCookie(res, "oauth_pending");
    return res.json({ ok: true, redirect: "/dashboard" });
  } catch {
    return res.status(503).json({ ok: false, message: "Akun belum dapat ditautkan. Silakan coba kembali." });
  }
});

router.post("/auth/oauth/complete-signup", async (req, res) => {
  const onboarding = signedCookie(req, "oauth_onboarding");
  const businessName = String(req.body?.business_name || "").trim();
  if (!onboarding || !isProvider(onboarding.provider) || !onboarding.providerUserId ||
      typeof onboarding.email !== "string" || !emailPattern.test(onboarding.email) ||
      businessName.length < 3 || businessName.length > 150) {
    return res.status(400).json({ ok: false, message: "Sesi pendaftaran OAuth tidak valid atau kedaluwarsa. Ulangi pendaftaran." });
  }
  const profile: OAuthProfile = {
    provider: onboarding.provider, providerUserId: String(onboarding.providerUserId),
    email: String(onboarding.email).toLowerCase(),
    fullName: String(onboarding.fullName || "Pemilik Usaha").trim().slice(0, 150)
  };
  try {
    if (await loginExistingIdentity(profile.provider, profile.providerUserId, "", res)) {
      clearCookie(res, "oauth_onboarding");
      return res.status(200).json({ ok: true, redirect: "/dashboard" });
    }
    if (await oauthIdentityExists(profile.provider, profile.providerUserId)) {
      clearCookie(res, "oauth_onboarding");
      return res.status(403).json({ ok: false, message: "Akun OAuth tertaut ke usaha yang tidak aktif. Hubungi administrator usaha." });
    }
    const matches = await findUsersByEmail(profile.email);
    if (matches.length === 1) {
      await linkIdentityAndLogin(profile, matches[0], res);
      clearCookie(res, "oauth_onboarding");
      return res.status(200).json({ ok: true, redirect: "/dashboard" });
    }
    if (matches.length > 1) {
      setSignedCookie(res, "oauth_pending", {
        provider: profile.provider, providerUserId: profile.providerUserId,
        email: profile.email, fullName: profile.fullName, exp: Date.now() + 15 * 60 * 1000
      }, 900);
      clearCookie(res, "oauth_onboarding");
      return res.status(409).json({ ok: false, message: "Email ini terdaftar pada beberapa usaha. Masukkan kode usaha pada halaman masuk untuk memilih akun.", redirect: "/login?oauth_error=ambiguous" });
    }

    const provisioned = await provisionTenant(pool, {
      tenantCode: await generateTenantCode(),
      businessName,
      planTier: "FREE",
      ownerFullName: profile.fullName.length >= 3 ? profile.fullName : "Pemilik Usaha",
      ownerEmail: profile.email
    }, {
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      email: profile.email
    });
    await loginUserById(res, provisioned.ownerUserId, provisioned.tenantId);
    clearCookie(res, "oauth_onboarding");
    return res.status(201).json({
      ok: true, redirect: "/dashboard",
      tenant: { tenantCode: provisioned.tenantCode, businessName, ownerUsername: provisioned.ownerUsername }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return res.status(503).json({
      ok: false,
      message: message.includes("AUTH_TOKEN_SECRET")
        ? "Konfigurasi sesi server belum siap. Hubungi administrator."
        : "Pendaftaran usaha belum berhasil diselesaikan. Silakan coba kembali."
    });
  }
});

export default router;
