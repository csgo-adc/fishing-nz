# Notifications & Backend Fishing Window Suggestions

Fishdays - NZ supports two connected notification flows, engineered to stay within **Cloudflare Workers Free Plan** limits (10 ms CPU, 50 external subrequests per invocation, 5 cron triggers):

1. **CMS Broadcasts & Targeted Alerts** (`/admin/notifications`): send push + in-app inbox messages (English + optional `zh-Hans`, `zh-Hant`, `ko`, `hi` translations) filtered by platform, rules area, language, or app version, with live audience estimation, test push, chunked dispatch (35 pushes per request), scheduling, and open-rate metrics.
2. **Backend Fishing Window Suggestions**: evaluates candidate fishing spots on Cloudflare Worker crons using Open-Meteo weather/marine forecasts and LINZ daily tide tables **only for devices that have saved a fishing plan and opted in**.

---

## Architecture Overview

| Component | Role |
| :--- | :--- |
| D1 (`0016_notifications.sql`) | `push_devices`, `suggestion_preferences`, `spot_forecast_cache`, `tide_station_cache`, `notification_campaigns`, `notification_deliveries` |
| `src/push-sender.ts` | Direct APNs HTTP/2 (`.p8` ES256 JWT) for iOS and FCM HTTP v1 (Service Account RS256 OAuth2) for Android, caching auth tokens in `app_settings` |
| `src/window-suggester.ts` | Ports safety gates, land/boat comfort bands, tide/sun fit, cooldown/dedup, Thursday Weekend Outlook, and `/w/<shortId>` shared-window creation |
| `src/notifications.ts` | App endpoints (`/v1/notifications/*`), CMS admin endpoints (`/v1/admin/notifications/*`), and chunked cron tick (`processNotificationTick`) |
| `web/src/app/admin/notifications/` | Admin CMS UI + 1-click links from CMS Rules and Skills pages |
| Android (`NotificationStore`, `FishdaysMessagingService`) | FCM registration, notification channels, preference sync, In-App Inbox, Notification Settings |
| iOS (`NotificationService`, `NotificationsView`) | Native APNs registration (no third-party SDK), preference sync, In-App Inbox, Notification Settings |

### Cloudflare Free Plan Cron Schedule (`wrangler.toml`)

- `0 16 * * *`: Daily MPI rules check, reminders, and retention cleanup (prunes deliveries > 30 days, forecast cache > 7 days, tide cache > 45 days, inactive tokens > 180 days).
- `0 4 * * *`: Daily batch Open-Meteo forecast refresh (~25 spots/call) and LINZ tide cache refresh for active spots, followed by one tick.
- `*/5 * * * *`: Lightweight worker tick that promotes due scheduled campaigns, evaluates up to 15 eligible users per tick (outside NZ quiet hours), and dispatches up to 35 pending pushes per tick.

---

## Privacy & Strict Opt-In Rules

- **No plan = no suggestion:** If `has_saved_plan = 0` or `enabled = 0`, the backend skips evaluation and sends nothing.
- **Coordinate rounding & clearing:** `PUT /v1/notifications/preferences` rounds `origin_lat`/`origin_lon` to 2 decimal places (~1.1 km). Turning suggestions off immediately clears stored coordinates and spot/station names on the server.
- **Separate device ID:** Push registration uses its own random UUID (`notification_device_id`), separate from optional analytics preferences.
- **In-app inbox:** Works even if OS push permissions are turned off.

---

## One-Time Secret Setup (`wrangler secret put`)

Run these inside `server/fishial-proxy` to enable live OS push delivery (Inbox works without them):

### iOS (Apple APNs)
1. In Apple Developer Portal → Certificates, Identifiers & Profiles → Keys, create a key with **Apple Push Notifications service (APNs)** enabled.
2. Upload secrets (`APPLE_TEAM_ID` and `APPLE_BUNDLE_ID` are already in `wrangler.toml`):
   ```bash
   wrangler secret put APNS_KEY_ID
   wrangler secret put APNS_PRIVATE_KEY   # Paste the full .p8 file contents
   ```

### Android (Firebase Cloud Messaging HTTP v1)
1. In Firebase Console → Project Settings → Service accounts, click **Generate new private key** for the project matching `app/google-services.json`.
2. Upload the three fields from the downloaded JSON:
   ```bash
   wrangler secret put FCM_PROJECT_ID
   wrangler secret put FCM_CLIENT_EMAIL
   wrangler secret put FCM_PRIVATE_KEY    # Paste the private_key PEM string
   ```
