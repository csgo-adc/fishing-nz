import { json, readJson } from "./http";
import { sendPush, pushReadiness, type PushEnv } from "./push-sender";
import { allowAttempt, clientAddress, HOUR, rateKey, tooManyRequests } from "./rate-limit";
import {
  evaluateSuggestionChunk,
  isQuietHoursNz,
  loadLastRunStats,
  loadSuggestionRules,
  nzDateParts,
  refreshActiveSpotForecasts,
  saveSuggestionRules,
} from "./window-suggester";

export interface NotificationEnv extends PushEnv {
  RULES_DB: D1Database;
  AUTH_BASE_URL?: string;
}

type Authenticate = (request: Request, env: any) => Promise<{ account: { id: string } } | null>;

type AudienceFilter = {
  platform?: "all" | "ios" | "android";
  rules_area?: string;
  language?: string;
  app_version?: string;
  test_device_id?: string;
};

type CampaignRow = {
  id: string;
  kind: "cms" | "window_suggestion";
  category: "rules" | "skills" | "announcement" | "suggestion";
  title_en: string;
  body_en: string;
  translations_json: string;
  action_type: string;
  action_target: string;
  delivery_mode: "push_and_inbox" | "inbox_only" | "push_only";
  audience_json: string;
  status: string;
  scheduled_for: string | null;
  targeted_count: number;
  sent_count: number;
  failed_count: number;
  opened_count: number;
  created_at: string;
  sent_at: string | null;
};

type DeliveryJoinRow = {
  id: string;
  campaign_id: string | null;
  device_id: string;
  category: "rules" | "skills" | "announcement" | "suggestion";
  title: string;
  body: string;
  action_type: string;
  action_target: string;
  platform: "ios" | "android";
  push_token: string;
  token_active: number;
};

const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ALLOWED_LANGS = new Set(["en", "zh-Hans", "zh-Hant", "ko", "hi"]);
const ALLOWED_CATEGORIES = new Set(["rules", "skills", "announcement", "suggestion"]);
const ALLOWED_ACTION_TYPES = new Set(["none", "window", "skill", "rules", "tide", "trips", "url"]);
const ALLOWED_DELIVERY_MODES = new Set(["push_and_inbox", "inbox_only", "push_only"]);
const DISPATCH_CHUNK = 35;

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanLanguage(value: unknown): string {
  const s = typeof value === "string" ? value.trim() : "en";
  return ALLOWED_LANGS.has(s) ? s : "en";
}

function roundCoord(value: unknown, limit: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > limit) return null;
  return Math.round(value * 100) / 100;
}

function deviceIdFromHeader(request: Request): string | null {
  const id = request.headers.get("x-device-id")?.trim() || "";
  return UUID_RE.test(id) ? id.toLowerCase() : null;
}

function parseAudience(raw: unknown): AudienceFilter {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const platform = obj.platform === "ios" || obj.platform === "android" ? obj.platform : "all";
  return {
    platform,
    rules_area: cleanText(obj.rules_area, 64),
    language: cleanText(obj.language, 16),
    app_version: cleanText(obj.app_version, 32),
    test_device_id: typeof obj.test_device_id === "string" && UUID_RE.test(obj.test_device_id.trim()) ? obj.test_device_id.trim().toLowerCase() : undefined,
  };
}

function audienceWhere(
  category: string,
  deliveryMode: string,
  audience: AudienceFilter
): { sql: string; binds: Array<string | number> } {
  const clauses: string[] = ["1 = 1"];
  const binds: Array<string | number> = [];

  if (audience.test_device_id) {
    clauses.push("device_id = ?");
    binds.push(audience.test_device_id);
  } else {
    if (deliveryMode === "push_only") {
      clauses.push("token_active = 1 AND push_token != ''");
    } else if (deliveryMode === "push_and_inbox") {
      // Deliver to inbox for all matching devices; push is sent where token_active = 1.
    }
    if (category === "rules") clauses.push("allow_rules_alerts = 1");
    else if (category === "suggestion") clauses.push("allow_suggestions = 1");
    else clauses.push("allow_announcements = 1");

    if (audience.platform === "ios" || audience.platform === "android") {
      clauses.push("platform = ?");
      binds.push(audience.platform);
    }
    if (audience.rules_area) {
      clauses.push("rules_area = ?");
      binds.push(audience.rules_area);
    }
    if (audience.language && ALLOWED_LANGS.has(audience.language)) {
      clauses.push("language = ?");
      binds.push(audience.language);
    }
    if (audience.app_version) {
      clauses.push("app_version = ?");
      binds.push(audience.app_version);
    }
  }
  return { sql: clauses.join(" AND "), binds };
}

function pickLocalizedText(
  titleEn: string,
  bodyEn: string,
  translationsJson: string,
  lang: string
): { title: string; body: string } {
  if (!lang || lang === "en") return { title: titleEn, body: bodyEn };
  try {
    const map = JSON.parse(translationsJson) as Record<string, { title?: string; body?: string }>;
    const entry = map[lang];
    const title = entry?.title?.trim() || titleEn;
    const body = entry?.body?.trim() || bodyEn;
    return { title, body };
  } catch {
    return { title: titleEn, body: bodyEn };
  }
}

async function enqueueCampaignDeliveries(
  db: D1Database,
  campaign: CampaignRow,
  nowIso: string
): Promise<{ targeted: number; inboxOnly: boolean }> {
  const audience = parseAudience(JSON.parse(campaign.audience_json || "{}"));
  const { sql, binds } = audienceWhere(campaign.category, campaign.delivery_mode, audience);
  const devices = await db.prepare(
    `SELECT device_id, platform, push_token, token_active, language FROM push_devices WHERE ${sql} LIMIT 5000`
  ).bind(...binds).all<{ device_id: string; platform: string; push_token: string; token_active: number; language: string }>();

  const inboxVisible = campaign.delivery_mode === "push_only" ? 0 : 1;
  const inboxOnly = campaign.delivery_mode === "inbox_only";
  const statements: D1PreparedStatement[] = [];

  for (const dev of devices.results) {
    const { title, body } = pickLocalizedText(campaign.title_en, campaign.body_en, campaign.translations_json, dev.language);
    const hasToken = dev.token_active === 1 && Boolean(dev.push_token);
    const pushStatus = inboxOnly ? "skipped" : hasToken ? "pending" : "skipped";
    statements.push(
      db.prepare(
        `INSERT INTO notification_deliveries
         (id, campaign_id, device_id, category, title, body, action_type, action_target, push_status, inbox_visible, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        campaign.id,
        dev.device_id,
        campaign.category,
        title,
        body,
        campaign.action_type,
        campaign.action_target,
        pushStatus,
        inboxVisible,
        nowIso
      )
    );
  }

  for (let i = 0; i < statements.length; i += 80) {
    await db.batch(statements.slice(i, i + 80));
  }

  const targeted = devices.results.length;
  const hasPendingPush = !inboxOnly && devices.results.some((d) => d.token_active === 1 && Boolean(d.push_token));
  await db.prepare(
    `UPDATE notification_campaigns
     SET status = ?, targeted_count = ?, sent_at = CASE WHEN ? THEN ? ELSE sent_at END
     WHERE id = ?`
  ).bind(hasPendingPush ? "sending" : "sent", targeted, hasPendingPush ? 0 : 1, nowIso, campaign.id).run();

  return { targeted, inboxOnly: !hasPendingPush };
}

async function dispatchDeliveryRows(
  env: NotificationEnv,
  rows: DeliveryJoinRow[],
  nowMs: number,
  fetchFn: typeof fetch
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  const nowIso = new Date(nowMs).toISOString();
  const campaignDelta = new Map<string, { sent: number; failed: number }>();

  const touchedCampaigns = new Set<string>();
  for (const row of rows) {
    if (row.campaign_id) touchedCampaigns.add(row.campaign_id);
    const res = await sendPush(
      env,
      { platform: row.platform, push_token: row.push_token },
      {
        delivery_id: row.id,
        category: row.category,
        title: row.title,
        body: row.body,
        action_type: row.action_type,
        action_target: row.action_target,
      },
      fetchFn,
      nowMs
    );

    if (res.ok) {
      sent++;
      await env.RULES_DB.prepare(
        "UPDATE notification_deliveries SET push_status = 'sent', error_text = '', sent_at = ? WHERE id = ?"
      ).bind(nowIso, row.id).run();
      if (row.campaign_id) {
        const d = campaignDelta.get(row.campaign_id) ?? { sent: 0, failed: 0 };
        d.sent++;
        campaignDelta.set(row.campaign_id, d);
      }
    } else {
      const status = res.error === "not_configured" ? "skipped" : "failed";
      if (status === "failed") failed++;
      await env.RULES_DB.prepare(
        "UPDATE notification_deliveries SET push_status = ?, error_text = ? WHERE id = ?"
      ).bind(status, res.error || "", row.id).run();

      if (res.permanentFailure) {
        await env.RULES_DB.prepare(
          "UPDATE push_devices SET token_active = 0, last_error = ?, updated_at = ? WHERE device_id = ?"
        ).bind(res.error || "invalid_token", nowIso, row.device_id).run();
      }
      if (row.campaign_id && status === "failed") {
        const d = campaignDelta.get(row.campaign_id) ?? { sent: 0, failed: 0 };
        d.failed++;
        campaignDelta.set(row.campaign_id, d);
      }
    }
  }

  for (const [campaignId, delta] of campaignDelta) {
    await env.RULES_DB.prepare(
      "UPDATE notification_campaigns SET sent_count = sent_count + ?, failed_count = failed_count + ? WHERE id = ?"
    ).bind(delta.sent, delta.failed, campaignId).run();
  }
  for (const campaignId of touchedCampaigns) {
    const pending = await env.RULES_DB.prepare(
      "SELECT COUNT(*) AS count FROM notification_deliveries WHERE campaign_id = ? AND push_status = 'pending'"
    ).bind(campaignId).first<{ count: number }>();
    if ((pending?.count ?? 0) === 0) {
      await env.RULES_DB.prepare(
        "UPDATE notification_campaigns SET status = 'sent', sent_at = COALESCE(sent_at, ?) WHERE id = ? AND status = 'sending'"
      ).bind(nowIso, campaignId).run();
    }
  }

  return { sent, failed };
}

export async function dispatchPendingPushes(
  env: NotificationEnv,
  limit = DISPATCH_CHUNK,
  nowMs = Date.now(),
  fetchFn: typeof fetch = fetch,
  campaignId?: string,
  includeSuggestions = true
): Promise<{ attempted: number; sent: number; failed: number; remaining: number }> {
  const filters = ["d.push_status = 'pending'"];
  const binds: Array<string | number> = [];
  if (campaignId) {
    filters.push("d.campaign_id = ?");
    binds.push(campaignId);
  }
  if (!includeSuggestions) {
    filters.push("d.category != 'suggestion'");
  }
  binds.push(limit);

  const pending = await env.RULES_DB.prepare(
    `SELECT d.id, d.campaign_id, d.device_id, d.category, d.title, d.body, d.action_type, d.action_target,
            pd.platform, pd.push_token, pd.token_active
     FROM notification_deliveries d
     JOIN push_devices pd ON pd.device_id = d.device_id
     WHERE ${filters.join(" AND ")}
     ORDER BY d.created_at ASC
     LIMIT ?`
  ).bind(...binds).all<DeliveryJoinRow>();

  const valid = pending.results.filter((r) => r.token_active === 1 && Boolean(r.push_token));
  const inactive = pending.results.filter((r) => r.token_active !== 1 || !r.push_token);
  const touchedCampaigns = new Set<string>();
  for (const row of inactive) {
    if (row.campaign_id) touchedCampaigns.add(row.campaign_id);
    await env.RULES_DB.prepare("UPDATE notification_deliveries SET push_status = 'skipped' WHERE id = ?").bind(row.id).run();
  }

  const { sent, failed } = await dispatchDeliveryRows(env, valid, nowMs, fetchFn);
  const nowIso = new Date(nowMs).toISOString();
  for (const cid of touchedCampaigns) {
    const cPending = await env.RULES_DB.prepare(
      "SELECT COUNT(*) AS count FROM notification_deliveries WHERE campaign_id = ? AND push_status = 'pending'"
    ).bind(cid).first<{ count: number }>();
    if ((cPending?.count ?? 0) === 0) {
      await env.RULES_DB.prepare(
        "UPDATE notification_campaigns SET status = 'sent', sent_at = COALESCE(sent_at, ?) WHERE id = ? AND status = 'sending'"
      ).bind(nowIso, cid).run();
    }
  }

  const remQuery = campaignId
    ? env.RULES_DB.prepare("SELECT COUNT(*) AS count FROM notification_deliveries WHERE campaign_id = ? AND push_status = 'pending'").bind(campaignId)
    : env.RULES_DB.prepare("SELECT COUNT(*) AS count FROM notification_deliveries WHERE push_status = 'pending'");
  const rem = await remQuery.first<{ count: number }>();
  const remaining = rem?.count ?? 0;

  if (campaignId && remaining === 0) {
    await env.RULES_DB.prepare(
      "UPDATE notification_campaigns SET status = 'sent', sent_at = COALESCE(sent_at, ?) WHERE id = ? AND status = 'sending'"
    ).bind(new Date(nowMs).toISOString(), campaignId).run();
  }

  return { attempted: valid.length, sent, failed, remaining };
}

export async function processNotificationTick(
  env: NotificationEnv,
  nowMs = Date.now(),
  fetchFn: typeof fetch = fetch
): Promise<{ promoted: number; evaluated: number; queued: number; sent: number; failed: number }> {
  const nowIso = new Date(nowMs).toISOString();
  let promoted = 0;

  const due = await env.RULES_DB.prepare(
    "SELECT * FROM notification_campaigns WHERE status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for <= ? ORDER BY scheduled_for ASC LIMIT 3"
  ).bind(nowIso).all<CampaignRow>();
  for (const campaign of due.results) {
    await enqueueCampaignDeliveries(env.RULES_DB, campaign, nowIso);
    promoted++;
  }

  const rules = await loadSuggestionRules(env.RULES_DB);
  const quiet = isQuietHoursNz(nzDateParts(nowMs).hour, rules);
  let evaluated = 0;
  let queued = 0;
  if (rules.enabled && !quiet) {
    const evalRes = await evaluateSuggestionChunk(env, nowMs, 15);
    evaluated = evalRes.evaluated;
    queued = evalRes.queued;
  }

  const dispatchRes = await dispatchPendingPushes(env, DISPATCH_CHUNK, nowMs, fetchFn, undefined, !quiet);
  return { promoted, evaluated, queued, sent: dispatchRes.sent, failed: dispatchRes.failed };
}

export async function handleNotificationRoute(
  request: Request,
  env: NotificationEnv,
  authenticate: Authenticate
): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (!pathname.startsWith("/v1/notifications")) return null;

  if (pathname === "/v1/notifications/device" && request.method === "PUT") {
    if (!await allowAttempt(env.RULES_DB, { key: await rateKey("notif-reg", clientAddress(request)), limit: 60 }, HOUR)) {
      return tooManyRequests("Too many notification registrations. Try again later.", HOUR);
    }
    const body = await readJson(request, 8_192);
    if (!body) return json({ error: "Send a JSON object." }, 400);
    const deviceId = typeof body.device_id === "string" && UUID_RE.test(body.device_id.trim())
      ? body.device_id.trim().toLowerCase()
      : deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid device_id UUID is required." }, 400);
    const platform = body.platform === "ios" || body.platform === "android" ? body.platform : null;
    if (!platform) return json({ error: "platform must be ios or android." }, 400);

    const auth = await authenticate(request, env).catch(() => null);
    const userId = auth?.account.id ?? null;
    const nowIso = new Date().toISOString();
    const language = cleanLanguage(body.language);
    const rulesArea = cleanText(body.rules_area, 64);
    const appVersion = cleanText(body.app_version, 32);
    const hasTokenField = typeof body.push_token === "string";
    const pushToken = hasTokenField ? (body.push_token as string).trim().slice(0, 512) : "";
    const clearToken = body.clear_token === true;
    const allowSuggestions = body.allow_suggestions === true ? 1 : 0;
    const allowRules = body.allow_rules_alerts === false ? 0 : 1;
    const allowAnnounce = body.allow_announcements === false ? 0 : 1;

    const existing = await env.RULES_DB.prepare(
      "SELECT push_token, token_active, user_id FROM push_devices WHERE device_id = ?"
    ).bind(deviceId).first<{ push_token: string; token_active: number; user_id: string | null }>();

    const finalToken = pushToken ? pushToken : clearToken ? "" : (existing?.push_token ?? "");
    const finalActive = pushToken ? 1 : clearToken ? 0 : (existing?.token_active ?? 0);
    const finalUserId = body.unlink_user === true ? null : (userId ?? existing?.user_id ?? null);

    await env.RULES_DB.prepare(
      `INSERT INTO push_devices
       (device_id, user_id, platform, push_token, token_active, language, rules_area, app_version,
        allow_suggestions, allow_rules_alerts, allow_announcements, last_error, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
       ON CONFLICT(device_id) DO UPDATE SET
         user_id = excluded.user_id,
         platform = excluded.platform,
         push_token = excluded.push_token,
         token_active = excluded.token_active,
         language = excluded.language,
         rules_area = excluded.rules_area,
         app_version = excluded.app_version,
         allow_suggestions = excluded.allow_suggestions,
         allow_rules_alerts = excluded.allow_rules_alerts,
         allow_announcements = excluded.allow_announcements,
         last_error = CASE WHEN excluded.push_token != push_devices.push_token THEN '' ELSE push_devices.last_error END,
         updated_at = excluded.updated_at`
    ).bind(
      deviceId, finalUserId, platform, finalToken, finalActive, language, rulesArea, appVersion,
      allowSuggestions, allowRules, allowAnnounce, nowIso, nowIso
    ).run();

    return json({ ok: true, device_id: deviceId, token_active: finalActive === 1 });
  }

  if (pathname === "/v1/notifications/device" && request.method === "DELETE") {
    const deviceId = deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid X-Device-Id header is required." }, 400);
    await env.RULES_DB.prepare("DELETE FROM push_devices WHERE device_id = ?").bind(deviceId).run();
    return json({ deleted: true });
  }

  if (pathname === "/v1/notifications/preferences" && request.method === "GET") {
    const deviceId = deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid X-Device-Id header is required." }, 400);
    const device = await env.RULES_DB.prepare(
      "SELECT device_id, platform, token_active, language, rules_area, allow_suggestions, allow_rules_alerts, allow_announcements FROM push_devices WHERE device_id = ?"
    ).bind(deviceId).first<Record<string, unknown>>();
    const pref = await env.RULES_DB.prepare(
      "SELECT * FROM suggestion_preferences WHERE device_id = ?"
    ).bind(deviceId).first<Record<string, unknown>>();
    return json({ device: device ?? null, preferences: pref ?? null });
  }

  if (pathname === "/v1/notifications/preferences" && request.method === "PUT") {
    if (!await allowAttempt(env.RULES_DB, { key: await rateKey("notif-pref", clientAddress(request)), limit: 120 }, HOUR)) {
      return tooManyRequests("Too many preference updates. Try again later.", HOUR);
    }
    const body = await readJson(request, 8_192);
    if (!body) return json({ error: "Send a JSON object." }, 400);
    const deviceId = typeof body.device_id === "string" && UUID_RE.test(body.device_id.trim())
      ? body.device_id.trim().toLowerCase()
      : deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid device_id is required." }, 400);

    const existingDevice = await env.RULES_DB.prepare("SELECT device_id FROM push_devices WHERE device_id = ?")
      .bind(deviceId).first<{ device_id: string }>();
    const nowIso = new Date().toISOString();
    if (!existingDevice) {
      const platform = body.platform === "ios" || body.platform === "android" ? body.platform : null;
      if (!platform) return json({ error: "Register device before saving suggestion preferences." }, 400);
      await env.RULES_DB.prepare(
        `INSERT INTO push_devices (device_id, platform, language, rules_area, app_version, allow_suggestions, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(deviceId, platform, cleanLanguage(body.language), cleanText(body.rules_area, 64), cleanText(body.app_version, 32), body.enabled === true ? 1 : 0, nowIso, nowIso).run();
    }

    const enabled = body.enabled === true;
    const hasSavedPlan = body.has_saved_plan === true;
    const active = enabled && hasSavedPlan;

    // Privacy invariant: when suggestions are off or no plan is saved, clear stored coordinates and spot names.
    const locationMode = active ? cleanText(body.location_mode, 32) || "near_me" : "near_me";
    const originName = active ? cleanText(body.origin_name, 80) : "";
    const originLat = active ? roundCoord(body.origin_lat, 90) : null;
    const originLon = active ? roundCoord(body.origin_lon, 180) : null;
    const spotName = active ? cleanText(body.spot_name, 80) : "";
    const stationId = active ? cleanText(body.station_id, 64) : "";
    const radiusKm = typeof body.radius_km === "number" && Number.isFinite(body.radius_km) ? Math.min(200, Math.max(5, Math.round(body.radius_km))) : 50;
    const boat = body.boat === true ? 1 : 0;
    const shoreSetting = cleanText(body.shore_setting, 24).toUpperCase() || "GENERAL";
    const comfortBand = typeof body.comfort_band === "number" && Number.isInteger(body.comfort_band) ? Math.min(2, Math.max(0, body.comfort_band)) : 1;
    const landPriority = cleanText(body.land_priority, 24).toUpperCase() || "BALANCED";
    const walkMinutes = typeof body.walk_minutes === "number" && Number.isFinite(body.walk_minutes) ? Math.min(180, Math.max(0, Math.round(body.walk_minutes))) : 0;
    const priority = cleanText(body.priority, 24).toUpperCase() || "WEATHER";
    const tidePhase = cleanText(body.tide_phase, 24).toUpperCase() || "AROUND_HIGH";
    const daylightOnly = body.daylight_only === true ? 1 : 0;
    const hoursMode = cleanText(body.hours_mode, 24).toUpperCase() || "ANY";
    const hoursStart = cleanText(body.hours_start, 8);
    const hoursEnd = cleanText(body.hours_end, 8);
    const sessionHours = typeof body.session_hours === "number" && Number.isInteger(body.session_hours) ? Math.min(4, Math.max(1, body.session_hours)) : 2;
    const daysMode = body.days_mode === "weekends" ? "weekends" : "any";
    const preferredHourNz = typeof body.preferred_hour_nz === "number" && Number.isInteger(body.preferred_hour_nz) ? Math.min(21, Math.max(7, body.preferred_hour_nz)) : 18;

    await env.RULES_DB.batch([
      env.RULES_DB.prepare(
        `INSERT INTO suggestion_preferences
         (device_id, enabled, has_saved_plan, location_mode, origin_name, origin_lat, origin_lon, spot_name, station_id,
          radius_km, boat, shore_setting, comfort_band, land_priority, walk_minutes, priority, tide_phase, daylight_only,
          hours_mode, hours_start, hours_end, session_hours, days_mode, preferred_hour_nz, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(device_id) DO UPDATE SET
           enabled = excluded.enabled,
           has_saved_plan = excluded.has_saved_plan,
           location_mode = excluded.location_mode,
           origin_name = excluded.origin_name,
           origin_lat = excluded.origin_lat,
           origin_lon = excluded.origin_lon,
           spot_name = excluded.spot_name,
           station_id = excluded.station_id,
           radius_km = excluded.radius_km,
           boat = excluded.boat,
           shore_setting = excluded.shore_setting,
           comfort_band = excluded.comfort_band,
           land_priority = excluded.land_priority,
           walk_minutes = excluded.walk_minutes,
           priority = excluded.priority,
           tide_phase = excluded.tide_phase,
           daylight_only = excluded.daylight_only,
           hours_mode = excluded.hours_mode,
           hours_start = excluded.hours_start,
           hours_end = excluded.hours_end,
           session_hours = excluded.session_hours,
           days_mode = excluded.days_mode,
           preferred_hour_nz = excluded.preferred_hour_nz,
           updated_at = excluded.updated_at`
      ).bind(
        deviceId, enabled ? 1 : 0, hasSavedPlan ? 1 : 0, locationMode, originName, originLat, originLon, spotName, stationId,
        radiusKm, boat, shoreSetting, comfortBand, landPriority, walkMinutes, priority, tidePhase, daylightOnly,
        hoursMode, hoursStart, hoursEnd, sessionHours, daysMode, preferredHourNz, nowIso
      ),
      env.RULES_DB.prepare("UPDATE push_devices SET allow_suggestions = ?, updated_at = ? WHERE device_id = ?")
        .bind(enabled ? 1 : 0, nowIso, deviceId),
    ]);

    return json({ ok: true, enabled, has_saved_plan: hasSavedPlan });
  }

  if (pathname === "/v1/notifications/inbox" && request.method === "GET") {
    const deviceId = deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid X-Device-Id header is required." }, 400);
    const items = await env.RULES_DB.prepare(
      `SELECT id, category, title, body, action_type, action_target, read_at, opened_at, created_at
       FROM notification_deliveries
       WHERE device_id = ? AND inbox_visible = 1
       ORDER BY created_at DESC
       LIMIT 50`
    ).bind(deviceId).all<Record<string, unknown>>();
    const unread = await env.RULES_DB.prepare(
      "SELECT COUNT(*) AS count FROM notification_deliveries WHERE device_id = ? AND inbox_visible = 1 AND read_at IS NULL"
    ).bind(deviceId).first<{ count: number }>();
    return json({ items: items.results, unread_count: unread?.count ?? 0 });
  }

  if (pathname === "/v1/notifications/inbox/read-all" && request.method === "POST") {
    const deviceId = deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid X-Device-Id header is required." }, 400);
    const nowIso = new Date().toISOString();
    await env.RULES_DB.prepare(
      "UPDATE notification_deliveries SET read_at = COALESCE(read_at, ?) WHERE device_id = ? AND inbox_visible = 1 AND read_at IS NULL"
    ).bind(nowIso, deviceId).run();
    return json({ ok: true });
  }

  const openMatch = pathname.match(/^\/v1\/notifications\/([a-f0-9-]{8,64})\/open$/i);
  if (openMatch && request.method === "POST") {
    const deviceId = deviceIdFromHeader(request);
    if (!deviceId) return json({ error: "Valid X-Device-Id header is required." }, 400);
    const deliveryId = openMatch[1];
    const nowIso = new Date().toISOString();
    const row = await env.RULES_DB.prepare(
      "SELECT id, campaign_id, opened_at FROM notification_deliveries WHERE id = ? AND device_id = ?"
    ).bind(deliveryId, deviceId).first<{ id: string; campaign_id: string | null; opened_at: string | null }>();
    if (!row) return json({ error: "Notification not found." }, 404);
    const stmts: D1PreparedStatement[] = [
      env.RULES_DB.prepare(
        "UPDATE notification_deliveries SET read_at = COALESCE(read_at, ?), opened_at = COALESCE(opened_at, ?) WHERE id = ?"
      ).bind(nowIso, nowIso, deliveryId),
    ];
    if (!row.opened_at && row.campaign_id) {
      stmts.push(
        env.RULES_DB.prepare("UPDATE notification_campaigns SET opened_count = opened_count + 1 WHERE id = ?").bind(row.campaign_id)
      );
    }
    await env.RULES_DB.batch(stmts);
    return json({ ok: true });
  }

  return json({ error: "Not found" }, 404);
}

export async function handleNotificationAdmin(
  request: Request,
  env: NotificationEnv,
  pathname: string,
  fetchFn: typeof fetch = fetch
): Promise<Response | null> {
  if (pathname !== "/v1/admin/notifications" && !pathname.startsWith("/v1/admin/notifications/")) return null;

  if (pathname === "/v1/admin/notifications" && request.method === "GET") {
    const [stats, campaigns, rules, lastRun] = await Promise.all([
      env.RULES_DB.prepare(
        `SELECT
           COUNT(*) AS total_devices,
           SUM(CASE WHEN token_active = 1 AND platform = 'ios' THEN 1 ELSE 0 END) AS ios_active,
           SUM(CASE WHEN token_active = 1 AND platform = 'android' THEN 1 ELSE 0 END) AS android_active,
           SUM(CASE WHEN allow_suggestions = 1 THEN 1 ELSE 0 END) AS suggestion_opt_in
         FROM push_devices`
      ).first<{ total_devices: number; ios_active: number | null; android_active: number | null; suggestion_opt_in: number | null }>(),
      env.RULES_DB.prepare("SELECT * FROM notification_campaigns ORDER BY created_at DESC LIMIT 50").all<CampaignRow>(),
      loadSuggestionRules(env.RULES_DB),
      loadLastRunStats(env.RULES_DB),
    ]);
    const savedPlans = await env.RULES_DB.prepare(
      "SELECT COUNT(*) AS count FROM suggestion_preferences WHERE enabled = 1 AND has_saved_plan = 1"
    ).first<{ count: number }>();
    const pendingPushes = await env.RULES_DB.prepare(
      "SELECT COUNT(*) AS count FROM notification_deliveries WHERE push_status = 'pending'"
    ).first<{ count: number }>();

    return json({
      readiness: pushReadiness(env),
      stats: {
        total_devices: stats?.total_devices ?? 0,
        ios_active: stats?.ios_active ?? 0,
        android_active: stats?.android_active ?? 0,
        suggestion_subscribers: savedPlans?.count ?? 0,
        pending_pushes: pendingPushes?.count ?? 0,
      },
      campaigns: campaigns.results,
      suggestion_rules: rules,
      last_run: lastRun,
    });
  }

  if (pathname === "/v1/admin/notifications/estimate" && request.method === "POST") {
    const body = await readJson(request, 8_192);
    if (!body) return json({ error: "Send a JSON object." }, 400);
    const category = typeof body.category === "string" && ALLOWED_CATEGORIES.has(body.category) ? body.category : "announcement";
    const deliveryMode = typeof body.delivery_mode === "string" && ALLOWED_DELIVERY_MODES.has(body.delivery_mode) ? body.delivery_mode : "push_and_inbox";
    const audience = parseAudience(body.audience);
    const { sql, binds } = audienceWhere(category, deliveryMode, audience);
    const counts = await env.RULES_DB.prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN token_active = 1 AND push_token != '' THEN 1 ELSE 0 END) AS pushable FROM push_devices WHERE ${sql}`
    ).bind(...binds).first<{ total: number; pushable: number | null }>();
    return json({
      estimated_devices: counts?.total ?? 0,
      estimated_pushable: deliveryMode === "inbox_only" ? 0 : (counts?.pushable ?? 0),
    });
  }

  if (pathname === "/v1/admin/notifications/campaigns" && request.method === "POST") {
    const body = await readJson(request, 32_768);
    if (!body) return json({ error: "Send a JSON object." }, 400);
    const category = typeof body.category === "string" && ALLOWED_CATEGORIES.has(body.category) && body.category !== "suggestion"
      ? body.category
      : "announcement";
    const titleEn = cleanText(body.title_en, 120);
    const bodyEn = cleanText(body.body_en, 500);
    if (!titleEn || !bodyEn) return json({ error: "English title and message body are required." }, 400);
    const actionType = typeof body.action_type === "string" && ALLOWED_ACTION_TYPES.has(body.action_type) ? body.action_type : "none";
    const actionTarget = cleanText(body.action_target, 300);
    const deliveryMode = typeof body.delivery_mode === "string" && ALLOWED_DELIVERY_MODES.has(body.delivery_mode) ? body.delivery_mode : "push_and_inbox";
    const audience = parseAudience(body.audience);

    const translations: Record<string, { title: string; body: string }> = {};
    if (body.translations && typeof body.translations === "object" && !Array.isArray(body.translations)) {
      for (const [lang, rawVal] of Object.entries(body.translations as Record<string, unknown>)) {
        if (!ALLOWED_LANGS.has(lang) || lang === "en" || !rawVal || typeof rawVal !== "object") continue;
        const t = cleanText((rawVal as Record<string, unknown>).title, 120);
        const b = cleanText((rawVal as Record<string, unknown>).body, 500);
        if (t || b) translations[lang] = { title: t || titleEn, body: b || bodyEn };
      }
    }

    const mode = body.mode === "schedule" ? "schedule" : body.mode === "draft" ? "draft" : "send_now";
    let scheduledFor: string | null = null;
    if (mode === "schedule") {
      if (typeof body.scheduled_for !== "string" || !Number.isFinite(Date.parse(body.scheduled_for))) {
        return json({ error: "Provide a valid ISO timestamp for scheduled_for." }, 400);
      }
      scheduledFor = new Date(body.scheduled_for).toISOString();
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const initialStatus = mode === "schedule" ? "scheduled" : "draft";

    await env.RULES_DB.prepare(
      `INSERT INTO notification_campaigns
       (id, kind, category, title_en, body_en, translations_json, action_type, action_target, delivery_mode, audience_json, status, scheduled_for, created_at)
       VALUES (?, 'cms', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, category, titleEn, bodyEn, JSON.stringify(translations),
      actionType, actionTarget, deliveryMode, JSON.stringify(audience), initialStatus, scheduledFor, nowIso
    ).run();

    const campaign = await env.RULES_DB.prepare("SELECT * FROM notification_campaigns WHERE id = ?").bind(id).first<CampaignRow>();
    if (!campaign) return json({ error: "Could not create campaign." }, 500);

    let queued = { targeted: 0, inboxOnly: false };
    if (mode === "send_now") {
      queued = await enqueueCampaignDeliveries(env.RULES_DB, campaign, nowIso);
    }

    const updated = await env.RULES_DB.prepare("SELECT * FROM notification_campaigns WHERE id = ?").bind(id).first<CampaignRow>();
    return json({ campaign: updated, targeted: queued.targeted }, 201);
  }

  const testMatch = pathname.match(/^\/v1\/admin\/notifications\/campaigns\/([^/]+)\/test$/);
  if (testMatch && request.method === "POST") {
    const campaignId = decodeURIComponent(testMatch[1]);
    const campaign = await env.RULES_DB.prepare("SELECT * FROM notification_campaigns WHERE id = ?").bind(campaignId).first<CampaignRow>();
    if (!campaign) return json({ error: "Campaign not found." }, 404);

    const body = await readJson(request, 2_048);
    const deviceId = typeof body?.device_id === "string" && UUID_RE.test(body.device_id.trim()) ? body.device_id.trim().toLowerCase() : null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    let targetDevice: { device_id: string; platform: "ios" | "android"; push_token: string; token_active: number; language: string } | null = null;
    if (deviceId) {
      targetDevice = await env.RULES_DB.prepare(
        "SELECT device_id, platform, push_token, token_active, language FROM push_devices WHERE device_id = ?"
      ).bind(deviceId).first();
    } else if (email) {
      targetDevice = await env.RULES_DB.prepare(
        `SELECT pd.device_id, pd.platform, pd.push_token, pd.token_active, pd.language
         FROM push_devices pd
         JOIN account_users u ON u.id = pd.user_id
         WHERE u.email = ? COLLATE NOCASE
         ORDER BY pd.token_active DESC, pd.updated_at DESC
         LIMIT 1`
      ).bind(email).first();
    }
    if (!targetDevice) return json({ error: "No matching registered device found for that device ID or account email." }, 404);

    const { title, body: msgBody } = pickLocalizedText(campaign.title_en, campaign.body_en, campaign.translations_json, targetDevice.language);
    const deliveryId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await env.RULES_DB.prepare(
      `INSERT INTO notification_deliveries
       (id, campaign_id, device_id, category, title, body, action_type, action_target, push_status, inbox_visible, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).bind(
      deliveryId, targetDevice.device_id, campaign.category, `[Test] ${title}`, msgBody,
      campaign.action_type, campaign.action_target, targetDevice.token_active === 1 ? "pending" : "skipped", nowIso
    ).run();

    let pushResult = { ok: false, error: "no_push_token" };
    if (targetDevice.token_active === 1 && targetDevice.push_token) {
      const res = await sendPush(
        env,
        { platform: targetDevice.platform, push_token: targetDevice.push_token },
        {
          delivery_id: deliveryId,
          category: campaign.category,
          title: `[Test] ${title}`,
          body: msgBody,
          action_type: campaign.action_type,
          action_target: campaign.action_target,
        },
        fetchFn
      );
      pushResult = { ok: res.ok, error: res.error || "" };
      await env.RULES_DB.prepare("UPDATE notification_deliveries SET push_status = ?, error_text = ?, sent_at = ? WHERE id = ?")
        .bind(res.ok ? "sent" : "failed", res.error || "", res.ok ? nowIso : null, deliveryId).run();
    }

    return json({ ok: true, device_id: targetDevice.device_id, platform: targetDevice.platform, push: pushResult });
  }

  const dispatchMatch = pathname.match(/^\/v1\/admin\/notifications\/campaigns\/([^/]+)\/dispatch$/);
  if (dispatchMatch && request.method === "POST") {
    const campaignId = decodeURIComponent(dispatchMatch[1]);
    const campaign = await env.RULES_DB.prepare("SELECT * FROM notification_campaigns WHERE id = ?").bind(campaignId).first<CampaignRow>();
    if (!campaign) return json({ error: "Campaign not found." }, 404);
    if (campaign.status === "draft" || campaign.status === "scheduled") {
      await enqueueCampaignDeliveries(env.RULES_DB, campaign, new Date().toISOString());
    }
    const result = await dispatchPendingPushes(env, DISPATCH_CHUNK, Date.now(), fetchFn, campaignId, true);
    const updated = await env.RULES_DB.prepare("SELECT * FROM notification_campaigns WHERE id = ?").bind(campaignId).first<CampaignRow>();
    return json({ ...result, campaign: updated });
  }

  const cancelMatch = pathname.match(/^\/v1\/admin\/notifications\/campaigns\/([^/]+)\/cancel$/);
  if (cancelMatch && request.method === "POST") {
    const campaignId = decodeURIComponent(cancelMatch[1]);
    await env.RULES_DB.prepare(
      "UPDATE notification_campaigns SET status = 'cancelled' WHERE id = ? AND status IN ('draft', 'scheduled')"
    ).bind(campaignId).run();
    return json({ ok: true });
  }

  const deleteMatch = pathname.match(/^\/v1\/admin\/notifications\/campaigns\/([^/]+)$/);
  if (deleteMatch && request.method === "DELETE") {
    const campaignId = decodeURIComponent(deleteMatch[1]);
    await env.RULES_DB.prepare("DELETE FROM notification_campaigns WHERE id = ?").bind(campaignId).run();
    return json({ deleted: true });
  }

  if (pathname === "/v1/admin/notifications/rules" && request.method === "PUT") {
    const body = await readJson(request, 4_096);
    if (!body) return json({ error: "Send a JSON object." }, 400);
    const saved = await saveSuggestionRules(env.RULES_DB, body);
    return json({ suggestion_rules: saved });
  }

  if (pathname === "/v1/admin/notifications/run-suggestions" && request.method === "POST") {
    const refresh = await refreshActiveSpotForecasts(env, Date.now(), fetchFn);
    const evalRes = await evaluateSuggestionChunk(env, Date.now(), 15);
    const dispatchRes = await dispatchPendingPushes(env, DISPATCH_CHUNK, Date.now(), fetchFn, undefined, true);
    return json({ refresh, evaluation: evalRes, dispatch: dispatchRes });
  }

  return json({ error: "Not found" }, 404);
}
