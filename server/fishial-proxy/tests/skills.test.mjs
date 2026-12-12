import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";
import { bundleWorker } from "./load-worker.mjs";

const ADMIN = "admin-token-".padEnd(40, "s");

test("fishing skills: auto-seed, catalog ETag, CMS CRUD, R2 range media, AI translate, and /s/<slug> share pages", { timeout: 90_000 }, async (t) => {
  const mf = new Miniflare({
    modules: true,
    script: await bundleWorker(),
    compatibilityDate: "2024-09-23",
    d1Databases: { RULES_DB: "skills-tests" },
    r2Buckets: { SKILLS_MEDIA: "skills-media-tests" },
    bindings: {
      ACCOUNT_ADMIN_TOKEN: ADMIN,
      APPLE_TEAM_ID: "8T7835869S",
      IOS_DOWNLOAD_URL: "https://apps.apple.com/app/id6820858116",
      ANDROID_DOWNLOAD_URL: "https://play.google.com/store/apps/details?id=nz.fishingnz.app",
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

    const admin = (path, method = "GET", body) => mf.dispatchFetch(`https://fishing.fishnz.space/v1/admin/skills${path}`, {
      method,
      headers: {
        "x-account-admin-token": ADMIN,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    await t.test("apple-app-site-association includes /s/*", async () => {
      const res = await mf.dispatchFetch("https://fishing.fishnz.space/.well-known/apple-app-site-association");
      assert.equal(res.status, 200);
      const data = await res.json();
      const paths = data.applinks.details[0].components.map((c) => c["/"]);
      assert.ok(paths.includes("/w/*"));
      assert.ok(paths.includes("/s/*"));
    });

    await t.test("public catalog auto-seeds 3 categories & 16 guides and supports ETag 304", async () => {
      const res = await mf.dispatchFetch("https://fishing.fishnz.space/v1/skills/catalog");
      assert.equal(res.status, 200);
      const etag = res.headers.get("etag");
      assert.equal(etag, '"skills-1"');
      const catalog = await res.json();
      assert.equal(catalog.version, "1");
      assert.equal(catalog.categories.length, 3);
      assert.equal(catalog.skills.length, 16);

      const res304 = await mf.dispatchFetch("https://fishing.fishnz.space/v1/skills/catalog", {
        headers: { "if-none-match": etag },
      });
      assert.equal(res304.status, 304);
    });

    await t.test("admin endpoints require admin token", async () => {
      const res = await mf.dispatchFetch("https://fishing.fishnz.space/v1/admin/skills");
      assert.equal(res.status, 401);
    });

    await t.test("share page renders interactive /s/<slug> in English and zh-Hans", async () => {
      const enRes = await mf.dispatchFetch("https://fishing.fishnz.space/s/uni-knot");
      assert.equal(enRes.status, 200);
      const enHtml = await enRes.text();
      assert.match(enHtml, /Uni Knot/);
      assert.match(enHtml, /id="skill-canvas"/);
      assert.match(enHtml, /nz\.fishingnz\.catchcheck:\/\/s\/uni-knot/);

      const zhRes = await mf.dispatchFetch("https://fishing.fishnz.space/s/uni-knot?lang=zh-Hans");
      assert.equal(zhRes.status, 200);
      const zhHtml = await zhRes.text();
      assert.match(zhHtml, /单结（Uni Knot）/);
      assert.match(zhHtml, /<html lang="zh-Hans">/);
    });

    await t.test("category CRUD and delete guard", async () => {
      const createRes = await admin("/categories", "POST", {
        name: "Bait Rigging",
        slug: "bait-rigging",
        icon: "bait",
        sort_order: 3,
        translations: { "zh-Hans": { name: "挂饵技巧" } },
      });
      assert.equal(createRes.status, 201);
      const created = await createRes.json();
      assert.equal(created.category.slug, "bait-rigging");

      // Cannot delete knots while skills reference it
      const delKnots = await admin("/categories/knots", "DELETE");
      assert.equal(delKnots.status, 409);

      const delNew = await admin("/categories/bait-rigging", "DELETE");
      assert.equal(delNew.status, 200);
    });

    let uploadedMediaKey = "";
    await t.test("R2 media upload validates magic bytes and serves 206 byte ranges", async () => {
      const badRes = await mf.dispatchFetch("https://fishing.fishnz.space/v1/admin/skills/media", {
        method: "POST",
        headers: { "x-account-admin-token": ADMIN, "content-type": "image/png" },
        body: new TextEncoder().encode("not-a-real-png"),
      });
      assert.equal(badRes.status, 400);

      // Minimal valid MP4 header ("....ftypisom" + payload)
      const mp4Bytes = new Uint8Array(64);
      mp4Bytes[3] = 24;
      mp4Bytes.set([0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], 4);
      mp4Bytes.fill(0xab, 16);

      const upRes = await mf.dispatchFetch("https://fishing.fishnz.space/v1/admin/skills/media", {
        method: "POST",
        headers: { "x-account-admin-token": ADMIN, "content-type": "video/mp4" },
        body: mp4Bytes,
      });
      assert.equal(upRes.status, 201);
      const upJson = await upRes.json();
      assert.match(upJson.key, /^skills\/[a-f0-9-]+\.mp4$/);
      assert.equal(upJson.content_type, "video/mp4");
      uploadedMediaKey = upJson.key;

      const rangeRes = await mf.dispatchFetch(`https://fishing.fishnz.space/v1/skills/media/${uploadedMediaKey}`, {
        headers: { range: "bytes=0-15" },
      });
      assert.equal(rangeRes.status, 206);
      assert.equal(rangeRes.headers.get("content-range"), "bytes 0-15/64");
      assert.equal((await rangeRes.arrayBuffer()).byteLength, 16);
    });

    await t.test("draft skills stay hidden until published, with signed preview URL", async () => {
      const draftRes = await admin("", "POST", {
        title: "Pilchard Half-Hitch",
        slug: "pilchard-half-hitch",
        category_id: "rigs",
        status: "draft",
        sort_order: 5,
        summary: "Keep soft pilchard baits straight on long casts.",
        difficulty: "beginner",
        best_for: ["Snapper", "Kahawai"],
        tips: ["Add two half-hitches near the tail."],
        media_type: "video",
        media_key: uploadedMediaKey,
        steps: [{ title: "Thread bait", description: "Thread tail-first onto the bottom hook." }],
      });
      assert.equal(draftRes.status, 201);

      // Not in public catalog while draft
      const catDraft = await (await mf.dispatchFetch("https://fishing.fishnz.space/v1/skills/catalog")).json();
      assert.equal(catDraft.skills.some((s) => s.slug === "pilchard-half-hitch"), false);

      // Public /s/ returns 404 while draft
      assert.equal((await mf.dispatchFetch("https://fishing.fishnz.space/s/pilchard-half-hitch")).status, 404);

      // Signed preview URL works for CMS preview
      const prevRes = await admin("/pilchard-half-hitch/preview-url");
      assert.equal(prevRes.status, 200);
      const { url } = await prevRes.json();
      const previewPage = await mf.dispatchFetch(url);
      assert.equal(previewPage.status, 200);
      const previewHtml = await previewPage.text();
      assert.match(previewHtml, /Draft preview/);
      assert.match(previewHtml, /<video controls/);

      // Publish skill -> appears in catalog & public /s/
      const pubRes = await admin("/pilchard-half-hitch", "PUT", {
        title: "Pilchard Half-Hitch",
        slug: "pilchard-half-hitch",
        category_id: "rigs",
        status: "published",
        sort_order: 5,
        summary: "Keep soft pilchard baits straight on long casts.",
        difficulty: "beginner",
        best_for: ["Snapper", "Kahawai"],
        tips: ["Add two half-hitches near the tail."],
        media_type: "video",
        media_key: uploadedMediaKey,
        steps: [{ title: "Thread bait", description: "Thread tail-first onto the bottom hook." }],
      });
      assert.equal(pubRes.status, 200);

      const catLive = await (await mf.dispatchFetch("https://fishing.fishnz.space/v1/skills/catalog")).json();
      assert.equal(catLive.skills.length, 17);
      const liveSkill = catLive.skills.find((s) => s.slug === "pilchard-half-hitch");
      assert.ok(liveSkill);
      assert.equal(liveSkill.media_url, `https://fishing.fishnz.space/v1/skills/media/${uploadedMediaKey}`);

      const publicPage = await mf.dispatchFetch("https://fishing.fishnz.space/s/pilchard-half-hitch");
      assert.equal(publicPage.status, 200);
    });

    await t.test("AI translation endpoint validates payloads and translates via Workers AI", async () => {
      const missingRes = await admin("/translate", "POST", {});
      assert.equal(missingRes.status, 400);

      // Without AI binding in local Miniflare, route reports 502 clearly
      const noAiRes = await admin("/translate", "POST", {
        kind: "skill",
        languages: ["zh-Hans"],
        source: { title: "Test Skill", summary: "Test summary" },
      });
      assert.equal(noAiRes.status, 502);

      // Test handleSkillsAdmin directly with mocked env.AI
      const built = await build({
        entryPoints: [new URL("../src/skills.ts", import.meta.url).pathname],
        bundle: true,
        write: false,
        format: "esm",
        target: "es2022",
        platform: "browser",
      });
      const mod = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString("base64")}`);
      const aiCalls = [];
      const mockEnv = {
        RULES_DB: db,
        ACCOUNT_ADMIN_TOKEN: ADMIN,
        AI: {
          async run(model, input) {
            aiCalls.push({ model, input });
            return {
              response: JSON.stringify({
                title: "测试翻译技巧",
                summary: "用于测试的中文简介。",
                best_for: ["Snapper"],
                tips: ["测试提示"],
                steps: [{ title: "第一步", description: "测试步骤说明" }],
                labels: { Hook: "鱼钩" },
              }),
            };
          },
        },
      };
      const req = new Request("https://fishing.fishnz.space/v1/admin/skills/translate", {
        method: "POST",
        headers: { "x-account-admin-token": ADMIN, "content-type": "application/json" },
        body: JSON.stringify({
          kind: "skill",
          languages: ["zh-Hans"],
          source: {
            title: "Test Skill",
            summary: "Test summary",
            best_for: ["Snapper"],
            tips: ["Test tip"],
            steps: [{ title: "Step 1", description: "Do something" }],
            labels: { Hook: "Hook" },
          },
        }),
      });
      const trRes = await mod.handleSkillsAdmin(req, mockEnv, "/v1/admin/skills/translate");
      assert.equal(trRes.status, 200);
      const data = await trRes.json();
      assert.equal(data.translations["zh-Hans"].title, "测试翻译技巧");
      assert.equal(aiCalls.length, 1);
    });
  } finally {
    await mf.dispose();
  }
});
