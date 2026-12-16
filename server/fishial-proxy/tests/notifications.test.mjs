import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";
import { bundleWorker } from "./load-worker.mjs";

const ADMIN = "admin-token-".padEnd(40, "n");
const hash = (value) => createHash("sha256").update(value).digest("hex");

async function loadModule(entryRelative) {
  const result = await build({
    entryPoints: [new URL(entryRelative, import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    platform: "browser",
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`);
}

test("notifications: device sync, strict no-plan rule, backend window suggester, CMS dispatch, inbox, and deletion", { timeout: 90_000 }, async (t) => {
  const mf = new Miniflare({
    modules: true,
    script: await bundleWorker(),
    compatibilityDate: "2024-09-23",
    d1Databases: { RULES_DB: "notifications-tests" },
    bindings: {
      ACCOUNT_ADMIN_TOKEN: ADMIN,
      AUTH_BASE_URL: "https://fishing.fishnz.space",
      APPLE_TEAM_ID: "8T7835869S",
      APPLE_BUNDLE_ID: "nz.fishingnz.catchcheck",
    },
  });

  try {
    const db = await mf.getD1Database("RULES_DB");
    const migrations = new URL("../migrations/", import.meta.url);
    for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
      for (const statement of readFileSync(new URL(file, migrations), "utf8").split(";").filter((sql) => sql.trim())) {
        await db.prepare(statement).run();
      }
    }

    const now = new Date().toISOString();
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const userId = "11111111-1111-4111-8111-111111111111";
    const sessionToken = "a".repeat(64);
    await db.prepare(
      "INSERT INTO account_users (id, email, password_hash, password_salt, display_name, created_at, updated_at, email_verified) VALUES (?, ?, 'hash', 'salt', 'Angler', ?, ?, 1)"
    ).bind(userId, "angler@example.com", now, now).run();
    await db.prepare("INSERT INTO account_sessions VALUES (?, ?, ?, ?)").bind(hash(sessionToken), userId, now, future).run();

    const iosDev = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const androidDev = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const noPlanDev = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

    const apiCall = (path, method = "GET", body = undefined, headers = {}) =>
      mf.dispatchFetch(`https://fishing.fishnz.space${path}`, {
        method,
        headers: {
          ...(body ? { "content-type": "application/json" } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });

    const adminCall = (path, method = "GET", body = undefined) =>
      apiCall(`/v1/admin/notifications${path}`, method, body, { "x-account-admin-token": ADMIN });

    await t.test("device registration and coordinate rounding/clearing privacy", async () => {
      const regIos = await apiCall("/v1/notifications/device", "PUT", {
        device_id: iosDev,
        platform: "ios",
        push_token: "apns-hex-token-1",
        language: "zh-Hans",
        rules_area: "auckland-kermadec",
        app_version: "1.0.86",
        allow_suggestions: true,
        allow_rules_alerts: true,
        allow_announcements: true,
      }, { authorization: `Bearer ${sessionToken}` });
      assert.equal(regIos.status, 200);

      const regAndroid = await apiCall("/v1/notifications/device", "PUT", {
        device_id: androidDev,
        platform: "android",
        push_token: "fcm-token-1",
        language: "en",
        rules_area: "central",
        app_version: "1.0.86",
        allow_suggestions: true,
      });
      assert.equal(regAndroid.status, 200);

      const prefOn = await apiCall("/v1/notifications/preferences", "PUT", {
        device_id: androidDev,
        platform: "android",
        enabled: true,
        has_saved_plan: true,
        location_mode: "NEAR_ME",
        origin_name: "Auckland",
        origin_lat: -36.848461,
        origin_lon: 174.763336,
        radius_km: 50,
        boat: false,
      });
      assert.equal(prefOn.status, 200);

      const stored = await db.prepare("SELECT origin_lat, origin_lon, enabled, has_saved_plan FROM suggestion_preferences WHERE device_id = ?")
        .bind(androidDev).first();
      assert.equal(stored.enabled, 1);
      assert.equal(stored.has_saved_plan, 1);
      assert.equal(stored.origin_lat, -36.85);
      assert.equal(stored.origin_lon, 174.76);

      // Turning off clears coordinates from DB immediately.
      const prefOff = await apiCall("/v1/notifications/preferences", "PUT", {
        device_id: androidDev,
        platform: "android",
        enabled: false,
        has_saved_plan: true,
        origin_lat: -36.848461,
        origin_lon: 174.763336,
      });
      assert.equal(prefOff.status, 200);
      const cleared = await db.prepare("SELECT origin_lat, origin_lon, spot_name, enabled FROM suggestion_preferences WHERE device_id = ?")
        .bind(androidDev).first();
      assert.equal(cleared.enabled, 0);
      assert.equal(cleared.origin_lat, null);
      assert.equal(cleared.origin_lon, null);
      assert.equal(cleared.spot_name, "");
    });

    await t.test("strict no-plan-no-suggestion rule and window scoring with /w/ short link", async () => {
      const suggester = await loadModule("../src/window-suggester.ts");
      // Register noPlanDev with suggestions enabled in device row, but has_saved_plan = false.
      await apiCall("/v1/notifications/device", "PUT", {
        device_id: noPlanDev,
        platform: "android",
        push_token: "fcm-token-noplan",
        allow_suggestions: true,
      });
      await apiCall("/v1/notifications/preferences", "PUT", {
        device_id: noPlanDev,
        platform: "android",
        enabled: true,
        has_saved_plan: false,
        origin_lat: -36.85,
        origin_lon: 174.76,
      });

      // Enable androidDev with a specific spot ("Bucklands Beach" -> id "bucklands-beach-land").
      await apiCall("/v1/notifications/preferences", "PUT", {
        device_id: androidDev,
        platform: "android",
        enabled: true,
        has_saved_plan: true,
        location_mode: "SPECIFIC_LOCATION",
        spot_name: "Bucklands Beach",
        boat: false,
        shore_setting: "BEACH",
        comfort_band: 0,
        daylight_only: true,
        days_mode: "any",
      });

      // Build deterministic hourly forecast 20h from a fixed NZ afternoon (15:00 NZDT = 02:00 UTC).
      // Pick a Tuesday in Dec 2026: 2026-12-15 15:00 NZDT (02:00 UTC).
      const nowMs = Date.UTC(2026, 11, 15, 2, 0, 0);
      const startEpoch = Math.floor(nowMs / 1000);
      const hours = [];
      const marine = {};
      const solar = {};
      for (let d = 0; d < 4; d++) {
        const dayDate = new Date(nowMs + d * 86_400_000);
        const dateKey = suggester.nzDateParts(dayDate.getTime()).dateKey;
        const [y, m, dd] = dateKey.split("-").map(Number);
        const sunrise = suggester.nzWallClockToEpochSec(y, m, dd, 6, 0);
        const sunset = suggester.nzWallClockToEpochSec(y, m, dd, 20, 30);
        solar[dateKey] = [sunrise, sunset];
      }
      for (let h = 0; h < 72; h++) {
        const t = startEpoch + h * 3600;
        // Make hours 18..22 calm (8 km/h wind, 0 rain, 18C, 0.4 m waves) and earlier hours stormy (60 km/h wind).
        const calm = h >= 18 && h <= 24;
        hours.push({
          t,
          w: calm ? 8 : 60,
          g: calm ? 12 : 75,
          r: calm ? 0 : 2.0,
          p: calm ? 5 : 90,
          c: calm ? 1 : 95,
          d: 45,
          f: 19,
        });
        marine[String(t)] = [calm ? 0.4 : 3.2, calm ? 8 : 14];
      }

      await db.prepare(
        "INSERT INTO spot_forecast_cache (spot_key, fetched_at, payload_json) VALUES (?, ?, ?) ON CONFLICT(spot_key) DO UPDATE SET payload_json = excluded.payload_json"
      ).bind("bucklands-beach-land", new Date(nowMs).toISOString(), JSON.stringify({ hours, marine, solar })).run();

      const evalRes = await suggester.evaluateSuggestionChunk({ RULES_DB: db, AUTH_BASE_URL: "https://fishing.fishnz.space" }, nowMs, 15);
      assert.equal(evalRes.queued, 1);

      // noPlanDev must have zero inbox items.
      const noPlanInbox = await (await apiCall("/v1/notifications/inbox", "GET", undefined, { "x-device-id": noPlanDev })).json();
      assert.equal(noPlanInbox.items.length, 0);

      // androidDev has the window suggestion with a valid /w/<shortId> link.
      const androidInbox = await (await apiCall("/v1/notifications/inbox", "GET", undefined, { "x-device-id": androidDev })).json();
      assert.equal(androidInbox.items.length, 1);
      assert.equal(androidInbox.items[0].category, "suggestion");
      assert.equal(androidInbox.items[0].action_type, "window");
      const match = androidInbox.items[0].action_target.match(/\/w\/([A-Za-z0-9]+)$/);
      assert.ok(match);

      // Verify the generated short link opens cleanly via GET /w/<id>.
      const sharePage = await mf.dispatchFetch(androidInbox.items[0].action_target);
      assert.equal(sharePage.status, 200);
      const html = await sharePage.text();
      assert.match(html, /Bucklands Beach/);

      // Running again immediately is skipped by cooldown/dedup/evaluated_day.
      const second = await suggester.evaluateSuggestionChunk({ RULES_DB: db, AUTH_BASE_URL: "https://fishing.fishnz.space" }, nowMs + 3600_000, 15);
      assert.equal(second.queued, 0);

      // Boat safety gate rejects 2.1m wave even if wind is calm.
      const boatSpot = suggester.WORKER_SPOTS.find((s) => s.boat);
      const badMarine = {};
      for (const h of hours) badMarine[String(h.t)] = [2.1, 8];
      const boatWins = suggester.evaluateSpotWindows(
        boatSpot,
        2,
        null,
        { hours: hours.map((h) => ({ ...h, w: 8, g: 12, r: 0, p: 5, c: 1 })), marine: badMarine, solar },
        [],
        { boat: 1, session_hours: 2, priority: "WEATHER", shore_setting: "GENERAL", daylight_only: 1, hours_mode: "ANY" },
        startEpoch + 12 * 3600,
        startEpoch + 60 * 3600,
        false
      );
      assert.equal(boatWins.length, 0);
    });

    await t.test("CMS campaign creation, localization, inbox open tracking, chunked push dispatch, and dead-token cleanup", async () => {
      // Unauthorized admin call fails.
      const unauth = await apiCall("/v1/admin/notifications", "GET");
      assert.equal(unauth.status, 401);

      // Estimate targeting Auckland rules area (iosDev).
      const est = await (await adminCall("/estimate", "POST", {
        category: "rules",
        delivery_mode: "push_and_inbox",
        audience: { rules_area: "auckland-kermadec" },
      })).json();
      assert.equal(est.estimated_devices, 1);

      // Create localized campaign targeting all devices.
      const created = await adminCall("/campaigns", "POST", {
        category: "rules",
        title_en: "Rules updated",
        body_en: "Check latest limits before heading out.",
        translations: {
          "zh-Hans": { title: "规则更新", body: "出发前请查看最新限额。" },
        },
        action_type: "rules",
        action_target: "auckland-kermadec",
        delivery_mode: "push_and_inbox",
        audience: { platform: "all" },
        mode: "send_now",
      });
      assert.equal(created.status, 201);
      const createdJson = await created.json();
      assert.equal(createdJson.targeted, 3);

      // iosDev receives zh-Hans text; androidDev falls back to English.
      const iosInbox = await (await apiCall("/v1/notifications/inbox", "GET", undefined, { "x-device-id": iosDev })).json();
      assert.equal(iosInbox.items[0].title, "规则更新");
      assert.equal(iosInbox.unread_count, 1);

      // Opening delivery increments campaign opened_count and marks read.
      const openRes = await apiCall(`/v1/notifications/${iosInbox.items[0].id}/open`, "POST", {}, { "x-device-id": iosDev });
      assert.equal(openRes.status, 200);
      const afterOpen = await db.prepare("SELECT opened_count FROM notification_campaigns WHERE id = ?").bind(createdJson.campaign.id).first();
      assert.equal(afterOpen.opened_count, 1);

      // Test chunked push dispatch directly with mocked APNs & FCM credentials.
      const ecKeys = generateKeyPairSync("ec", { namedCurve: "P-256" });
      const rsaKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
      const notifMod = await loadModule("../src/notifications.ts");
      const fetchCalls = [];
      const mockFetch = async (url) => {
        fetchCalls.push(url);
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(JSON.stringify({ access_token: "mock-fcm-access", expires_in: 3600 }), { status: 200 });
        }
        if (url.includes("api.push.apple.com")) {
          // Simulate permanent 410 Unregistered for iosDev.
          return new Response(JSON.stringify({ reason: "Unregistered" }), { status: 410 });
        }
        if (url.includes("fcm.googleapis.com")) {
          return new Response(JSON.stringify({ name: "projects/test/messages/1" }), { status: 200 });
        }
        return new Response("not found", { status: 404 });
      };

      const dispatchRes = await notifMod.dispatchPendingPushes(
        {
          RULES_DB: db,
          APNS_KEY_ID: "KEY1234567",
          APNS_PRIVATE_KEY: ecKeys.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
          APPLE_TEAM_ID: "8T7835869S",
          APPLE_BUNDLE_ID: "nz.fishingnz.catchcheck",
          FCM_PROJECT_ID: "fishdays-test",
          FCM_CLIENT_EMAIL: "fcm@fishdays-test.iam.gserviceaccount.com",
          FCM_PRIVATE_KEY: rsaKeys.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
        },
        35,
        Date.now(),
        mockFetch,
        createdJson.campaign.id,
        true
      );
      assert.equal(dispatchRes.sent, 2);
      assert.equal(dispatchRes.failed, 1);
      assert.equal(dispatchRes.remaining, 0);
      assert.ok(fetchCalls.some((u) => u.includes("api.push.apple.com/3/device/apns-hex-token-1")));
      assert.ok(fetchCalls.some((u) => u.includes("fcm.googleapis.com/v1/projects/fishdays-test/messages:send")));

      // Dead APNs token must be deactivated automatically.
      const iosRow = await db.prepare("SELECT token_active, last_error FROM push_devices WHERE device_id = ?").bind(iosDev).first();
      assert.equal(iosRow.token_active, 0);
      assert.equal(iosRow.last_error, "Unregistered");

      // Campaign should be finalized as sent.
      const campRow = await db.prepare("SELECT status, sent_count, failed_count FROM notification_campaigns WHERE id = ?").bind(createdJson.campaign.id).first();
      assert.equal(campRow.status, "sent");
      assert.equal(campRow.sent_count, 2);
      assert.equal(campRow.failed_count, 1);
    });

    await t.test("scheduled campaign promotion in cron and account deletion cascade", async () => {
      const notifMod = await loadModule("../src/notifications.ts");
      const pastIso = new Date(Date.now() - 60_000).toISOString();
      const sched = await (await adminCall("/campaigns", "POST", {
        category: "skills",
        title_en: "New knot guide",
        body_en: "Learn the FG knot.",
        delivery_mode: "inbox_only",
        audience: { platform: "android" },
        mode: "schedule",
        scheduled_for: pastIso,
      })).json();
      assert.equal(sched.campaign.status, "scheduled");

      const tick = await notifMod.processNotificationTick({ RULES_DB: db }, Date.now(), fetch);
      assert.equal(tick.promoted, 1);

      const afterTick = await db.prepare("SELECT status, targeted_count FROM notification_campaigns WHERE id = ?").bind(sched.campaign.id).first();
      assert.equal(afterTick.status, "sent");
      assert.equal(afterTick.targeted_count, 2);

      // Deleting the account deletes its linked push_devices row.
      const del = await apiCall("/v1/me", "DELETE", { confirm: true }, { authorization: `Bearer ${sessionToken}` });
      assert.equal(del.status, 200);
      const iosGone = await db.prepare("SELECT device_id FROM push_devices WHERE device_id = ?").bind(iosDev).first();
      assert.equal(iosGone, null);
    });
  } finally {
    await mf.dispose();
  }
});
