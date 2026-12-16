import { cookies } from "next/headers";

const COOKIE_NAME = "catchcheck_cms_session";
const API_BASE = (process.env.FISH_ID_API_BASE_URL || "https://fishing.fishnz.space").replace(/\/+$/, "");
const PAGE_LIMITS = { users: "25", feedback: "20" };

function sessionCookie(value: string, maxAge: number): string {
  return `${COOKIE_NAME}=${value}; Path=/api/cms; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

function expiredSession(): Response {
  const response = errorResponse("CMS access expired. Sign in again.", 401);
  response.headers.append("set-cookie", sessionCookie("", 0));
  return response;
}

function pageOffset(value: string | null): number | null {
  if (value === null) return 0;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 1_000_000 ? parsed : null;
}

function validPage(value: unknown, key: "users" | "feedback"): boolean {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return Array.isArray(page[key]) && typeof page.total === "number" &&
    typeof page.limit === "number" && page.limit > 0 && typeof page.offset === "number";
}

/** Sends one admin call and passes its JSON answer back; a refused token signs the CMS out. */
async function forwardAdmin(token: string, path: string, init: { method: string; body?: BodyInit; headers?: Record<string, string> }): Promise<Response> {
  const result = await fetch(`${API_BASE}${path}`, {
    method: init.method, body: init.body, headers: { "x-account-admin-token": token, ...init.headers }, cache: "no-store",
  }).catch(() => null);
  if (!result) return errorResponse("Could not reach the account service.", 503);
  if (result.status === 401) return expiredSession();
  const payload = await result.json().catch(() => null);
  if (!payload || typeof payload !== "object") return errorResponse(result.status === 404 ? "The API doesn't have this yet. Deploy the latest API first." : "The account service returned an invalid response.", 502);
  return Response.json(payload, { status: result.status, headers: { "cache-control": "no-store" } });
}

async function proxy(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/cms/, "");
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin && origin !== url.origin) return errorResponse("Request origin is not allowed.", 403);

  if (path === "/session" && request.method === "POST") {
    const body = await request.json().catch(() => null) as { token?: unknown } | null;
    if (typeof body?.token !== "string" || body.token.length < 32 || body.token.length > 256) return errorResponse("Enter the CMS access token.", 400);
    const check = await fetch(`${API_BASE}/v1/admin/analytics?days=30`, { headers: { "x-account-admin-token": body.token }, cache: "no-store" }).catch(() => null);
    if (!check?.ok) return errorResponse(check?.status === 401 ? "That CMS token is not valid." : "Could not reach the account service.", check?.status === 401 ? 401 : 503);
    const response = Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    response.headers.append("set-cookie", sessionCookie(body.token, 8 * 60 * 60));
    return response;
  }

  if (path === "/session" && request.method === "DELETE") {
    const response = Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    response.headers.append("set-cookie", sessionCookie("", 0));
    return response;
  }

  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return errorResponse("Sign in to the CMS.", 401);

  const analytics = path.match(/^\/analytics\/(overview|subjects|(?:users|devices)\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i);
  if (analytics && request.method === "GET") {
    // Read-only pass-through: only these filters are forwarded, so the page cannot reach other admin routes.
    const filters = new URLSearchParams();
    for (const key of ["days", "type", "search", "sort", "scope", "limit", "offset"]) {
      const value = url.searchParams.get(key);
      if (value !== null) filters.set(key, value.slice(0, 121));
    }
    const result = await fetch(`${API_BASE}/v1/admin/analytics/${analytics[1]}?${filters}`, { headers: { "x-account-admin-token": token }, cache: "no-store" }).catch(() => null);
    if (!result) return errorResponse("Could not reach the account service.", 503);
    if (result.status === 401) return expiredSession();
    const payload = await result.json().catch(() => null);
    if (!payload || typeof payload !== "object") return errorResponse("The account service returned an invalid response.", 502);
    if (result.status >= 500) return errorResponse("The account service could not load analytics. Try again.", 502);
    return Response.json(payload, { status: result.status, headers: { "cache-control": "no-store" } });
  }

  // One list page on its own, so searching and paging do not reload the whole dashboard.
  const list = path.match(/^\/(users|feedback)$/);
  if (list && request.method === "GET") {
    const key = list[1] as "users" | "feedback";
    const offset = pageOffset(url.searchParams.get("offset"));
    const search = key === "users" ? (url.searchParams.get("search") || "").trim() : "";
    if (offset === null || search.length > 120) return errorResponse("Invalid list filters.", 400);
    const params = new URLSearchParams({ limit: PAGE_LIMITS[key], offset: String(offset) });
    if (search) params.set("search", search);
    const result = await fetch(`${API_BASE}/v1/admin/${key}?${params}`, { headers: { "x-account-admin-token": token }, cache: "no-store" }).catch(() => null);
    if (!result) return errorResponse("Could not reach the account service.", 503);
    if (result.status === 401) return expiredSession();
    if (!result.ok) return errorResponse(`The account service could not load ${key}. Try again.`, 502);
    const payload = await result.json().catch(() => null);
    if (!validPage(payload, key)) return errorResponse("The account service returned an invalid response.", 502);
    return Response.json(payload, { headers: { "cache-control": "no-store" } });
  }

  if (path === "/dashboard" && request.method === "GET") {
    const usersOffset = pageOffset(url.searchParams.get("users_offset"));
    const feedbackOffset = pageOffset(url.searchParams.get("feedback_offset"));
    const search = (url.searchParams.get("search") || "").trim();
    if (usersOffset === null || feedbackOffset === null || search.length > 120) return errorResponse("Invalid dashboard filters.", 400);

    const usersParams = new URLSearchParams({ limit: PAGE_LIMITS.users, offset: String(usersOffset) });
    if (search) usersParams.set("search", search);
    const feedbackParams = new URLSearchParams({ limit: PAGE_LIMITS.feedback, offset: String(feedbackOffset) });
    const headers = { "x-account-admin-token": token };
    const responses = await Promise.all([
      fetch(`${API_BASE}/v1/admin/analytics?days=30`, { headers, cache: "no-store" }),
      fetch(`${API_BASE}/v1/admin/users?${usersParams}`, { headers, cache: "no-store" }),
      fetch(`${API_BASE}/v1/admin/feedback?${feedbackParams}`, { headers, cache: "no-store" }),
    ]).catch(() => null);
    if (!responses) return errorResponse("Could not reach the account service.", 503);
    if (responses.some((response) => response.status === 401)) return expiredSession();
    if (responses.some((response) => !response.ok)) return errorResponse("The account service could not load the dashboard. Try again.", 502);

    const data = await Promise.all(responses.map((response) => response.json())).catch(() => null);
    if (!data) return errorResponse("The account service returned an invalid dashboard. Try again.", 502);
    const [analytics, users, feedback] = data;
    if (!analytics?.users || typeof analytics.users.total_users !== "number" ||
      typeof analytics.users.verified_users !== "number" || typeof analytics.users.pending_users !== "number" ||
      !Array.isArray(analytics?.plans) || !Array.isArray(analytics?.signups_by_day) ||
      !Array.isArray(analytics?.feature_usage) || !Array.isArray(analytics?.events_by_day) ||
      !validPage(users, "users") || !validPage(feedback, "feedback")) {
      return errorResponse("The account service returned an invalid dashboard. Try again.", 502);
    }
    return Response.json({ analytics, users, feedback }, { headers: { "cache-control": "no-store" } });
  }

  // Fishing rules: status, preview and publish of a saved MPI page, reminder settings (docs/fishing-rules-updates.md).
  const rules = path.match(/^\/rules(?:\/(preview|publish|reminders))?$/);
  if (rules) {
    const action = rules[1];
    if (!action && request.method === "GET") return forwardAdmin(token, "/v1/admin/rules", { method: "GET" });
    const allowed = (action === "preview" || action === "publish") ? "POST" : action === "reminders" ? "PUT" : null;
    if (allowed && request.method === allowed) {
      const body = await request.text();
      if (body.length > 4 * 1024 * 1024) return errorResponse("That page is too large. Save it as \"Webpage, HTML only\".", 413);
      return forwardAdmin(token, `/v1/admin/rules/${action}`, { method: allowed, body, headers: { "content-type": "application/json" } });
    }
  }

  // Fish identification AI: the provider setup, write-only API keys and test runs (docs/fish-identification-ai.md).
  const fishAi = path.match(/^\/fish-ai(?:\/(test)|\/keys\/(openai|anthropic|gemini|openai_compatible|qwen|glm|kimi|doubao|deepseek))?$/);
  if (fishAi) {
    const [, test, keyProvider] = fishAi;
    if (!test && !keyProvider && (request.method === "GET" || request.method === "PUT")) {
      const body = request.method === "PUT" ? await request.text() : undefined;
      if (body !== undefined && body.length > 8_192) return errorResponse("That setup is too large.", 400);
      return forwardAdmin(token, "/v1/admin/fish-ai", { method: request.method, body, headers: body ? { "content-type": "application/json" } : undefined });
    }
    if (keyProvider && (request.method === "PUT" || request.method === "DELETE")) {
      const body = request.method === "PUT" ? await request.text() : undefined;
      if (body !== undefined && body.length > 2_048) return errorResponse("That key is too long.", 400);
      return forwardAdmin(token, `/v1/admin/fish-ai/keys/${keyProvider}`, { method: request.method, body, headers: body ? { "content-type": "application/json" } : undefined });
    }
    if (test && request.method === "POST") {
      const params = new URLSearchParams();
      for (const key of ["slot", "provider", "model", "base_url"]) {
        const value = url.searchParams.get(key);
        if (value !== null) params.set(key, value.slice(0, 200));
      }
      let image: ArrayBuffer;
      let contentType: string;
      if (url.searchParams.get("sample") === "1") {
        // The rules page's snapper picture, so a test needs no photo to hand.
        const sample = await fetch(`${API_BASE}/species/snapper.webp`, { cache: "no-store" }).catch(() => null);
        if (!sample?.ok) return errorResponse("Could not load the sample picture.", 503);
        image = await sample.arrayBuffer();
        contentType = "image/webp";
      } else {
        contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        if (Number(request.headers.get("content-length") || 0) > 8 * 1024 * 1024) return errorResponse("Choose a photo under 8 MB.", 400);
        image = await request.arrayBuffer();
      }
      return forwardAdmin(token, `/v1/admin/fish-ai/test?${params}`, { method: "POST", body: image, headers: { "content-type": contentType } });
    }
  }

  // Fishing skills: categories, skills CRUD, R2 media upload, Workers AI translation, draft preview URLs.
  if (path === "/skills" && (request.method === "GET" || request.method === "POST")) {
    const body = request.method === "POST" ? await request.text() : undefined;
    if (body !== undefined && body.length > 256 * 1024) return errorResponse("Skill payload is too large.", 413);
    return forwardAdmin(token, "/v1/admin/skills", {
      method: request.method,
      body,
      headers: body ? { "content-type": "application/json" } : undefined,
    });
  }
  if (path === "/skills/categories" && request.method === "POST") {
    const body = await request.text();
    if (body.length > 32 * 1024) return errorResponse("Category payload is too large.", 413);
    return forwardAdmin(token, "/v1/admin/skills/categories", { method: "POST", body, headers: { "content-type": "application/json" } });
  }
  const skillCatMatch = path.match(/^\/skills\/categories\/([a-z0-9_-]{1,80})$/i);
  if (skillCatMatch && (request.method === "PUT" || request.method === "DELETE")) {
    const reassign = url.searchParams.get("reassign");
    const qs = reassign ? `?reassign=${encodeURIComponent(reassign.slice(0, 80))}` : "";
    const body = request.method === "PUT" ? await request.text() : undefined;
    if (body !== undefined && body.length > 32 * 1024) return errorResponse("Category payload is too large.", 413);
    return forwardAdmin(token, `/v1/admin/skills/categories/${encodeURIComponent(skillCatMatch[1])}${qs}`, {
      method: request.method,
      body,
      headers: body ? { "content-type": "application/json" } : undefined,
    });
  }
  if (path === "/skills/translate" && request.method === "POST") {
    const body = await request.text();
    if (body.length > 128 * 1024) return errorResponse("Translation payload is too large.", 413);
    return forwardAdmin(token, "/v1/admin/skills/translate", { method: "POST", body, headers: { "content-type": "application/json" } });
  }
  if (path === "/skills/media" && request.method === "POST") {
    const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (Number(request.headers.get("content-length") || 0) > 15 * 1024 * 1024) return errorResponse("Choose a file under 15 MB.", 413);
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 15 * 1024 * 1024) return errorResponse("Choose a file under 15 MB.", 413);
    return forwardAdmin(token, "/v1/admin/skills/media", { method: "POST", body: bytes, headers: { "content-type": contentType } });
  }
  const skillPreviewMatch = path.match(/^\/skills\/([a-z0-9_-]{1,80})\/preview-url$/i);
  if (skillPreviewMatch && request.method === "GET") {
    return forwardAdmin(token, `/v1/admin/skills/${encodeURIComponent(skillPreviewMatch[1])}/preview-url`, { method: "GET" });
  }
  const skillItemMatch = path.match(/^\/skills\/([a-z0-9_-]{1,80})$/i);
  if (skillItemMatch && (request.method === "PUT" || request.method === "DELETE")) {
    const body = request.method === "PUT" ? await request.text() : undefined;
    if (body !== undefined && body.length > 256 * 1024) return errorResponse("Skill payload is too large.", 413);
    return forwardAdmin(token, `/v1/admin/skills/${encodeURIComponent(skillItemMatch[1])}`, {
      method: request.method,
      body,
      headers: body ? { "content-type": "application/json" } : undefined,
    });
  }

  // Notifications: CMS broadcasts, audience estimate, chunked dispatch, history, and window suggestion rules.
  if (path === "/notifications" && request.method === "GET") {
    return forwardAdmin(token, "/v1/admin/notifications", { method: "GET" });
  }
  if (path === "/notifications/estimate" && request.method === "POST") {
    const body = await request.text();
    if (body.length > 16_384) return errorResponse("Estimate payload is too large.", 413);
    return forwardAdmin(token, "/v1/admin/notifications/estimate", { method: "POST", body, headers: { "content-type": "application/json" } });
  }
  if (path === "/notifications/campaigns" && request.method === "POST") {
    const body = await request.text();
    if (body.length > 65_536) return errorResponse("Campaign payload is too large.", 413);
    return forwardAdmin(token, "/v1/admin/notifications/campaigns", { method: "POST", body, headers: { "content-type": "application/json" } });
  }
  const notifCampaignAction = path.match(/^\/notifications\/campaigns\/([a-z0-9-]{8,64})\/(test|dispatch|cancel)$/i);
  if (notifCampaignAction && request.method === "POST") {
    const body = notifCampaignAction[2] === "test" ? await request.text() : undefined;
    if (body !== undefined && body.length > 4_096) return errorResponse("Test payload is too large.", 413);
    return forwardAdmin(token, `/v1/admin/notifications/campaigns/${encodeURIComponent(notifCampaignAction[1])}/${notifCampaignAction[2]}`, {
      method: "POST",
      body,
      headers: body ? { "content-type": "application/json" } : undefined,
    });
  }
  const notifCampaignDelete = path.match(/^\/notifications\/campaigns\/([a-z0-9-]{8,64})$/i);
  if (notifCampaignDelete && request.method === "DELETE") {
    return forwardAdmin(token, `/v1/admin/notifications/campaigns/${encodeURIComponent(notifCampaignDelete[1])}`, { method: "DELETE" });
  }
  if (path === "/notifications/rules" && request.method === "PUT") {
    const body = await request.text();
    if (body.length > 8_192) return errorResponse("Rules payload is too large.", 413);
    return forwardAdmin(token, "/v1/admin/notifications/rules", { method: "PUT", body, headers: { "content-type": "application/json" } });
  }
  if (path === "/notifications/run-suggestions" && request.method === "POST") {
    return forwardAdmin(token, "/v1/admin/notifications/run-suggestions", { method: "POST" });
  }

  const planMatch = path.match(/^\/users\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/plan$/i);
  if (planMatch && request.method === "PATCH") {
    const body = await request.json().catch(() => null) as { plan?: unknown } | null;
    if (body?.plan !== "free" && body?.plan !== "paid") return errorResponse("Plan must be free or paid.", 400);
    const result = await fetch(`${API_BASE}/v1/admin/users/${planMatch[1]}/plan`, {
      method: "PATCH", headers: { "x-account-admin-token": token, "content-type": "application/json" },
      body: JSON.stringify({ plan: body.plan }), cache: "no-store",
    }).catch(() => null);
    if (!result) return errorResponse("Could not reach the account service.", 503);
    if (result.status === 401) return expiredSession();
    const payload = await result.json().catch(() => null);
    if (!payload || typeof payload !== "object") return errorResponse("The account service returned an invalid response.", 502);
    if (result.status >= 500) return errorResponse("The account service could not update the plan. Try again.", 502);
    return Response.json(payload, { status: result.status, headers: { "cache-control": "no-store" } });
  }
  return errorResponse("Not found.", 404);
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
