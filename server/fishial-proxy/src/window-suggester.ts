import spotsData from "./spots-data.json";
import { decodeSharedWindow, type SharedWindow } from "./share";

export type SpotEntry = {
  id: string;
  name: string;
  area: string;
  lat: number;
  lon: number;
  boat: boolean;
};

export type StationEntry = {
  name: string;
  csv_name: string;
  lat: number;
  lon: number;
  url: string;
};

export const WORKER_SPOTS: SpotEntry[] = spotsData.spots;
export const WORKER_STATIONS: StationEntry[] = spotsData.stations;

export type SuggestionRulesConfig = {
  enabled: boolean;
  min_comfort_grade: number;
  lookahead_min_hours: number;
  lookahead_max_hours: number;
  cooldown_days: number;
  weekend_outlook_enabled: boolean;
  quiet_start_hour_nz: number;
  quiet_end_hour_nz: number;
};

export const DEFAULT_SUGGESTION_RULES: SuggestionRulesConfig = {
  enabled: true,
  min_comfort_grade: 0,
  lookahead_min_hours: 12,
  lookahead_max_hours: 72,
  cooldown_days: 3,
  weekend_outlook_enabled: true,
  quiet_start_hour_nz: 21,
  quiet_end_hour_nz: 7,
};

export type SuggestionPrefRow = {
  device_id: string;
  user_id: string | null;
  platform: "ios" | "android";
  push_token: string;
  token_active: number;
  language: string;
  allow_suggestions: number;
  enabled: number;
  has_saved_plan: number;
  location_mode: string;
  origin_name: string;
  origin_lat: number | null;
  origin_lon: number | null;
  spot_name: string;
  station_id: string;
  radius_km: number;
  boat: number;
  shore_setting: string;
  comfort_band: number;
  land_priority: string;
  walk_minutes: number;
  priority: string;
  tide_phase: string;
  daylight_only: number;
  hours_mode: string;
  hours_start: string;
  hours_end: string;
  session_hours: number;
  days_mode: string;
  preferred_hour_nz: number;
  last_evaluated_day: string;
  last_notified_at: string;
  last_notified_key: string;
};

export type CachedForecast = {
  hours: Array<{
    t: number; // unix sec
    w: number | null; // wind km/h
    g: number | null; // gust km/h
    r: number | null; // rain mm
    p: number | null; // rain probability %
    c: number | null; // wmo weather code
    d: number | null; // wind dir deg
    f: number | null; // apparent temp C
  }>;
  marine: Record<string, [number | null, number | null]>; // unixSec -> [wave m, period s]
  solar: Record<string, [number, number]>; // YYYY-MM-DD -> [sunriseEpoch, sunsetEpoch]
};

export type TideEvent = { at: number; height: number; high: boolean };

const RULES_SETTING_KEY = "suggestion_rules";
const LAST_RUN_SETTING_KEY = "suggestion_last_run";
const SHORT_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const FORECAST_CACHE_TTL_MS = 12 * 3600 * 1000;
const TIDE_CACHE_TTL_MS = 30 * 86_400_000;
const SHARE_LIFETIME_DAYS = 60;

const NZ_FORMATTER = new Intl.DateTimeFormat("en-NZ", {
  timeZone: "Pacific/Auckland",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hour12: false,
});

export function nzDateParts(epochMs: number): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: string;
  dateKey: string;
} {
  const parts = NZ_FORMATTER.formatToParts(new Date(epochMs));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const weekday = map.weekday || "";
  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, hour, minute, weekday, dateKey };
}

export function nzWallClockToEpochSec(year: number, month: number, day: number, hour: number, minute: number): number {
  const approxUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  // Auckland is UTC+12 or UTC+13. Probe offsets to find exact match.
  for (const offsetHours of [13, 12]) {
    const candidateMs = approxUtc - offsetHours * 3600_000;
    const check = nzDateParts(candidateMs);
    if (check.year === year && check.month === month && check.day === day && check.hour === hour && check.minute === minute) {
      return Math.floor(candidateMs / 1000);
    }
  }
  return Math.floor((approxUtc - 12 * 3600_000) / 1000);
}

export function isQuietHoursNz(hourNz: number, rules: SuggestionRulesConfig): boolean {
  const start = rules.quiet_start_hour_nz;
  const end = rules.quiet_end_hour_nz;
  if (start === end) return false;
  if (start > end) return hourNz >= start || hourNz < end;
  return hourNz >= start && hourNz < end;
}

export async function loadSuggestionRules(db: D1Database): Promise<SuggestionRulesConfig> {
  try {
    const row = await db.prepare("SELECT value FROM app_settings WHERE key = ?").bind(RULES_SETTING_KEY).first<{ value: string }>();
    if (!row) return { ...DEFAULT_SUGGESTION_RULES };
    const parsed = JSON.parse(row.value) as Partial<SuggestionRulesConfig>;
    return normalizeSuggestionRules(parsed);
  } catch {
    return { ...DEFAULT_SUGGESTION_RULES };
  }
}

export function normalizeSuggestionRules(input: Partial<SuggestionRulesConfig>): SuggestionRulesConfig {
  const clampInt = (value: unknown, fallback: number, min: number, max: number) =>
    typeof value === "number" && Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const minH = clampInt(input.lookahead_min_hours, DEFAULT_SUGGESTION_RULES.lookahead_min_hours, 1, 72);
  const maxH = Math.max(minH + 6, clampInt(input.lookahead_max_hours, DEFAULT_SUGGESTION_RULES.lookahead_max_hours, 12, 96));
  return {
    enabled: typeof input.enabled === "boolean" ? input.enabled : DEFAULT_SUGGESTION_RULES.enabled,
    min_comfort_grade: clampInt(input.min_comfort_grade, DEFAULT_SUGGESTION_RULES.min_comfort_grade, 0, 2),
    lookahead_min_hours: minH,
    lookahead_max_hours: maxH,
    cooldown_days: clampInt(input.cooldown_days, DEFAULT_SUGGESTION_RULES.cooldown_days, 1, 14),
    weekend_outlook_enabled: typeof input.weekend_outlook_enabled === "boolean" ? input.weekend_outlook_enabled : DEFAULT_SUGGESTION_RULES.weekend_outlook_enabled,
    quiet_start_hour_nz: clampInt(input.quiet_start_hour_nz, DEFAULT_SUGGESTION_RULES.quiet_start_hour_nz, 0, 23),
    quiet_end_hour_nz: clampInt(input.quiet_end_hour_nz, DEFAULT_SUGGESTION_RULES.quiet_end_hour_nz, 0, 23),
  };
}

export async function saveSuggestionRules(db: D1Database, input: Partial<SuggestionRulesConfig>): Promise<SuggestionRulesConfig> {
  const rules = normalizeSuggestionRules(input);
  await db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(RULES_SETTING_KEY, JSON.stringify(rules), new Date().toISOString()).run();
  return rules;
}

export async function loadLastRunStats(db: D1Database): Promise<Record<string, unknown> | null> {
  try {
    const row = await db.prepare("SELECT value FROM app_settings WHERE key = ?").bind(LAST_RUN_SETTING_KEY).first<{ value: string }>();
    return row ? JSON.parse(row.value) as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function saveLastRunStats(db: D1Database, stats: Record<string, unknown>): Promise<void> {
  await db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(LAST_RUN_SETTING_KEY, JSON.stringify(stats), new Date().toISOString()).run();
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const arc = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6_371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, arc))));
}

export function nearestTideStation(lat: number, lon: number): StationEntry | null {
  let best: StationEntry | null = null;
  let bestDist = Infinity;
  for (const st of WORKER_STATIONS) {
    const d = distanceKm(lat, lon, st.lat, st.lon);
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  return best;
}

export function stationIdFor(station: StationEntry): string {
  return station.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function normalizeIdentity(value: string): string {
  return value.normalize("NFD").replace(/\p{M}+/gu, "").replace(/[‘’]/g, "'").replace(/\s*'\s*/g, "'").toLowerCase().trim().replace(/\s+/g, " ");
}

export function spotKeyFor(spot: { id: string; boat: boolean; lat: number; lon: number }): string {
  return spot.id;
}

export function resolveCandidateSpots(pref: SuggestionPrefRow): Array<{ spot: SpotEntry; distance: number; station: StationEntry | null }> {
  if (pref.has_saved_plan !== 1 || pref.enabled !== 1) return [];
  const boat = pref.boat === 1;
  if (pref.location_mode === "SPECIFIC_LOCATION" || pref.location_mode === "specific") {
    if (pref.spot_name) {
      const target = normalizeIdentity(pref.spot_name);
      const match = WORKER_SPOTS.find((s) => normalizeIdentity(s.name) === target && s.boat === boat)
        || WORKER_SPOTS.find((s) => normalizeIdentity(s.name) === target);
      if (match) {
        const spot = { ...match, boat };
        return [{ spot, distance: 0, station: nearestTideStation(spot.lat, spot.lon) }];
      }
    }
    if (pref.station_id) {
      const st = WORKER_STATIONS.find((s) => stationIdFor(s) === pref.station_id || normalizeIdentity(s.name) === normalizeIdentity(pref.station_id));
      if (st) {
        const spot: SpotEntry = {
          id: `station-${stationIdFor(st)}-${boat ? "boat" : "land"}`,
          name: st.name,
          area: "New Zealand",
          lat: st.lat,
          lon: st.lon,
          boat,
        };
        return [{ spot, distance: 0, station: st }];
      }
    }
    return [];
  }

  if (pref.origin_lat === null || pref.origin_lon === null || !Number.isFinite(pref.origin_lat) || !Number.isFinite(pref.origin_lon)) {
    return [];
  }
  const radius = Math.min(200, Math.max(5, pref.radius_km || 50));
  const nearby = WORKER_SPOTS
    .filter((s) => s.boat === boat)
    .map((spot) => ({ spot, distance: distanceKm(pref.origin_lat!, pref.origin_lon!, spot.lat, spot.lon) }))
    .filter((item) => item.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 12);
  return nearby.map((item) => ({ ...item, station: nearestTideStation(item.spot.lat, item.spot.lon) }));
}

async function fetchOpenMeteoJson(url: string, fetchFn: typeof fetch): Promise<unknown> {
  try {
    const primary = await fetchFn(url);
    if (primary.ok) return await primary.json();
  } catch {
    // Fall back to historical-forecast-api host when primary hangs or fails in NZ.
  }
  const fallbackUrl = url.replace("https://api.open-meteo.com/", "https://historical-forecast-api.open-meteo.com/");
  if (fallbackUrl === url) return null;
  try {
    const fallback = await fetchFn(fallbackUrl);
    return fallback.ok ? await fallback.json() : null;
  } catch {
    return null;
  }
}

function normalizeMultiResponse(raw: unknown, count: number): Array<Record<string, unknown>> {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as Array<Record<string, unknown>>;
  if (typeof raw === "object" && count === 1) return [raw as Record<string, unknown>];
  return [];
}

function buildCachedForecast(weatherObj: Record<string, unknown>, marineObj?: Record<string, unknown> | null): CachedForecast | null {
  const hourly = weatherObj.hourly as Record<string, unknown> | undefined;
  const daily = weatherObj.daily as Record<string, unknown> | undefined;
  if (!hourly || !Array.isArray(hourly.time)) return null;
  const times = hourly.time as number[];
  const wind = (hourly.wind_speed_10m as Array<number | null> | undefined) ?? [];
  const gust = (hourly.wind_gusts_10m as Array<number | null> | undefined) ?? [];
  const rain = (hourly.precipitation as Array<number | null> | undefined) ?? [];
  const prob = (hourly.precipitation_probability as Array<number | null> | undefined) ?? [];
  const code = (hourly.weather_code as Array<number | null> | undefined) ?? [];
  const dir = (hourly.wind_direction_10m as Array<number | null> | undefined) ?? [];
  const temp = (hourly.apparent_temperature as Array<number | null> | undefined) ?? [];

  const hours = times.map((t, i) => ({
    t,
    w: typeof wind[i] === "number" ? wind[i] : null,
    g: typeof gust[i] === "number" ? gust[i] : null,
    r: typeof rain[i] === "number" ? rain[i] : null,
    p: typeof prob[i] === "number" ? prob[i] : null,
    c: typeof code[i] === "number" ? code[i] : null,
    d: typeof dir[i] === "number" ? dir[i] : null,
    f: typeof temp[i] === "number" ? temp[i] : null,
  }));

  const solar: Record<string, [number, number]> = {};
  if (daily && Array.isArray(daily.sunrise) && Array.isArray(daily.sunset)) {
    const rises = daily.sunrise as Array<number | null>;
    const sets = daily.sunset as Array<number | null>;
    for (let i = 0; i < Math.min(rises.length, sets.length); i++) {
      const rise = rises[i];
      const set = sets[i];
      if (typeof rise === "number" && typeof set === "number" && set > rise) {
        const key = nzDateParts(rise * 1000).dateKey;
        solar[key] = [rise, set];
      }
    }
  }

  const marine: Record<string, [number | null, number | null]> = {};
  const mHourly = marineObj?.hourly as Record<string, unknown> | undefined;
  if (mHourly && Array.isArray(mHourly.time)) {
    const mTimes = mHourly.time as number[];
    const waves = (mHourly.wave_height as Array<number | null> | undefined) ?? [];
    const periods = (mHourly.wave_period as Array<number | null> | undefined) ?? [];
    for (let i = 0; i < mTimes.length; i++) {
      marine[String(mTimes[i])] = [
        typeof waves[i] === "number" ? waves[i] : null,
        typeof periods[i] === "number" ? periods[i] : null,
      ];
    }
  }

  return { hours, marine, solar };
}

export function parseLinzCsv(csvText: string, nowMs: number): TideEvent[] {
  const lines = csvText.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 4) return [];
  const rawEvents: Array<{ at: number; height: number }> = [];
  const minEpoch = Math.floor((nowMs - 2 * 86_400_000) / 1000);
  const maxEpoch = Math.floor((nowMs + 45 * 86_400_000) / 1000);

  for (let i = 3; i < lines.length; i++) {
    const fields = lines[i].split(",").map((f) => f.trim());
    if (fields.length < 6) continue;
    const day = Number(fields[0]);
    const month = Number(fields[2]);
    const year = Number(fields[3]);
    if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) continue;
    for (let idx = 4; idx + 1 < fields.length; idx += 2) {
      const timeText = fields[idx];
      const heightText = fields[idx + 1];
      if (!timeText || !heightText) continue;
      const [hh, mm] = timeText.split(":").map(Number);
      const height = Number(heightText);
      if (!Number.isInteger(hh) || !Number.isInteger(mm) || !Number.isFinite(height)) continue;
      const at = nzWallClockToEpochSec(year, month, day, hh, mm);
      if (at >= minEpoch && at <= maxEpoch) {
        rawEvents.push({ at, height });
      }
    }
  }
  if (rawEvents.length < 2) return [];
  return rawEvents.map((event, index) => ({
    at: event.at,
    height: event.height,
    high: index === 0 ? event.height > rawEvents[1].height : event.height > rawEvents[index - 1].height,
  }));
}

export async function refreshActiveSpotForecasts(
  env: { RULES_DB: D1Database },
  nowMs = Date.now(),
  fetchFn: typeof fetch = fetch
): Promise<{ spots_checked: number; spots_fetched: number; tides_fetched: number; subrequests: number }> {
  const rules = await loadSuggestionRules(env.RULES_DB);
  if (!rules.enabled) return { spots_checked: 0, spots_fetched: 0, tides_fetched: 0, subrequests: 0 };

  const prefs = await env.RULES_DB.prepare(
    `SELECT sp.*, pd.user_id, pd.platform, pd.push_token, pd.token_active, pd.language, pd.allow_suggestions
     FROM suggestion_preferences sp
     JOIN push_devices pd ON pd.device_id = sp.device_id
     WHERE sp.enabled = 1 AND sp.has_saved_plan = 1 AND pd.allow_suggestions = 1
     LIMIT 300`
  ).all<SuggestionPrefRow>();

  const spotMap = new Map<string, SpotEntry>();
  const stationMap = new Map<string, StationEntry>();
  for (const pref of prefs.results) {
    for (const candidate of resolveCandidateSpots(pref)) {
      spotMap.set(spotKeyFor(candidate.spot), candidate.spot);
      if (candidate.station) stationMap.set(stationIdFor(candidate.station), candidate.station);
    }
  }

  const allSpots = [...spotMap.values()];
  if (allSpots.length === 0) return { spots_checked: 0, spots_fetched: 0, tides_fetched: 0, subrequests: 0 };

  const freshCutoff = new Date(nowMs - FORECAST_CACHE_TTL_MS).toISOString();
  const cachedRows = await env.RULES_DB.prepare("SELECT spot_key, fetched_at FROM spot_forecast_cache WHERE fetched_at > ?")
    .bind(freshCutoff).all<{ spot_key: string; fetched_at: string }>();
  const freshKeys = new Set(cachedRows.results.map((r) => r.spot_key));
  const staleSpots = allSpots.filter((s) => !freshKeys.has(spotKeyFor(s)));

  let subrequests = 0;
  let spotsFetched = 0;
  const maxBatchSize = 25;

  for (const boatFlag of [false, true]) {
    const group = staleSpots.filter((s) => s.boat === boatFlag);
    for (let offset = 0; offset < group.length && subrequests < 32; offset += maxBatchSize) {
      const chunk = group.slice(offset, offset + maxBatchSize);
      const lats = chunk.map((s) => s.lat.toFixed(4)).join(",");
      const lons = chunk.map((s) => s.lon.toFixed(4)).join(",");
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
        `&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,precipitation_probability,weather_code,apparent_temperature` +
        `&daily=sunrise,sunset&wind_speed_unit=kmh&precipitation_unit=mm&temperature_unit=celsius` +
        `&cell_selection=${boatFlag ? "sea" : "land"}&forecast_days=4&timeformat=unixtime&timezone=Pacific%2FAuckland`;
      const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${lats}&longitude=${lons}` +
        `&hourly=wave_height,wave_period&cell_selection=sea&length_unit=metric&forecast_days=4&timeformat=unixtime&timezone=Pacific%2FAuckland`;

      subrequests += 2;
      const [weatherRaw, marineRaw] = await Promise.all([
        fetchOpenMeteoJson(weatherUrl, fetchFn),
        fetchFn(marineUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      const weatherList = normalizeMultiResponse(weatherRaw, chunk.length);
      const marineList = normalizeMultiResponse(marineRaw, chunk.length);

      const fetchedAt = new Date(nowMs).toISOString();
      const writes: D1PreparedStatement[] = [];
      for (let i = 0; i < chunk.length; i++) {
        const wObj = weatherList[i];
        if (!wObj) continue;
        const cached = buildCachedForecast(wObj, marineList[i] ?? null);
        if (!cached) continue;
        writes.push(
          env.RULES_DB.prepare(
            `INSERT INTO spot_forecast_cache (spot_key, fetched_at, payload_json) VALUES (?, ?, ?)
             ON CONFLICT(spot_key) DO UPDATE SET fetched_at = excluded.fetched_at, payload_json = excluded.payload_json`
          ).bind(spotKeyFor(chunk[i]), fetchedAt, JSON.stringify(cached))
        );
        spotsFetched++;
      }
      if (writes.length > 0) await env.RULES_DB.batch(writes);
    }
  }

  // Refresh up to 6 uncached tide stations per run so subrequests stay <= 40.
  const tideCutoff = new Date(nowMs - TIDE_CACHE_TTL_MS).toISOString();
  const cachedTides = await env.RULES_DB.prepare("SELECT station_key FROM tide_station_cache WHERE fetched_at > ?")
    .bind(tideCutoff).all<{ station_key: string }>();
  const freshStations = new Set(cachedTides.results.map((r) => r.station_key));
  let tidesFetched = 0;
  for (const [key, station] of stationMap) {
    if (freshStations.has(key) || subrequests >= 40 || tidesFetched >= 6) continue;
    subrequests++;
    try {
      const response = await fetchFn(encodeURI(station.url));
      if (!response.ok) continue;
      const csv = await response.text();
      const events = parseLinzCsv(csv, nowMs);
      if (events.length < 2) continue;
      await env.RULES_DB.prepare(
        `INSERT INTO tide_station_cache (station_key, fetched_at, payload_json) VALUES (?, ?, ?)
         ON CONFLICT(station_key) DO UPDATE SET fetched_at = excluded.fetched_at, payload_json = excluded.payload_json`
      ).bind(key, new Date(nowMs).toISOString(), JSON.stringify(events)).run();
      tidesFetched++;
    } catch {
      // Skip failing LINZ fetch; evaluate still works with weather/marine.
    }
  }

  return { spots_checked: allSpots.length, spots_fetched: spotsFetched, tides_fetched: tidesFetched, subrequests };
}

function band(value: number, limits: number[]): number {
  for (let i = 0; i < limits.length; i++) if (value <= limits[i]) return i;
  return limits.length;
}

function lowerIsBetter(value: number, best: number, worst: number): number {
  return Math.min(1, Math.max(0, (worst - value) / (worst - best)));
}

function temperatureBand(value: number): number {
  if (value >= 12 && value <= 26) return 0;
  if (value >= 6 && value <= 30) return 1;
  if (value >= 2 && value <= 33) return 2;
  return 3;
}

function windBand(wind: number, gust: number): number {
  return Math.max(band(wind, [12, 20, 30]), band(gust, [20, 30, 45]));
}

function compass(degrees: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(degrees / 45) % 8;
  return dirs[(idx + 8) % 8];
}

function overlapSeconds(start: number, end: number, intervals: Array<[number, number]>): number {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let prev = start;
  let total = 0;
  for (const [a, b] of sorted) {
    const left = Math.max(start, a, prev);
    const right = Math.min(end, b);
    if (right > left) {
      total += right - left;
      prev = right;
    }
  }
  return total;
}

function computeFit(start: number, end: number, bands: Array<[number, number]>): number {
  const touching = bands.filter(([a, b]) => b > start && a < end);
  if (touching.length === 0) return 0;
  const maxBandLen = touching.reduce((acc, [a, b]) => Math.max(acc, b - a), 0);
  const target = Math.min(end - start, maxBandLen);
  if (target <= 0) return 0;
  return Math.min(1, overlapSeconds(start, end, bands) / target);
}

function tideFit(start: number, end: number, tides: TideEvent[], phase: string): number {
  if (tides.length < 2 || !tides.some((t) => t.at <= start) || !tides.some((t) => t.at >= end)) return 0;
  const sorted = [...tides].sort((a, b) => a.at - b.at);
  const bands: Array<[number, number]> = [];
  if (phase === "AROUND_LOW") {
    for (const t of sorted) if (!t.high) bands.push([t.at - 5400, t.at + 5400]);
  } else if (phase === "INCOMING") {
    for (let i = 0; i + 1 < sorted.length; i++) if (!sorted[i].high && sorted[i + 1].high) bands.push([sorted[i].at, sorted[i + 1].at]);
  } else if (phase === "OUTGOING") {
    for (let i = 0; i + 1 < sorted.length; i++) if (sorted[i].high && !sorted[i + 1].high) bands.push([sorted[i].at, sorted[i + 1].at]);
  } else {
    for (const t of sorted) if (t.high) bands.push([t.at - 7200, t.at + 3600]);
  }
  return computeFit(start, end, bands);
}

function sunFit(start: number, end: number, solar: Record<string, [number, number]>): number {
  const bands: Array<[number, number]> = [];
  for (const [rise, set] of Object.values(solar)) {
    bands.push([rise - 3600, rise + 3600], [set - 3600, set + 3600]);
  }
  return computeFit(start, end, bands);
}

function daylightFraction(start: number, end: number, solar: Record<string, [number, number]>): number | null {
  const startDay = nzDateParts(start * 1000).dateKey;
  const endDay = nzDateParts((end - 1) * 1000).dateKey;
  const intervals: Array<[number, number]> = [];
  if (solar[startDay]) intervals.push(solar[startDay]);
  if (endDay !== startDay && solar[endDay]) intervals.push(solar[endDay]);
  if (!solar[startDay] || (endDay !== startDay && !solar[endDay])) return null;
  return overlapSeconds(start, end, intervals) / (end - start);
}

function parseClockMinutes(value: string): number | null {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : null;
}

function withinPreferredHours(startSec: number, endSec: number, pref: SuggestionPrefRow): boolean {
  const mode = (pref.hours_mode || "ANY").toUpperCase();
  if (mode === "ANY" || mode === "ALL_DAY") return true;
  let rangeStart = 0;
  let rangeEnd = 24 * 60;
  if (mode === "MORNING") { rangeStart = 5 * 60; rangeEnd = 12 * 60; }
  else if (mode === "AFTERNOON") { rangeStart = 12 * 60; rangeEnd = 18 * 60; }
  else if (mode === "EVENING") { rangeStart = 17 * 60; rangeEnd = 22 * 60; }
  else if (mode === "CUSTOM") {
    const a = parseClockMinutes(pref.hours_start);
    const b = parseClockMinutes(pref.hours_end);
    if (a === null || b === null || a === b) return true;
    rangeStart = a;
    rangeEnd = b;
  } else {
    return true;
  }
  const s = nzDateParts(startSec * 1000);
  const e = nzDateParts(endSec * 1000);
  const sMin = s.hour * 60 + s.minute;
  const eMin = (e.dateKey !== s.dateKey ? e.hour + 24 : e.hour) * 60 + e.minute;
  if (rangeEnd > rangeStart) return sMin >= rangeStart && eMin <= rangeEnd;
  return (sMin >= rangeStart && eMin <= rangeEnd + 24 * 60) || (sMin < rangeEnd && eMin <= rangeEnd);
}

export type ScoredWindow = {
  spot: SpotEntry;
  station: StationEntry | null;
  distanceKm: number;
  start: number;
  end: number;
  grade: number;
  comfortScore: number;
  daylight: number;
  fit: number;
  maxWind: number;
  maxGust: number;
  totalRain: number;
  maxWave: number | null;
  minTemp: number | null;
  maxTemp: number | null;
  windDir: string;
  tideSummary: string;
  reason: string;
};

export function evaluateSpotWindows(
  spot: SpotEntry,
  distance: number,
  station: StationEntry | null,
  forecast: CachedForecast,
  tides: TideEvent[],
  pref: SuggestionPrefRow,
  minStartSec: number,
  maxStartSec: number,
  weekendOnly: boolean
): ScoredWindow[] {
  const sessionHours = Math.min(4, Math.max(1, pref.session_hours || 2));
  const hours = forecast.hours;
  const results: ScoredWindow[] = [];

  for (let i = 0; i + sessionHours < hours.length; i++) {
    const samples = hours.slice(i, i + sessionHours + 1);
    const start = samples[0].t;
    const end = samples[samples.length - 1].t;
    if (start < minStartSec || start > maxStartSec) continue;
    if (end - start !== sessionHours * 3600) continue;
    if (samples.some((s, idx) => idx > 0 && s.t - samples[idx - 1].t !== 3600)) continue;

    const startNz = nzDateParts(start * 1000);
    if (weekendOnly && startNz.weekday !== "Sat" && startNz.weekday !== "Sun") continue;
    if (!withinPreferredHours(start, end, pref)) continue;

    const winds = samples.map((s) => s.w);
    const codes = samples.map((s) => s.c);
    const intervals = samples.slice(1);
    const gusts = intervals.map((s) => s.g);
    const rains = intervals.map((s) => s.r);
    const probs = intervals.map((s) => s.p ?? 0);

    if (winds.some((v) => v === null || v < 0) || gusts.some((v) => v === null || v < 0) || rains.some((v) => v === null || v < 0)) continue;
    if (codes.some((c) => c === null || c < 0 || c > 99 || (c >= 95 && c <= 99))) continue;

    const maxWind = Math.max(...(winds as number[]));
    const maxGust = Math.max(...(gusts as number[]));
    const totalRain = (rains as number[]).reduce((a, b) => a + b, 0);
    const peakRain = Math.max(...(rains as number[]));
    const meanRain = totalRain / intervals.length;
    const maxProb = Math.max(...probs);

    const marineSamples = samples.map((s) => forecast.marine[String(s.t)] ?? [null, null]);
    const waves = marineSamples.map((m) => m[0]).filter((v): v is number => typeof v === "number" && v >= 0);
    const periods = marineSamples.map((m) => m[1]).filter((v): v is number => typeof v === "number" && v > 0);
    const maxWave = waves.length > 0 ? Math.max(...waves) : null;

    if (spot.boat) {
      if (maxWind >= 40 || maxGust >= 55 || (maxWave !== null && maxWave >= 2)) continue;
    } else {
      if (maxWind >= 55 || maxGust >= 70 || (maxWave !== null && maxWave >= 3)) continue;
    }

    const daylight = daylightFraction(start, end, forecast.solar);
    if (daylight === null) continue;
    if (pref.daylight_only === 1 && pref.priority !== "SUN" && daylight < 0.9999) continue;

    const temps = samples.map((s) => s.f).filter((v): v is number => typeof v === "number" && v >= -100 && v <= 80);
    const thermalBand = temps.length > 0 ? Math.max(...temps.map(temperatureBand)) : 0;

    let grade = 0;
    let comfortScore = 100;
    if (spot.boat) {
      const completeWaves = waves.length === samples.length && periods.length === samples.length;
      const waveComfort = completeWaves
        ? Math.min(
            ...marineSamples.map(([h, p]) => {
              if (h === null || p === null) return 0;
              const hc = lowerIsBetter(h, 0.3, 2.0);
              const sp = 0.25 * lowerIsBetter(p, 3.0, 8.0) * Math.min(1, Math.max(0, h / 0.75));
              return Math.min(1, Math.max(0, hc - sp));
            })
          )
        : 0;
      const windComfort = 0.65 * lowerIsBetter(maxWind, 10, 40) + 0.35 * lowerIsBetter(maxGust, 18, 55);
      const rainComfort = 0.5 * (1 - maxProb / 100) + 0.5 * lowerIsBetter(meanRain, 0, 2.5);
      comfortScore = Math.round(60 * waveComfort + 30 * windComfort + 10 * rainComfort);
      const boatBand = comfortScore >= 85 ? 0 : comfortScore >= 70 ? 1 : comfortScore >= 50 ? 2 : 3;
      grade = Math.max(thermalBand, boatBand);
    } else {
      const wb = windBand(maxWind, maxGust);
      const rb = band(peakRain, [0.2, 0.8, 1.5]);
      let sb = 0;
      const limits = pref.shore_setting === "ROCKS" ? [1.0, 1.5, 2.0] : pref.shore_setting === "BEACH" ? [1.0, 1.5, 2.5] : null;
      if (limits) {
        if (waves.length < samples.length) continue;
        sb = Math.max(
          ...marineSamples.map(([h, p]) => {
            if (h === null) return 0;
            return Math.min(3, band(h, limits) + (h >= 1.0 && (p ?? 0) >= 12 ? 1 : 0));
          })
        );
      }
      grade = Math.max(wb, rb, thermalBand, sb);
      comfortScore = 100 - grade * 25;
    }

    const fit = pref.priority === "SUN" ? sunFit(start, end, forecast.solar) : tideFit(start, end, tides, pref.tide_phase || "AROUND_HIGH");
    if (pref.priority !== "WEATHER" && fit < 0.8) continue;

    const dirs = [...new Set(samples.map((s) => s.d).filter((d): d is number => typeof d === "number").map(compass))].join("/");
    const turn = tides.find((t) => t.at >= start && t.at <= end);
    const nextEvent = turn ?? tides.find((t) => t.high && t.at > start);
    let tideSummary = "Check local tide";
    if (station && nextEvent) {
      const evNz = nzDateParts(nextEvent.at * 1000);
      const h12 = evNz.hour % 12 === 0 ? 12 : evNz.hour % 12;
      const ampm = evNz.hour >= 12 ? "PM" : "AM";
      tideSummary = `${turn ? "" : "Next "}${nextEvent.high ? "High" : "Low"} ${h12}:${String(evNz.minute).padStart(2, "0")} ${ampm} (${nextEvent.height.toFixed(1)} m) · ${station.name}`;
    }

    const reason = pref.priority === "TIDE"
      ? "Matches your tide choice"
      : pref.priority === "SUN"
        ? "Near sunrise or sunset"
        : "Comfortable forecast window";

    results.push({
      spot,
      station,
      distanceKm: distance,
      start,
      end,
      grade,
      comfortScore,
      daylight,
      fit,
      maxWind,
      maxGust,
      totalRain,
      maxWave,
      minTemp: temps.length ? Math.min(...temps) : null,
      maxTemp: temps.length ? Math.max(...temps) : null,
      windDir: dirs,
      tideSummary,
      reason,
    });
  }

  return results.sort((a, b) => {
    if (a.grade !== b.grade) return a.grade - b.grade;
    if (b.fit !== a.fit) return b.fit - a.fit;
    if (b.comfortScore !== a.comfortScore) return b.comfortScore - a.comfortScore;
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    return a.start - b.start;
  });
}

function moodForGrade(grade: number): [string, string] {
  if (grade === 0) return ["🟢", "Comfortable"];
  if (grade === 1) return ["🟡", "Okay"];
  if (grade === 2) return ["🟠", "Demanding"];
  return ["🔴", "Tough"];
}

export function encodeSharedWindowV1(win: ScoredWindow, nowEpochSec: number): string {
  const payload = {
    v: 1,
    n: win.spot.name.slice(0, 80),
    a: win.spot.area.slice(0, 80),
    b: win.spot.boat ? 1 : 0,
    s: win.start,
    e: win.end,
    la: Math.round(win.spot.lat * 1e4) / 1e4,
    lo: Math.round(win.spot.lon * 1e4) / 1e4,
    o: moodForGrade(win.grade),
    f: win.start - nowEpochSec > 2 * 86_400 ? ["🗓️", "Planning forecast"] : ["⏱️", "Short-range forecast"],
    c: [
      ["Wind", `${Math.round(win.maxWind)} km/h · gust ${Math.round(win.maxGust)}${win.windDir ? ` · ${win.windDir}` : ""}`, "💨", win.maxWind <= 15 ? "Light" : "Moderate"],
      ["Rain", `${win.totalRain.toFixed(1)} mm`, win.totalRain > 0.2 ? "🌦️" : "🌤️", win.totalRain > 0.2 ? "Showers" : "Mostly dry"],
      ["Offshore waves", win.maxWave !== null ? `${win.maxWave.toFixed(1)} m` : "—", "🌊", win.maxWave !== null && win.maxWave <= 1.0 ? "Lower waves" : "Check swell"],
      ["Tide", win.tideSummary, "🕒", "Tide timing"],
    ],
    r: win.reason,
    t: nowEpochSec,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomShortId(): string {
  const limit = 256 - (256 % SHORT_ID_ALPHABET.length);
  let id = "";
  while (id.length < 8) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < limit && id.length < 8) id += SHORT_ID_ALPHABET[byte % SHORT_ID_ALPHABET.length];
    }
  }
  return id;
}

function formatWindowTimeNz(startSec: number, endSec: number): string {
  const s = nzDateParts(startSec * 1000);
  const e = nzDateParts(endSec * 1000);
  const fmtHour = (h: number) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h >= 12 ? "PM" : "AM"}`;
  return `${s.weekday} ${fmtHour(s.hour)}–${fmtHour(e.hour)}`;
}

export function localizedSuggestionText(
  lang: string,
  win: ScoredWindow,
  isWeekendOutlook: boolean
): { title: string; body: string } {
  const when = formatWindowTimeNz(win.start, win.end);
  const mode = win.spot.boat ? "boat" : "land";
  const wind = Math.round(win.maxWind);
  if (lang === "zh-Hans") {
    return {
      title: isWeekendOutlook ? `周末钓鱼窗口：${win.spot.name}` : `好天气钓鱼窗口：${win.spot.name}`,
      body: `${when} · ${win.spot.boat ? "船钓" : "岸钓"} · 最大风速 ${wind} km/h · 点击查看详情`,
    };
  }
  if (lang === "zh-Hant") {
    return {
      title: isWeekendOutlook ? `週末釣魚窗口：${win.spot.name}` : `好天氣釣魚窗口：${win.spot.name}`,
      body: `${when} · ${win.spot.boat ? "船釣" : "岸釣"} · 最大風速 ${wind} km/h · 點擊查看詳情`,
    };
  }
  if (lang === "ko") {
    return {
      title: isWeekendOutlook ? `주말 낚시 추천: ${win.spot.name}` : `좋은 낚시 시간: ${win.spot.name}`,
      body: `${when} · ${win.spot.boat ? "선상" : "갯바위/방파제"} · 바람 ${wind} km/h · 탭하여 확인`,
    };
  }
  if (lang === "hi") {
    return {
      title: isWeekendOutlook ? `वीकेंड फिशिंग समय: ${win.spot.name}` : `अच्छा फिशिंग समय: ${win.spot.name}`,
      body: `${when} · ${win.spot.boat ? "नाव" : "किनारा"} · हवा ${wind} km/h · विवरण देखें`,
    };
  }
  return {
    title: isWeekendOutlook ? `Weekend fishing window: ${win.spot.name}` : `Good ${mode} window: ${win.spot.name}`,
    body: `${when} · Light ${wind} km/h wind · Tap to inspect & save trip`,
  };
}

function hasActiveTripOnDay(syncPayload: string | null, dayKey: string): boolean {
  if (!syncPayload) return false;
  try {
    const parsed = JSON.parse(syncPayload) as { active?: string };
    if (typeof parsed.active !== "string" || !parsed.active) return false;
    const win: SharedWindow | null = decodeSharedWindow(parsed.active);
    if (!win) return false;
    return nzDateParts(win.start * 1000).dateKey === dayKey;
  } catch {
    return false;
  }
}

export async function evaluateSuggestionChunk(
  env: { RULES_DB: D1Database; AUTH_BASE_URL?: string },
  nowMs = Date.now(),
  limit = 15
): Promise<{ evaluated: number; queued: number; skipped_no_plan: number }> {
  const rules = await loadSuggestionRules(env.RULES_DB);
  if (!rules.enabled) return { evaluated: 0, queued: 0, skipped_no_plan: 0 };

  const nzNow = nzDateParts(nowMs);
  const todayNz = nzNow.dateKey;
  const isThursdayEvening = nzNow.weekday === "Thu" && nzNow.hour >= 16 && rules.weekend_outlook_enabled;

  const rows = await env.RULES_DB.prepare(
    `SELECT sp.*, pd.user_id, pd.platform, pd.push_token, pd.token_active, pd.language, pd.allow_suggestions
     FROM suggestion_preferences sp
     JOIN push_devices pd ON pd.device_id = sp.device_id
     WHERE sp.enabled = 1 AND sp.has_saved_plan = 1 AND pd.allow_suggestions = 1
       AND sp.last_evaluated_day != ?
     ORDER BY sp.updated_at ASC
     LIMIT ?`
  ).bind(todayNz, limit).all<SuggestionPrefRow>();

  if (rows.results.length === 0) return { evaluated: 0, queued: 0, skipped_no_plan: 0 };

  // Preload all fresh forecasts and tide tables referenced by this small chunk.
  const forecastMap = new Map<string, CachedForecast>();
  const tideMap = new Map<string, TideEvent[]>();
  const spotKeys = new Set<string>();
  const stationKeys = new Set<string>();
  const candidatesByDevice = new Map<string, ReturnType<typeof resolveCandidateSpots>>();

  for (const pref of rows.results) {
    const candidates = resolveCandidateSpots(pref);
    candidatesByDevice.set(pref.device_id, candidates);
    for (const c of candidates) {
      spotKeys.add(spotKeyFor(c.spot));
      if (c.station) stationKeys.add(stationIdFor(c.station));
    }
  }

  for (const key of spotKeys) {
    const row = await env.RULES_DB.prepare("SELECT payload_json FROM spot_forecast_cache WHERE spot_key = ?").bind(key).first<{ payload_json: string }>();
    if (row) {
      try { forecastMap.set(key, JSON.parse(row.payload_json) as CachedForecast); } catch { /* ignore */ }
    }
  }
  for (const key of stationKeys) {
    const row = await env.RULES_DB.prepare("SELECT payload_json FROM tide_station_cache WHERE station_key = ?").bind(key).first<{ payload_json: string }>();
    if (row) {
      try { tideMap.set(key, JSON.parse(row.payload_json) as TideEvent[]); } catch { /* ignore */ }
    }
  }

  const origin = (env.AUTH_BASE_URL || "https://fishing.fishnz.space").replace(/\/+$/, "");
  const nowSec = Math.floor(nowMs / 1000);
  const nowIso = new Date(nowMs).toISOString();
  let evaluated = 0;
  let queued = 0;
  let skippedNoPlan = 0;

  for (const pref of rows.results) {
    const candidates = candidatesByDevice.get(pref.device_id) ?? [];
    if (candidates.length === 0) {
      evaluated++;
      skippedNoPlan++;
      await env.RULES_DB.prepare("UPDATE suggestion_preferences SET last_evaluated_day = ? WHERE device_id = ?")
        .bind(todayNz, pref.device_id).run();
      continue;
    }

    const hasCachedForecast = candidates.some((c) => forecastMap.has(spotKeyFor(c.spot)));
    if (!hasCachedForecast) continue;

    evaluated++;
    await env.RULES_DB.prepare("UPDATE suggestion_preferences SET last_evaluated_day = ? WHERE device_id = ?")
      .bind(todayNz, pref.device_id).run();

    // Cooldown check.
    if (pref.last_notified_at) {
      const lastMs = Date.parse(pref.last_notified_at);
      if (Number.isFinite(lastMs) && nowMs - lastMs < rules.cooldown_days * 86_400_000) continue;
    }

    const weekendOnly = pref.days_mode === "weekends" || isThursdayEvening;
    const minStartSec = nowSec + rules.lookahead_min_hours * 3600;
    const maxStartSec = nowSec + (isThursdayEvening ? Math.max(rules.lookahead_max_hours, 84) : rules.lookahead_max_hours) * 3600;
    const maxGrade = Math.min(rules.min_comfort_grade, Math.max(0, pref.comfort_band));

    const scored: ScoredWindow[] = [];
    for (const c of candidates) {
      const forecast = forecastMap.get(spotKeyFor(c.spot));
      if (!forecast) continue;
      const tides = c.station ? (tideMap.get(stationIdFor(c.station)) ?? []) : [];
      const wins = evaluateSpotWindows(c.spot, c.distance, c.station, forecast, tides, pref, minStartSec, maxStartSec, weekendOnly);
      for (const w of wins) if (w.grade <= maxGrade) scored.push(w);
    }
    if (scored.length === 0) continue;

    scored.sort((a, b) => a.grade - b.grade || b.fit - a.fit || b.comfortScore - a.comfortScore || a.distanceKm - b.distanceKm || a.start - b.start);
    const best = scored[0];
    const dedupKey = `${best.spot.id}:${best.start}`;
    if (pref.last_notified_key === dedupKey) continue;

    // Skip if signed-in user already has an active synced trip on that NZ day.
    if (pref.user_id) {
      const tripRow = await env.RULES_DB.prepare(
        "SELECT payload FROM user_sync_items WHERE user_id = ? AND kind = 'trips' AND deleted = 0 LIMIT 1"
      ).bind(pref.user_id).first<{ payload: string }>();
      if (hasActiveTripOnDay(tripRow?.payload ?? null, nzDateParts(best.start * 1000).dateKey)) continue;
    }

    const token = encodeSharedWindowV1(best, nowSec);
    if (!decodeSharedWindow(token)) continue;

    const shortId = randomShortId();
    const expiresAt = new Date(nowMs + SHARE_LIFETIME_DAYS * 86_400_000).toISOString();
    await env.RULES_DB.prepare("INSERT INTO shared_windows (id, token, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(shortId, token, nowIso, expiresAt).run();

    const { title, body } = localizedSuggestionText(pref.language || "en", best, isThursdayEvening);
    const deliveryId = crypto.randomUUID();
    const pushStatus = pref.token_active === 1 && pref.push_token ? "pending" : "skipped";
    const actionTarget = `${origin}/w/${shortId}`;

    await env.RULES_DB.batch([
      env.RULES_DB.prepare(
        `INSERT INTO notification_deliveries
         (id, campaign_id, device_id, category, title, body, action_type, action_target, push_status, inbox_visible, created_at)
         VALUES (?, NULL, ?, 'suggestion', ?, ?, 'window', ?, ?, 1, ?)`
      ).bind(deliveryId, pref.device_id, title, body, actionTarget, pushStatus, nowIso),
      env.RULES_DB.prepare(
        "UPDATE suggestion_preferences SET last_notified_at = ?, last_notified_key = ? WHERE device_id = ?"
      ).bind(nowIso, dedupKey, pref.device_id),
    ]);
    queued++;
  }

  await saveLastRunStats(env.RULES_DB, {
    at: nowIso,
    day_nz: todayNz,
    evaluated,
    queued,
    skipped_no_plan: skippedNoPlan,
  });

  return { evaluated, queued, skipped_no_plan: skippedNoPlan };
}
