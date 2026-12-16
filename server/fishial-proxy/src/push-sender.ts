import { importPKCS8, SignJWT } from "jose";

export interface PushEnv {
  RULES_DB: D1Database;
  APNS_KEY_ID?: string;
  APNS_PRIVATE_KEY?: string;
  APNS_USE_SANDBOX?: string;
  APPLE_TEAM_ID?: string;
  APPLE_BUNDLE_ID?: string;
  FCM_PROJECT_ID?: string;
  FCM_CLIENT_EMAIL?: string;
  FCM_PRIVATE_KEY?: string;
}

export type PushTarget = {
  platform: "ios" | "android";
  push_token: string;
};

export type PushPayload = {
  delivery_id: string;
  category: "rules" | "skills" | "announcement" | "suggestion";
  title: string;
  body: string;
  action_type: string;
  action_target: string;
};

export type PushResult = {
  ok: boolean;
  permanentFailure: boolean;
  error?: string;
};

const APNS_JWT_KEY = "push_apns_jwt";
const FCM_TOKEN_KEY = "push_fcm_token";
const CACHE_LIFETIME_MS = 45 * 60 * 1000;

export function pushReadiness(env: PushEnv): { apns_ready: boolean; fcm_ready: boolean } {
  const apns_ready = Boolean(
    env.APNS_KEY_ID?.trim() &&
    env.APNS_PRIVATE_KEY?.trim() &&
    env.APPLE_TEAM_ID?.trim() &&
    env.APPLE_BUNDLE_ID?.trim()
  );
  const fcm_ready = Boolean(
    env.FCM_PROJECT_ID?.trim() &&
    env.FCM_CLIENT_EMAIL?.trim() &&
    env.FCM_PRIVATE_KEY?.trim()
  );
  return { apns_ready, fcm_ready };
}

function normalizePem(pem: string): string {
  return pem.replace(/\\n/g, "\n").trim();
}

async function readCachedToken(db: D1Database, key: string, nowMs: number): Promise<string | null> {
  try {
    const row = await db.prepare("SELECT value FROM app_settings WHERE key = ?").bind(key).first<{ value: string }>();
    if (!row) return null;
    const parsed = JSON.parse(row.value) as { token?: string; expires_at?: number };
    if (typeof parsed.token === "string" && typeof parsed.expires_at === "number" && parsed.expires_at > nowMs + 60_000) {
      return parsed.token;
    }
  } catch {
    // Ignore malformed cached tokens.
  }
  return null;
}

async function writeCachedToken(db: D1Database, key: string, token: string, expiresAtMs: number): Promise<void> {
  await db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(key, JSON.stringify({ token, expires_at: expiresAtMs }), new Date().toISOString()).run();
}

async function getApnsJwt(env: PushEnv, nowMs: number): Promise<string> {
  const cached = await readCachedToken(env.RULES_DB, APNS_JWT_KEY, nowMs);
  if (cached) return cached;
  const key = await importPKCS8(normalizePem(env.APNS_PRIVATE_KEY!), "ES256");
  const iat = Math.floor(nowMs / 1000);
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: env.APNS_KEY_ID!.trim() })
    .setIssuer(env.APPLE_TEAM_ID!.trim())
    .setIssuedAt(iat)
    .sign(key);
  await writeCachedToken(env.RULES_DB, APNS_JWT_KEY, jwt, nowMs + CACHE_LIFETIME_MS);
  return jwt;
}

async function getFcmAccessToken(env: PushEnv, nowMs: number, fetchFn: typeof fetch): Promise<string> {
  const cached = await readCachedToken(env.RULES_DB, FCM_TOKEN_KEY, nowMs);
  if (cached) return cached;
  const key = await importPKCS8(normalizePem(env.FCM_PRIVATE_KEY!), "RS256");
  const iat = Math.floor(nowMs / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(env.FCM_CLIENT_EMAIL!.trim())
    .setSubject(env.FCM_CLIENT_EMAIL!.trim())
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(iat)
    .setExpirationTime(iat + 3600)
    .sign(key);
  const response = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });
  const body = await response.json().catch(() => null) as { access_token?: string; expires_in?: number; error?: string } | null;
  if (!response.ok || !body?.access_token) {
    throw new Error(body?.error || `FCM OAuth HTTP ${response.status}`);
  }
  const ttlMs = Math.min(CACHE_LIFETIME_MS, Math.max(300_000, ((body.expires_in ?? 3600) - 120) * 1000));
  await writeCachedToken(env.RULES_DB, FCM_TOKEN_KEY, body.access_token, nowMs + ttlMs);
  return body.access_token;
}

function androidChannelId(category: PushPayload["category"]): string {
  if (category === "suggestion") return "window_suggestions";
  if (category === "rules") return "rules_alerts";
  return "announcements";
}

export async function sendPush(
  env: PushEnv,
  target: PushTarget,
  payload: PushPayload,
  fetchFn: typeof fetch = fetch,
  nowMs = Date.now()
): Promise<PushResult> {
  const token = target.push_token.trim();
  if (!token) return { ok: false, permanentFailure: true, error: "empty_token" };
  const readiness = pushReadiness(env);

  if (target.platform === "ios") {
    if (!readiness.apns_ready) return { ok: false, permanentFailure: false, error: "not_configured" };
    try {
      const jwt = await getApnsJwt(env, nowMs);
      const host = env.APNS_USE_SANDBOX === "true" ? "api.sandbox.push.apple.com" : "api.push.apple.com";
      const response = await fetchFn(`https://${host}/3/device/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${jwt}`,
          "apns-topic": env.APPLE_BUNDLE_ID!.trim(),
          "apns-push-type": "alert",
          "apns-priority": "10",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          aps: {
            alert: { title: payload.title, body: payload.body },
            sound: "default",
          },
          delivery_id: payload.delivery_id,
          category: payload.category,
          action_type: payload.action_type,
          action_target: payload.action_target,
        }),
      });
      if (response.ok) return { ok: true, permanentFailure: false };
      const errBody = await response.json().catch(() => null) as { reason?: string } | null;
      const reason = errBody?.reason || `APNs HTTP ${response.status}`;
      const permanentFailure = response.status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic";
      return { ok: false, permanentFailure, error: reason };
    } catch (error) {
      return { ok: false, permanentFailure: false, error: String(error instanceof Error ? error.message : error).slice(0, 200) };
    }
  }

  if (!readiness.fcm_ready) return { ok: false, permanentFailure: false, error: "not_configured" };
  try {
    const accessToken = await getFcmAccessToken(env, nowMs, fetchFn);
    const projectId = env.FCM_PROJECT_ID!.trim();
    const response = await fetchFn(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: payload.title, body: payload.body },
          data: {
            delivery_id: payload.delivery_id,
            category: payload.category,
            action_type: payload.action_type,
            action_target: payload.action_target,
          },
          android: {
            priority: "HIGH",
            notification: {
              channel_id: androidChannelId(payload.category),
            },
          },
        },
      }),
    });
    if (response.ok) return { ok: true, permanentFailure: false };
    const errText = await response.text().catch(() => "");
    let reason = `FCM HTTP ${response.status}`;
    let permanentFailure = false;
    try {
      const parsed = JSON.parse(errText) as { error?: { status?: string; message?: string; details?: Array<{ errorCode?: string }> } };
      const code = parsed.error?.details?.find((d) => d.errorCode)?.errorCode || parsed.error?.status || "";
      reason = code || parsed.error?.message || reason;
      permanentFailure = code === "UNREGISTERED" || code === "NOT_FOUND" || response.status === 404;
    } catch {
      permanentFailure = response.status === 404;
    }
    return { ok: false, permanentFailure, error: String(reason).slice(0, 200) };
  } catch (error) {
    return { ok: false, permanentFailure: false, error: String(error instanceof Error ? error.message : error).slice(0, 200) };
  }
}
