import type { Env } from "./index";
import { json, readJson } from "./http";
import { constantTimeEqual, sha256 } from "./security";
import type { ShareConfig } from "./share-page";
import {
  normalizeSkillLang,
  renderInvalidSkillPage,
  renderSkillSharePage,
  type SkillCategoryView,
  type SkillStepView,
  type SkillTranslationEntry,
  type SkillVectorAnimation,
  type SkillView,
} from "./skills-page";
import skillsSeed from "./skills-seed.json";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MEDIA_KEY_PATTERN = /^skills\/[a-z0-9_-]+\.(mp4|webm|gif|webp|png|jpg|jpeg)$/;
const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const MAX_SKILL_JSON_BYTES = 256 * 1024;
const MAX_CAT_JSON_BYTES = 32 * 1024;
const LANGS = ["zh-Hans", "zh-Hant", "ko", "hi"] as const;
const VALID_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);
const VALID_MEDIA_TYPES = new Set(["vector", "video", "gif", "image"]);

const MIME_TO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};
const EXT_TO_MIME: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  gif: "image/gif",
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  sort_order: number;
  translations_json: string;
};

type SkillRow = {
  id: string;
  slug: string;
  category_id: string;
  status: string;
  sort_order: number;
  title: string;
  summary: string;
  difficulty: string;
  best_for_json: string;
  tips_json: string;
  media_type: string;
  media_key: string | null;
  media_url: string | null;
  animation_json: string | null;
  steps_json: string;
  translations_json: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

function shareConfig(env: Env, request: Request): ShareConfig {
  const storeUrl = (value: string | undefined) => {
    const url = value?.trim() ?? "";
    return /^https:\/\/[^\s"'<>]+$/.test(url) ? url : "#";
  };
  return {
    origin: env.AUTH_BASE_URL?.replace(/\/+$/, "") || new URL(request.url).origin,
    iosUrl: storeUrl(env.IOS_DOWNLOAD_URL),
    androidUrl: storeUrl(env.ANDROID_DOWNLOAD_URL),
  };
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function resolveMediaUrl(origin: string, mediaKey: string | null | undefined, mediaUrl: string | null | undefined): string | null {
  if (mediaKey && MEDIA_KEY_PATTERN.test(mediaKey)) return `${origin}/v1/skills/media/${mediaKey}`;
  if (mediaUrl && /^https:\/\/[^\s"'<>]+$/i.test(mediaUrl)) return mediaUrl;
  return null;
}

function rowToCategory(row: CategoryRow): SkillCategoryView {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    icon: row.icon || "knot",
    sort_order: Number(row.sort_order) || 0,
    translations: parseJson<Record<string, { name?: string }>>(row.translations_json, {}),
  };
}

function rowToSkill(row: SkillRow, origin: string): SkillView & { created_at: string; updated_at: string; published_at: string | null } {
  const steps = parseJson<SkillStepView[]>(row.steps_json, []).map((step) => ({
    title: typeof step.title === "string" ? step.title : "",
    description: typeof step.description === "string" ? step.description : "",
    media_key: typeof step.media_key === "string" ? step.media_key : null,
    media_url: resolveMediaUrl(origin, step.media_key, step.media_url),
    media_type: typeof step.media_type === "string" ? step.media_type : null,
  }));
  return {
    id: row.id,
    slug: row.slug,
    category_id: row.category_id,
    status: row.status === "published" ? "published" : "draft",
    sort_order: Number(row.sort_order) || 0,
    title: row.title,
    summary: row.summary,
    difficulty: VALID_DIFFICULTIES.has(row.difficulty) ? row.difficulty : "beginner",
    best_for: parseJson<string[]>(row.best_for_json, []),
    tips: parseJson<string[]>(row.tips_json, []),
    media_type: (VALID_MEDIA_TYPES.has(row.media_type) ? row.media_type : "vector") as SkillView["media_type"],
    media_key: row.media_key ?? null,
    media_url: resolveMediaUrl(origin, row.media_key, row.media_url),
    animation: parseJson<SkillVectorAnimation | null>(row.animation_json, null),
    steps,
    translations: parseJson<Record<string, SkillTranslationEntry>>(row.translations_json, {}),
    created_at: row.created_at,
    updated_at: row.updated_at,
    published_at: row.published_at,
  };
}

/** Seed the starter 3 categories and 16 NZ fishing guides once when D1 is empty. */
export async function ensureSkillsSeeded(env: Env): Promise<void> {
  const count = await env.RULES_DB.prepare("SELECT COUNT(*) AS c FROM skill_categories").first<{ c: number }>();
  if ((count?.c ?? 0) > 0) return;

  const now = skillsSeed.updated_at || new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  for (const cat of skillsSeed.categories) {
    statements.push(
      env.RULES_DB.prepare(
        `INSERT OR IGNORE INTO skill_categories (id, slug, name, icon, sort_order, translations_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        cat.id,
        cat.slug,
        cat.name,
        cat.icon || "knot",
        cat.sort_order ?? 0,
        JSON.stringify(cat.translations ?? {}),
        now,
        now,
      ),
    );
  }
  for (const skill of skillsSeed.skills) {
    statements.push(
      env.RULES_DB.prepare(
        `INSERT OR IGNORE INTO skills (
           id, slug, category_id, status, sort_order, title, summary, difficulty,
           best_for_json, tips_json, media_type, media_key, media_url, animation_json,
           steps_json, translations_json, created_at, updated_at, published_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        skill.id,
        skill.slug,
        skill.category_id,
        skill.status || "published",
        skill.sort_order ?? 0,
        skill.title,
        skill.summary,
        skill.difficulty || "beginner",
        JSON.stringify(skill.best_for ?? []),
        JSON.stringify(skill.tips ?? []),
        skill.media_type || "vector",
        skill.media_url ?? null,
        skill.animation ? JSON.stringify(skill.animation) : null,
        JSON.stringify(skill.steps ?? []),
        JSON.stringify(skill.translations ?? {}),
        now,
        now,
        skill.status === "published" ? now : null,
      ),
    );
  }
  statements.push(
    env.RULES_DB.prepare("INSERT OR IGNORE INTO skills_meta (id, version, updated_at) VALUES (1, 1, ?)").bind(now),
  );
  await env.RULES_DB.batch(statements);
}

async function getMeta(db: D1Database): Promise<{ version: number; updated_at: string }> {
  const row = await db.prepare("SELECT version, updated_at FROM skills_meta WHERE id = 1").first<{ version: number; updated_at: string }>();
  if (row) return { version: Number(row.version) || 1, updated_at: row.updated_at };
  const now = new Date().toISOString();
  await db.prepare("INSERT OR IGNORE INTO skills_meta (id, version, updated_at) VALUES (1, 1, ?)").bind(now).run();
  return { version: 1, updated_at: now };
}

async function bumpMeta(db: D1Database): Promise<{ version: number; updated_at: string }> {
  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO skills_meta (id, version, updated_at) VALUES (1, 2, ?)
     ON CONFLICT(id) DO UPDATE SET version = version + 1, updated_at = excluded.updated_at`,
  ).bind(now).run();
  return getMeta(db);
}

async function loadCatalog(env: Env, origin: string, includeDrafts: boolean) {
  await ensureSkillsSeeded(env);
  const meta = await getMeta(env.RULES_DB);
  const catRows = await env.RULES_DB.prepare(
    "SELECT id, slug, name, icon, sort_order, translations_json FROM skill_categories ORDER BY sort_order ASC, name ASC",
  ).all<CategoryRow>();
  const skillQuery = includeDrafts
    ? "SELECT * FROM skills ORDER BY sort_order ASC, title ASC"
    : "SELECT * FROM skills WHERE status = 'published' ORDER BY sort_order ASC, title ASC";
  const skillRows = await env.RULES_DB.prepare(skillQuery).all<SkillRow>();
  return {
    version: String(meta.version),
    updated_at: meta.updated_at,
    categories: catRows.results.map(rowToCategory),
    skills: skillRows.results.map((r) => rowToSkill(r, origin)),
  };
}

function sniffMediaMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return "image/gif";
  }
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return "video/mp4";
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  return null;
}

function parseByteRange(header: string, size: number): { offset: number; length: number; start: number; end: number } | "unsatisfiable" | null {
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;
  let start: number;
  let end: number;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return "unsatisfiable";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Math.min(size - 1, Number(rawEnd)) : size - 1;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= size || end < start) {
    return "unsatisfiable";
  }
  return { offset: start, length: end - start + 1, start, end };
}

async function handleMediaGet(request: Request, env: Env, key: string): Promise<Response> {
  if (!MEDIA_KEY_PATTERN.test(key)) return json({ error: "Not found." }, 404);
  if (!env.SKILLS_MEDIA) return json({ error: "Skills media storage (SKILLS_MEDIA R2 bucket) is not configured." }, 503);

  const ext = key.split(".").pop()?.toLowerCase() || "";
  const fallbackMime = EXT_TO_MIME[ext] || "application/octet-stream";

  if (request.method === "HEAD") {
    const head = await env.SKILLS_MEDIA.head(key);
    if (!head) return new Response("Not found", { status: 404 });
    return new Response(null, {
      status: 200,
      headers: {
        "content-type": head.httpMetadata?.contentType || fallbackMime,
        "content-length": String(head.size),
        "accept-ranges": "bytes",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  }

  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    const head = await env.SKILLS_MEDIA.head(key);
    if (!head) return new Response("Not found", { status: 404 });
    const parsed = parseByteRange(rangeHeader, head.size);
    if (parsed === "unsatisfiable") {
      return new Response("Range Not Satisfiable", { status: 416, headers: { "content-range": `bytes */${head.size}` } });
    }
    if (parsed) {
      const obj = await env.SKILLS_MEDIA.get(key, { range: { offset: parsed.offset, length: parsed.length } });
      if (!obj || !obj.body) return new Response("Not found", { status: 404 });
      return new Response(obj.body, {
        status: 206,
        headers: {
          "content-type": obj.httpMetadata?.contentType || fallbackMime,
          "content-length": String(parsed.length),
          "content-range": `bytes ${parsed.start}-${parsed.end}/${head.size}`,
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
        },
      });
    }
  }

  const obj = await env.SKILLS_MEDIA.get(key);
  if (!obj || !obj.body) return new Response("Not found", { status: 404 });
  return new Response(obj.body, {
    status: 200,
    headers: {
      "content-type": obj.httpMetadata?.contentType || fallbackMime,
      "content-length": String(obj.size),
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}

async function previewSignature(adminSecret: string, slug: string, exp: number): Promise<string> {
  return (await sha256(`skill-preview:${slug}:${exp}:${adminSecret}`)).slice(0, 32);
}

async function hasValidPreviewToken(request: Request, env: Env, slug: string): Promise<boolean> {
  const adminToken = request.headers.get("x-account-admin-token") || "";
  if (env.ACCOUNT_ADMIN_TOKEN && constantTimeEqual(adminToken, env.ACCOUNT_ADMIN_TOKEN)) return true;
  const url = new URL(request.url);
  const token = url.searchParams.get("preview") || "";
  const match = token.match(/^(\d+)\.([a-f0-9]{32})$/);
  if (!match || !env.ACCOUNT_ADMIN_TOKEN) return false;
  const exp = Number(match[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = await previewSignature(env.ACCOUNT_ADMIN_TOKEN, slug, exp);
  return constantTimeEqual(match[2], expected);
}

export async function handleSkillsRoute(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/v1/skills/catalog") {
    if (request.method !== "GET") return json({ error: "Use GET to read skills catalog." }, 405);
    const config = shareConfig(env, request);
    await ensureSkillsSeeded(env);
    const meta = await getMeta(env.RULES_DB);
    const etag = `"skills-${meta.version}"`;
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: { etag, "cache-control": "public, max-age=60" } });
    }
    const catalog = await loadCatalog(env, config.origin, false);
    return new Response(JSON.stringify(catalog), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=60",
        etag,
        "access-control-allow-origin": "*",
      },
    });
  }

  if (pathname.startsWith("/v1/skills/media/")) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const key = pathname.slice("/v1/skills/media/".length);
    return handleMediaGet(request, env, key);
  }

  const shareMatch = pathname.match(/^\/s\/([^/]+)\/?$/);
  const isShareRoot = pathname === "/s" || pathname === "/s/";
  if (!shareMatch && !isShareRoot) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const config = shareConfig(env, request);
  if (!shareMatch) return renderInvalidSkillPage(config);

  const slug = decodeURIComponent(shareMatch[1]).toLowerCase();
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) return renderInvalidSkillPage(config);
  await ensureSkillsSeeded(env);
  const row = await env.RULES_DB.prepare("SELECT * FROM skills WHERE slug = ?").bind(slug).first<SkillRow>();
  if (!row) return renderInvalidSkillPage(config);
  const isDraft = row.status !== "published";
  if (isDraft && !(await hasValidPreviewToken(request, env, slug))) {
    return renderInvalidSkillPage(config);
  }
  const catRow = await env.RULES_DB.prepare(
    "SELECT id, slug, name, icon, sort_order, translations_json FROM skill_categories WHERE id = ?",
  ).bind(row.category_id).first<CategoryRow>();
  const skill = rowToSkill(row, config.origin);
  const category = catRow ? rowToCategory(catRow) : undefined;
  const lang = normalizeSkillLang(url.searchParams.get("lang"));
  return renderSkillSharePage(skill, category, config, lang, isDraft);
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function cleanStringList(value: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanText(item, maxItemLen))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function sanitizeSlug(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return SLUG_PATTERN.test(s) && s.length <= 80 ? s : null;
}

function validateCategoryPayload(body: Record<string, unknown>, existingId?: string) {
  const name = cleanText(body.name, 80);
  const slug = sanitizeSlug(body.slug ?? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  if (!name || !slug) return { error: "Category name and a lowercase hyphenated slug are required." } as const;
  const icon = cleanText(body.icon, 24) || "knot";
  const sortOrder = Number.isInteger(body.sort_order) ? Number(body.sort_order) : 0;
  const rawTr = typeof body.translations === "object" && body.translations && !Array.isArray(body.translations)
    ? body.translations as Record<string, unknown>
    : {};
  const translations: Record<string, { name?: string }> = {};
  for (const lang of LANGS) {
    const entry = rawTr[lang] as Record<string, unknown> | undefined;
    const trName = cleanText(entry?.name, 80);
    if (trName) translations[lang] = { name: trName };
  }
  return { id: existingId || slug, slug, name, icon, sort_order: sortOrder, translations } as const;
}

function validateSkillPayload(body: Record<string, unknown>, existingId?: string) {
  const title = cleanText(body.title, 120);
  const slug = sanitizeSlug(body.slug ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  const summary = cleanText(body.summary, 400);
  const categoryId = cleanText(body.category_id, 80);
  if (!title || !slug || !summary || !categoryId) {
    return { error: "Title, slug, summary, and category are required." } as const;
  }
  const status = body.status === "published" ? "published" : "draft";
  const difficulty = typeof body.difficulty === "string" && VALID_DIFFICULTIES.has(body.difficulty) ? body.difficulty : "beginner";
  const sortOrder = Number.isInteger(body.sort_order) ? Number(body.sort_order) : 0;
  const bestFor = cleanStringList(body.best_for, 8, 80);
  const tips = cleanStringList(body.tips, 10, 280);
  const mediaType = typeof body.media_type === "string" && VALID_MEDIA_TYPES.has(body.media_type) ? body.media_type : "vector";
  const mediaKey = typeof body.media_key === "string" && MEDIA_KEY_PATTERN.test(body.media_key) ? body.media_key : null;
  const mediaUrl = !mediaKey && typeof body.media_url === "string" && /^https:\/\/[^\s"'<>]+$/i.test(body.media_url.trim())
    ? body.media_url.trim()
    : null;

  let animation: SkillVectorAnimation | null = null;
  if (mediaType === "vector") {
    const anim = body.animation;
    if (!anim || typeof anim !== "object" || Array.isArray(anim) || !Array.isArray((anim as SkillVectorAnimation).steps) || !(anim as SkillVectorAnimation).steps.length) {
      return { error: "Vector skills must include animation.steps with at least one scene." } as const;
    }
    animation = anim as SkillVectorAnimation;
  }

  const rawSteps = Array.isArray(body.steps) ? body.steps : [];
  const steps: SkillStepView[] = rawSteps
    .map((s) => {
      if (!s || typeof s !== "object") return null;
      const rec = s as Record<string, unknown>;
      const stTitle = cleanText(rec.title, 120);
      const stDesc = typeof rec.description === "string" ? rec.description.trim().slice(0, 800) : "";
      if (!stTitle || !stDesc) return null;
      const stKey = typeof rec.media_key === "string" && MEDIA_KEY_PATTERN.test(rec.media_key) ? rec.media_key : null;
      const stUrl = !stKey && typeof rec.media_url === "string" && /^https:\/\/[^\s"'<>]+$/i.test(rec.media_url.trim())
        ? rec.media_url.trim()
        : null;
      const stMediaType = typeof rec.media_type === "string" && (rec.media_type === "gif" || rec.media_type === "image") ? rec.media_type : null;
      return { title: stTitle, description: stDesc, media_key: stKey, media_url: stUrl, media_type: stMediaType };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null)
    .slice(0, 20);

  if (!steps.length) return { error: "Add at least one step with a title and description." } as const;

  const rawTr = typeof body.translations === "object" && body.translations && !Array.isArray(body.translations)
    ? body.translations as Record<string, unknown>
    : {};
  const translations: Record<string, SkillTranslationEntry> = {};
  for (const lang of LANGS) {
    const entry = rawTr[lang];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const trSteps = Array.isArray(rec.steps)
      ? rec.steps.slice(0, 20).map((s) => {
          const item = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
          return {
            title: cleanText(item.title, 120),
            description: typeof item.description === "string" ? item.description.trim().slice(0, 800) : "",
          };
        })
      : undefined;
    const trLabels: Record<string, string> = {};
    if (rec.labels && typeof rec.labels === "object" && !Array.isArray(rec.labels)) {
      for (const [k, v] of Object.entries(rec.labels as Record<string, unknown>)) {
        const val = cleanText(v, 120);
        if (k && val) trLabels[k] = val;
      }
    }
    translations[lang] = {
      title: cleanText(rec.title, 120) || undefined,
      summary: cleanText(rec.summary, 400) || undefined,
      best_for: Array.isArray(rec.best_for) ? cleanStringList(rec.best_for, 8, 80) : undefined,
      tips: Array.isArray(rec.tips) ? cleanStringList(rec.tips, 10, 280) : undefined,
      steps: trSteps,
      labels: Object.keys(trLabels).length ? trLabels : undefined,
    };
  }

  return {
    id: existingId || slug,
    slug,
    category_id: categoryId,
    status,
    sort_order: sortOrder,
    title,
    summary,
    difficulty,
    best_for: bestFor,
    tips,
    media_type: mediaType,
    media_key: mediaKey,
    media_url: mediaUrl,
    animation,
    steps,
    translations,
  } as const;
}

const AI_TRANSLATION_MODEL = "@cf/meta/llama-3.1-8b-instruct";
const LANG_NAMES: Record<string, string> = {
  "zh-Hans": "Simplified Chinese (简体中文)",
  "zh-Hant": "Traditional Chinese (繁體中文)",
  ko: "Korean (한국어)",
  hi: "Hindi (हिन्दी)",
};

async function translateWithWorkersAi(env: Env, lang: string, kind: "skill" | "category", source: Record<string, unknown>) {
  if (!env.AI) throw new Error("Workers AI binding (AI) is not configured.");
  const langName = LANG_NAMES[lang] || lang;
  const prompt = [
    `Translate the following recreational fishing guide JSON from English into ${langName}.`,
    "Keep New Zealand species names accurate (e.g., Snapper, Kahawai, Tarakihi) and preserve all JSON keys and array lengths.",
    "Return ONLY valid JSON matching the exact input shape, with no markdown fences or extra commentary.",
    JSON.stringify(source),
  ].join("\n\n");

  const output = await env.AI.run(AI_TRANSLATION_MODEL, {
    messages: [{ role: "user", content: prompt }],
    max_tokens: 2048,
    temperature: 0.2,
  }) as { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> } | null;

  const raw = output?.response ?? output?.choices?.[0]?.message?.content;
  const text = typeof raw === "string" ? raw : raw && typeof raw === "object" ? JSON.stringify(raw) : "";
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error(`Model did not return JSON for ${kind} (${lang}).`);
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

export async function handleSkillsAdmin(request: Request, env: Env, pathname: string): Promise<Response | null> {
  if (pathname !== "/v1/admin/skills" && !pathname.startsWith("/v1/admin/skills/")) return null;
  const config = shareConfig(env, request);
  await ensureSkillsSeeded(env);

  if (pathname === "/v1/admin/skills" && request.method === "GET") {
    const catalog = await loadCatalog(env, config.origin, true);
    return json({ ...catalog, r2_ready: Boolean(env.SKILLS_MEDIA), ai_ready: Boolean(env.AI) });
  }

  // Categories
  if (pathname === "/v1/admin/skills/categories" && request.method === "POST") {
    const body = await readJson(request, MAX_CAT_JSON_BYTES);
    if (!body) return json({ error: "Send a valid category JSON object." }, 400);
    const parsed = validateCategoryPayload(body);
    if ("error" in parsed) return json({ error: parsed.error }, 400);
    const now = new Date().toISOString();
    try {
      await env.RULES_DB.prepare(
        `INSERT INTO skill_categories (id, slug, name, icon, sort_order, translations_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(parsed.id, parsed.slug, parsed.name, parsed.icon, parsed.sort_order, JSON.stringify(parsed.translations), now, now).run();
    } catch (error) {
      if (String(error).includes("UNIQUE")) return json({ error: "A category with that slug already exists." }, 409);
      throw error;
    }
    const meta = await bumpMeta(env.RULES_DB);
    return json({ category: parsed, version: String(meta.version) }, 201);
  }

  const catMatch = pathname.match(/^\/v1\/admin\/skills\/categories\/([^/]+)$/);
  if (catMatch) {
    const id = decodeURIComponent(catMatch[1]);
    if (request.method === "PUT") {
      const existing = await env.RULES_DB.prepare("SELECT id FROM skill_categories WHERE id = ?").bind(id).first();
      if (!existing) return json({ error: "Category not found." }, 404);
      const body = await readJson(request, MAX_CAT_JSON_BYTES);
      if (!body) return json({ error: "Send a valid category JSON object." }, 400);
      const parsed = validateCategoryPayload(body, id);
      if ("error" in parsed) return json({ error: parsed.error }, 400);
      const now = new Date().toISOString();
      try {
        await env.RULES_DB.prepare(
          `UPDATE skill_categories SET slug = ?, name = ?, icon = ?, sort_order = ?, translations_json = ?, updated_at = ? WHERE id = ?`,
        ).bind(parsed.slug, parsed.name, parsed.icon, parsed.sort_order, JSON.stringify(parsed.translations), now, id).run();
      } catch (error) {
        if (String(error).includes("UNIQUE")) return json({ error: "Another category already uses that slug." }, 409);
        throw error;
      }
      const meta = await bumpMeta(env.RULES_DB);
      return json({ category: parsed, version: String(meta.version) });
    }
    if (request.method === "DELETE") {
      const reassign = new URL(request.url).searchParams.get("reassign");
      const used = await env.RULES_DB.prepare("SELECT COUNT(*) AS c FROM skills WHERE category_id = ?").bind(id).first<{ c: number }>();
      if ((used?.c ?? 0) > 0) {
        if (!reassign || reassign === id) {
          return json({ error: `Category still contains ${used?.c} skills. Move or delete those skills first.` }, 409);
        }
        const target = await env.RULES_DB.prepare("SELECT id FROM skill_categories WHERE id = ?").bind(reassign).first();
        if (!target) return json({ error: "Reassignment target category not found." }, 400);
        await env.RULES_DB.prepare("UPDATE skills SET category_id = ?, updated_at = ? WHERE category_id = ?")
          .bind(reassign, new Date().toISOString(), id).run();
      }
      const res = await env.RULES_DB.prepare("DELETE FROM skill_categories WHERE id = ?").bind(id).run();
      if (!res.meta.changes) return json({ error: "Category not found." }, 404);
      const meta = await bumpMeta(env.RULES_DB);
      return json({ ok: true, version: String(meta.version) });
    }
  }

  // Media upload to R2
  if (pathname === "/v1/admin/skills/media" && request.method === "POST") {
    if (!env.SKILLS_MEDIA) {
      return json({ error: "Cloudflare R2 bucket SKILLS_MEDIA is not configured yet. Create 'catchcheck-skills-media' and deploy." }, 503);
    }
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_MEDIA_BYTES) return json({ error: "Media file must be 15 MB or smaller." }, 413);
    const declaredType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const buffer = await request.arrayBuffer();
    if (buffer.byteLength === 0) return json({ error: "Empty media upload." }, 400);
    if (buffer.byteLength > MAX_MEDIA_BYTES) return json({ error: "Media file must be 15 MB or smaller." }, 413);
    const bytes = new Uint8Array(buffer);
    const sniffed = sniffMediaMime(bytes);
    if (!sniffed || (declaredType && MIME_TO_EXT[declaredType] && declaredType !== sniffed)) {
      return json({ error: "Unsupported or invalid media file. Upload MP4, WebM, GIF, WebP, PNG, or JPEG." }, 400);
    }
    const ext = MIME_TO_EXT[sniffed];
    const key = `skills/${crypto.randomUUID()}.${ext}`;
    await env.SKILLS_MEDIA.put(key, buffer, { httpMetadata: { contentType: sniffed } });
    return json({ key, url: `${config.origin}/v1/skills/media/${key}`, content_type: sniffed, size: buffer.byteLength }, 201);
  }

  // Workers AI translation helper
  if (pathname === "/v1/admin/skills/translate" && request.method === "POST") {
    const body = await readJson(request, 128 * 1024);
    if (!body) return json({ error: "Send a JSON translation payload." }, 400);
    const kind = body.kind === "category" ? "category" : "skill";
    const source = body.source && typeof body.source === "object" && !Array.isArray(body.source)
      ? body.source as Record<string, unknown>
      : null;
    if (!source) return json({ error: "Missing source object to translate." }, 400);
    const requested = Array.isArray(body.languages)
      ? body.languages.filter((l): l is string => typeof l === "string" && (LANGS as readonly string[]).includes(l))
      : [...LANGS];
    const targets = requested.length ? requested : [...LANGS];
    const translations: Record<string, unknown> = {};
    const errors: Record<string, string> = {};
    await Promise.all(targets.map(async (lang) => {
      try {
        translations[lang] = await translateWithWorkersAi(env, lang, kind, source);
      } catch (error) {
        errors[lang] = error instanceof Error ? error.message : String(error);
      }
    }));
    if (!Object.keys(translations).length) {
      return json({ error: Object.values(errors)[0] || "Translation failed.", errors }, 502);
    }
    return json({ translations, errors });
  }

  // Create skill
  if (pathname === "/v1/admin/skills" && request.method === "POST") {
    const body = await readJson(request, MAX_SKILL_JSON_BYTES);
    if (!body) return json({ error: "Send a valid skill JSON object." }, 400);
    const parsed = validateSkillPayload(body);
    if ("error" in parsed) return json({ error: parsed.error }, 400);
    const cat = await env.RULES_DB.prepare("SELECT id FROM skill_categories WHERE id = ?").bind(parsed.category_id).first();
    if (!cat) return json({ error: "Selected category does not exist." }, 400);
    const now = new Date().toISOString();
    try {
      await env.RULES_DB.prepare(
        `INSERT INTO skills (
           id, slug, category_id, status, sort_order, title, summary, difficulty,
           best_for_json, tips_json, media_type, media_key, media_url, animation_json,
           steps_json, translations_json, created_at, updated_at, published_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        parsed.id,
        parsed.slug,
        parsed.category_id,
        parsed.status,
        parsed.sort_order,
        parsed.title,
        parsed.summary,
        parsed.difficulty,
        JSON.stringify(parsed.best_for),
        JSON.stringify(parsed.tips),
        parsed.media_type,
        parsed.media_key,
        parsed.media_url,
        parsed.animation ? JSON.stringify(parsed.animation) : null,
        JSON.stringify(parsed.steps),
        JSON.stringify(parsed.translations),
        now,
        now,
        parsed.status === "published" ? now : null,
      ).run();
    } catch (error) {
      if (String(error).includes("UNIQUE")) return json({ error: "A skill with that slug already exists." }, 409);
      throw error;
    }
    const meta = await bumpMeta(env.RULES_DB);
    const saved = await env.RULES_DB.prepare("SELECT * FROM skills WHERE id = ?").bind(parsed.id).first<SkillRow>();
    return json({ skill: saved ? rowToSkill(saved, config.origin) : null, version: String(meta.version) }, 201);
  }

  // Signed preview URL for drafts
  const previewMatch = pathname.match(/^\/v1\/admin\/skills\/([^/]+)\/preview-url$/);
  if (previewMatch && request.method === "GET") {
    const id = decodeURIComponent(previewMatch[1]);
    const row = await env.RULES_DB.prepare("SELECT slug, status FROM skills WHERE id = ?").bind(id).first<{ slug: string; status: string }>();
    if (!row) return json({ error: "Skill not found." }, 404);
    if (row.status === "published") return json({ url: `${config.origin}/s/${row.slug}` });
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const sig = await previewSignature(env.ACCOUNT_ADMIN_TOKEN, row.slug, exp);
    return json({ url: `${config.origin}/s/${row.slug}?preview=${exp}.${sig}` });
  }

  // Update / delete skill
  const skillMatch = pathname.match(/^\/v1\/admin\/skills\/([^/]+)$/);
  if (skillMatch) {
    const id = decodeURIComponent(skillMatch[1]);
    if (request.method === "PUT") {
      const existing = await env.RULES_DB.prepare("SELECT id, published_at FROM skills WHERE id = ?").bind(id).first<{ id: string; published_at: string | null }>();
      if (!existing) return json({ error: "Skill not found." }, 404);
      const body = await readJson(request, MAX_SKILL_JSON_BYTES);
      if (!body) return json({ error: "Send a valid skill JSON object." }, 400);
      const parsed = validateSkillPayload(body, id);
      if ("error" in parsed) return json({ error: parsed.error }, 400);
      const cat = await env.RULES_DB.prepare("SELECT id FROM skill_categories WHERE id = ?").bind(parsed.category_id).first();
      if (!cat) return json({ error: "Selected category does not exist." }, 400);
      const now = new Date().toISOString();
      const publishedAt = parsed.status === "published" ? (existing.published_at || now) : null;
      try {
        await env.RULES_DB.prepare(
          `UPDATE skills SET
             slug = ?, category_id = ?, status = ?, sort_order = ?, title = ?, summary = ?, difficulty = ?,
             best_for_json = ?, tips_json = ?, media_type = ?, media_key = ?, media_url = ?, animation_json = ?,
             steps_json = ?, translations_json = ?, updated_at = ?, published_at = ?
           WHERE id = ?`,
        ).bind(
          parsed.slug,
          parsed.category_id,
          parsed.status,
          parsed.sort_order,
          parsed.title,
          parsed.summary,
          parsed.difficulty,
          JSON.stringify(parsed.best_for),
          JSON.stringify(parsed.tips),
          parsed.media_type,
          parsed.media_key,
          parsed.media_url,
          parsed.animation ? JSON.stringify(parsed.animation) : null,
          JSON.stringify(parsed.steps),
          JSON.stringify(parsed.translations),
          now,
          publishedAt,
          id,
        ).run();
      } catch (error) {
        if (String(error).includes("UNIQUE")) return json({ error: "Another skill already uses that slug." }, 409);
        throw error;
      }
      const meta = await bumpMeta(env.RULES_DB);
      const saved = await env.RULES_DB.prepare("SELECT * FROM skills WHERE id = ?").bind(id).first<SkillRow>();
      return json({ skill: saved ? rowToSkill(saved, config.origin) : null, version: String(meta.version) });
    }
    if (request.method === "DELETE") {
      const res = await env.RULES_DB.prepare("DELETE FROM skills WHERE id = ?").bind(id).run();
      if (!res.meta.changes) return json({ error: "Skill not found." }, 404);
      const meta = await bumpMeta(env.RULES_DB);
      return json({ ok: true, version: String(meta.version) });
    }
  }

  return null;
}
