-- Push devices, saved suggestion preferences, forecast caches, and CMS/suggestion notification deliveries
CREATE TABLE IF NOT EXISTS push_devices (
  device_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES account_users(id) ON DELETE SET NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  push_token TEXT NOT NULL DEFAULT '',
  token_active INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'en',
  rules_area TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '',
  allow_suggestions INTEGER NOT NULL DEFAULT 0,
  allow_rules_alerts INTEGER NOT NULL DEFAULT 1,
  allow_announcements INTEGER NOT NULL DEFAULT 1,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS push_devices_user_idx ON push_devices(user_id);
CREATE INDEX IF NOT EXISTS push_devices_active_idx ON push_devices(token_active, platform);

CREATE TABLE IF NOT EXISTS suggestion_preferences (
  device_id TEXT PRIMARY KEY REFERENCES push_devices(device_id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0,
  has_saved_plan INTEGER NOT NULL DEFAULT 0,
  location_mode TEXT NOT NULL DEFAULT 'near_me',
  origin_name TEXT NOT NULL DEFAULT '',
  origin_lat REAL,
  origin_lon REAL,
  spot_name TEXT NOT NULL DEFAULT '',
  station_id TEXT NOT NULL DEFAULT '',
  radius_km INTEGER NOT NULL DEFAULT 50,
  boat INTEGER NOT NULL DEFAULT 0,
  shore_setting TEXT NOT NULL DEFAULT 'GENERAL',
  comfort_band INTEGER NOT NULL DEFAULT 1,
  land_priority TEXT NOT NULL DEFAULT 'BALANCED',
  walk_minutes INTEGER NOT NULL DEFAULT 0,
  priority TEXT NOT NULL DEFAULT 'WEATHER',
  tide_phase TEXT NOT NULL DEFAULT 'AROUND_HIGH',
  daylight_only INTEGER NOT NULL DEFAULT 0,
  hours_mode TEXT NOT NULL DEFAULT 'ANY',
  hours_start TEXT NOT NULL DEFAULT '',
  hours_end TEXT NOT NULL DEFAULT '',
  session_hours INTEGER NOT NULL DEFAULT 2,
  days_mode TEXT NOT NULL DEFAULT 'any',
  preferred_hour_nz INTEGER NOT NULL DEFAULT 18,
  last_evaluated_day TEXT NOT NULL DEFAULT '',
  last_notified_at TEXT NOT NULL DEFAULT '',
  last_notified_key TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS suggestion_preferences_eval_idx ON suggestion_preferences(enabled, has_saved_plan, last_evaluated_day);

CREATE TABLE IF NOT EXISTS spot_forecast_cache (
  spot_key TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tide_station_cache (
  station_key TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_campaigns (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('cms', 'window_suggestion')),
  category TEXT NOT NULL CHECK (category IN ('rules', 'skills', 'announcement', 'suggestion')),
  title_en TEXT NOT NULL,
  body_en TEXT NOT NULL,
  translations_json TEXT NOT NULL DEFAULT '{}',
  action_type TEXT NOT NULL DEFAULT 'none',
  action_target TEXT NOT NULL DEFAULT '',
  delivery_mode TEXT NOT NULL DEFAULT 'push_and_inbox',
  audience_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  scheduled_for TEXT,
  targeted_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  opened_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX IF NOT EXISTS notification_campaigns_status_idx ON notification_campaigns(status, scheduled_for);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES notification_campaigns(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES push_devices(device_id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_type TEXT NOT NULL DEFAULT 'none',
  action_target TEXT NOT NULL DEFAULT '',
  push_status TEXT NOT NULL DEFAULT 'pending',
  inbox_visible INTEGER NOT NULL DEFAULT 1,
  error_text TEXT NOT NULL DEFAULT '',
  read_at TEXT,
  opened_at TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX IF NOT EXISTS notification_deliveries_push_idx ON notification_deliveries(push_status, created_at);
CREATE INDEX IF NOT EXISTS notification_deliveries_inbox_idx ON notification_deliveries(device_id, inbox_visible, created_at);
