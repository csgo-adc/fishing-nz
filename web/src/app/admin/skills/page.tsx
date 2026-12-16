"use client";

import Link from "next/link";
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminHeader, ApiError, api, useNow } from "../cms";
import { SkillCanvasPreview, type VectorAnimation } from "./SkillCanvasPreview";
import styles from "./skills.module.css";

const LANGS = [
  { code: "en", label: "English" },
  { code: "zh-Hans", label: "简体中文" },
  { code: "zh-Hant", label: "繁體中文" },
  { code: "ko", label: "한국어" },
  { code: "hi", label: "हिन्दी" },
] as const;

type LangCode = (typeof LANGS)[number]["code"];

type Category = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  sort_order: number;
  translations: Record<string, { name?: string }>;
};

type SkillStep = {
  title: string;
  description: string;
  media_key?: string | null;
  media_url?: string | null;
  media_type?: string | null;
};

type SkillTranslation = {
  title?: string;
  summary?: string;
  best_for?: string[];
  tips?: string[];
  steps?: Array<{ title?: string; description?: string }>;
  labels?: Record<string, string>;
};

type Skill = {
  id: string;
  slug: string;
  category_id: string;
  status: "draft" | "published";
  sort_order: number;
  title: string;
  summary: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  best_for: string[];
  tips: string[];
  media_type: "vector" | "video" | "gif" | "image";
  media_key?: string | null;
  media_url?: string | null;
  animation: VectorAnimation | null;
  steps: SkillStep[];
  translations: Record<string, SkillTranslation>;
};

type Overview = {
  version: string;
  updated_at: string;
  r2_ready: boolean;
  ai_ready: boolean;
  categories: Category[];
  skills: Skill[];
};

const DEFAULT_ANIMATION: VectorAnimation = {
  viewBox: [320, 200],
  steps: [
    {
      duration: 2.5,
      shapes: [
        { kind: "hook", x: 64, y: 102, scale: 1, color: "metal" },
        { kind: "path", points: [[286, 94], [90, 94]], smooth: true, color: "line", width: 3.5 },
        { kind: "arrow", points: [[120, 74], [180, 74]], color: "accent", animate: "draw", delay: 0.2, span: 0.6 },
        { kind: "label", x: 160, y: 54, text: "Step 1", color: "accent" },
      ],
    },
  ],
};

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

function emptySkill(defaultCategoryId: string): Skill {
  return {
    id: "",
    slug: "",
    category_id: defaultCategoryId,
    status: "draft",
    sort_order: 0,
    title: "",
    summary: "",
    difficulty: "beginner",
    best_for: [],
    tips: [],
    media_type: "vector",
    media_key: null,
    media_url: null,
    animation: DEFAULT_ANIMATION,
    steps: [{ title: "Step 1", description: "", media_key: null, media_url: null, media_type: null }],
    translations: {},
  };
}

function emptyCategory(): Category {
  return { id: "", slug: "", name: "", icon: "knot", sort_order: 0, translations: {} };
}

function collectDiagramLabels(animation: VectorAnimation | null): string[] {
  if (!animation?.steps) return [];
  const seen = new Set<string>();
  for (const step of animation.steps) {
    for (const shape of step.shapes || []) {
      if (shape.kind === "label" && typeof shape.text === "string" && shape.text.trim()) {
        seen.add(shape.text);
      }
    }
  }
  return [...seen];
}

export default function SkillsAdminPage() {
  const now = useNow();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  // Filters
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [search, setSearch] = useState("");

  // Category editor
  const [catDraft, setCatDraft] = useState<Category | null>(null);
  const [catIsNew, setCatIsNew] = useState(false);
  const [catBusy, setCatBusy] = useState(false);

  // Skill editor
  const [editing, setEditing] = useState<Skill | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [langTab, setLangTab] = useState<LangCode>("en");
  const [animText, setAnimText] = useState("");
  const [animError, setAnimError] = useState("");
  const [bestForText, setBestForText] = useState("");
  const [tipsText, setTipsText] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [previewStep, setPreviewStep] = useState(0);
  const editorRef = useRef<HTMLElement>(null);

  const fail = useCallback((cause: unknown, setter: (m: string) => void = setError) => {
    if (cause instanceof ApiError && cause.status === 401) setSignedOut(true);
    else setter(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Overview>("/skills");
      setOverview(data);
      setSignedOut(false);
      setUpdatedAt(Date.now());
      setError("");
    } catch (cause) {
      fail(cause);
    } finally {
      setLoading(false);
    }
  }, [fail]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  const filteredSkills = useMemo(() => {
    if (!overview) return [];
    const q = search.trim().toLowerCase();
    return overview.skills.filter((s) => {
      if (filterCat !== "all" && s.category_id !== filterCat) return false;
      if (filterStatus !== "all" && s.status !== filterStatus) return false;
      if (q && !`${s.title} ${s.slug} ${s.summary}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [overview, filterCat, filterStatus, search]);

  const categoryNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of overview?.categories || []) map.set(c.id, c.name);
    return map;
  }, [overview]);

  function openSkillEditor(skill: Skill, create: boolean) {
    const copy: Skill = JSON.parse(JSON.stringify(skill));
    setEditing(copy);
    setIsNew(create);
    setLangTab("en");
    setAnimText(JSON.stringify(copy.animation ?? DEFAULT_ANIMATION, null, 2));
    setAnimError("");
    setBestForText((copy.best_for || []).join(", "));
    setTipsText((copy.tips || []).join("\n"));
    setEditorError("");
    setPreviewStep(0);
    window.setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function updateAnimJson(raw: string) {
    setAnimText(raw);
    if (!editing) return;
    try {
      const parsed = JSON.parse(raw) as VectorAnimation;
      if (!parsed || !Array.isArray(parsed.steps) || !parsed.steps.length) {
        setAnimError("animation.steps must be a non-empty array.");
        return;
      }
      setAnimError("");
      setEditing({ ...editing, animation: parsed });
    } catch (e) {
      setAnimError(e instanceof Error ? e.message : "Invalid JSON");
    }
  }

  async function uploadMediaFile(event: ChangeEvent<HTMLInputElement>, stepIdx?: number) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editing) return;
    if (file.size > 15 * 1024 * 1024) {
      setEditorError("Choose a media file under 15 MB.");
      return;
    }
    setUploadBusy(true);
    setEditorError("");
    try {
      const res = await fetch("/api/cms/skills/media", {
        method: "POST",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: await file.arrayBuffer(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Upload failed.");
      if (typeof stepIdx === "number") {
        const steps = [...editing.steps];
        const kind = data.content_type === "image/gif" ? "gif" : "image";
        steps[stepIdx] = { ...steps[stepIdx], media_key: data.key, media_url: data.url, media_type: kind };
        setEditing({ ...editing, steps });
      } else {
        const inferred = String(data.content_type).startsWith("video/") ? "video" : data.content_type === "image/gif" ? "gif" : "image";
        setEditing({ ...editing, media_type: inferred, media_key: data.key, media_url: data.url });
      }
      setNotice("Media uploaded to R2.");
    } catch (cause) {
      fail(cause, setEditorError);
    } finally {
      setUploadBusy(false);
    }
  }

  async function autoTranslateSkill(targets: Array<Exclude<LangCode, "en">>) {
    if (!editing) return;
    setAiBusy(true);
    setEditorError("");
    try {
      const labels = Object.fromEntries(collectDiagramLabels(editing.animation).map((l) => [l, l]));
      const payload = {
        kind: "skill",
        languages: targets,
        source: {
          title: editing.title,
          summary: editing.summary,
          best_for: bestForText.split(",").map((s) => s.trim()).filter(Boolean),
          tips: tipsText.split("\n").map((s) => s.trim()).filter(Boolean),
          steps: editing.steps.map((s) => ({ title: s.title, description: s.description })),
          labels,
        },
      };
      const res = await api<{ translations: Record<string, SkillTranslation>; errors?: Record<string, string> }>("/skills/translate", "POST", payload);
      setEditing({
        ...editing,
        translations: { ...editing.translations, ...res.translations },
      });
      const errCount = Object.keys(res.errors || {}).length;
      setNotice(errCount ? "Translated available languages (some returned errors)." : "Translations generated with Workers AI.");
    } catch (cause) {
      fail(cause, setEditorError);
    } finally {
      setAiBusy(false);
    }
  }

  async function autoTranslateCategory() {
    if (!catDraft || !catDraft.name.trim()) return;
    setCatBusy(true);
    try {
      const res = await api<{ translations: Record<string, { name?: string }> }>("/skills/translate", "POST", {
        kind: "category",
        source: { name: catDraft.name },
      });
      setCatDraft({ ...catDraft, translations: { ...catDraft.translations, ...res.translations } });
      setNotice("Category name translated.");
    } catch (cause) {
      fail(cause);
    } finally {
      setCatBusy(false);
    }
  }

  async function saveSkill() {
    if (!editing) return;
    if (editing.media_type === "vector" && animError) {
      setEditorError(`Fix animation JSON before saving: ${animError}`);
      return;
    }
    setSaveBusy(true);
    setEditorError("");
    try {
      const body = {
        ...editing,
        best_for: bestForText.split(",").map((s) => s.trim()).filter(Boolean),
        tips: tipsText.split("\n").map((s) => s.trim()).filter(Boolean),
        animation: editing.media_type === "vector" ? editing.animation : null,
      };
      const saved = isNew
        ? await api<{ skill: Skill; version: string }>("/skills", "POST", body)
        : await api<{ skill: Skill; version: string }>(`/skills/${encodeURIComponent(editing.id)}`, "PUT", body);
      setNotice(`Saved "${saved.skill.title}" (catalog v${saved.version}).`);
      setEditing(null);
      await load();
    } catch (cause) {
      fail(cause, setEditorError);
    } finally {
      setSaveBusy(false);
    }
  }

  async function deleteSkill(skill: Skill) {
    if (!window.confirm(`Delete "${skill.title}"? This removes it from the app on the next sync.`)) return;
    try {
      await api(`/skills/${encodeURIComponent(skill.id)}`, "DELETE");
      setNotice(`Deleted "${skill.title}".`);
      if (editing?.id === skill.id) setEditing(null);
      await load();
    } catch (cause) {
      fail(cause);
    }
  }

  async function openSharePreview(skill: Skill) {
    try {
      const { url } = await api<{ url: string }>(`/skills/${encodeURIComponent(skill.id)}/preview-url`);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (cause) {
      fail(cause, setEditorError);
    }
  }

  async function saveCategory() {
    if (!catDraft) return;
    setCatBusy(true);
    try {
      if (catIsNew) await api("/skills/categories", "POST", catDraft);
      else await api(`/skills/categories/${encodeURIComponent(catDraft.id)}`, "PUT", catDraft);
      setNotice(`Saved category "${catDraft.name}".`);
      setCatDraft(null);
      await load();
    } catch (cause) {
      fail(cause);
    } finally {
      setCatBusy(false);
    }
  }

  async function deleteCategory(cat: Category) {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await api(`/skills/categories/${encodeURIComponent(cat.id)}`, "DELETE");
      setNotice(`Deleted category "${cat.name}".`);
      await load();
    } catch (cause) {
      fail(cause);
    }
  }

  const activeDiagramLabels = useMemo(() => {
    if (!editing || langTab === "en") return {};
    return editing.translations[langTab]?.labels || {};
  }, [editing, langTab]);

  return (
    <div className="cms-shell">
      <AdminHeader page="skills" updatedAt={updatedAt} now={now} refreshing={loading} onRefresh={() => void load()} />
      <main className="cms-main">
        {signedOut ? (
          <section className="cms-card">
            <h1>Sign in required</h1>
            <p>Your CMS session has expired. <Link href="/admin">Sign in on the Accounts page</Link>.</p>
          </section>
        ) : (
          <>
            {error && <p className="cms-error" role="alert">{error}</p>}
            {notice && <p className={styles.notice} role="status">{notice}</p>}

            <section className="cms-card">
              <div className={styles.toolbar}>
                <div>
                  <h1>Fishing skills</h1>
                  <p className={styles.mutedNote}>
                    Catalog v{overview?.version ?? "–"} · R2 media: {overview?.r2_ready ? "ready" : "not configured"} · Workers AI translate: {overview?.ai_ready ? "ready" : "unavailable"}
                  </p>
                </div>
                <div className={styles.actionsCell}>
                  <button type="button" className={styles.rowBtn} onClick={() => { setCatDraft(emptyCategory()); setCatIsNew(true); }}>+ Category</button>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => openSkillEditor(emptySkill(overview?.categories[0]?.id || "knots"), true)}
                  >+ New skill</button>
                </div>
              </div>

              {/* Categories */}
              <h2 style={{ marginBottom: 10 }}>Categories</h2>
              <div className="cms-table-wrap" style={{ marginBottom: 24 }}>
                <table className="cms-table">
                  <thead>
                    <tr><th>Order</th><th>Name</th><th>Slug</th><th>Translations</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {(overview?.categories || []).map((cat) => (
                      <tr key={cat.id}>
                        <td>{cat.sort_order}</td>
                        <td><strong>{cat.name}</strong></td>
                        <td><code>{cat.slug}</code></td>
                        <td>{Object.keys(cat.translations || {}).length} / 4</td>
                        <td className={styles.actionsCell}>
                          <button type="button" className={styles.rowBtn} onClick={() => { setCatDraft(JSON.parse(JSON.stringify(cat))); setCatIsNew(false); }}>Edit</button>
                          <button type="button" className={styles.dangerBtn} onClick={() => void deleteCategory(cat)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {catDraft && (
                <div className={styles.stepCard} style={{ marginBottom: 24 }}>
                  <div className={styles.stepHead}>
                    <h3>{catIsNew ? "New category" : `Edit category: ${catDraft.name}`}</h3>
                    <div className={styles.actionsCell}>
                      <button type="button" className={styles.rowBtn} disabled={catBusy} onClick={() => void autoTranslateCategory()}>Auto-translate</button>
                      <button type="button" className={styles.rowBtn} onClick={() => setCatDraft(null)}>Close</button>
                    </div>
                  </div>
                  <div className={styles.formGrid}>
                    <div className={styles.field}>
                      <label>Name (English)</label>
                      <input value={catDraft.name} onChange={(e) => {
                        const name = e.target.value;
                        setCatDraft({ ...catDraft, name, slug: catIsNew ? slugify(name) : catDraft.slug });
                      }} />
                    </div>
                    <div className={styles.field}>
                      <label>Slug</label>
                      <input value={catDraft.slug} onChange={(e) => setCatDraft({ ...catDraft, slug: slugify(e.target.value) })} />
                    </div>
                    <div className={styles.field}>
                      <label>Icon (knot | rig | safety)</label>
                      <input value={catDraft.icon} onChange={(e) => setCatDraft({ ...catDraft, icon: e.target.value })} />
                    </div>
                    <div className={styles.field}>
                      <label>Sort order</label>
                      <input type="number" value={catDraft.sort_order} onChange={(e) => setCatDraft({ ...catDraft, sort_order: Number(e.target.value) || 0 })} />
                    </div>
                    {LANGS.filter((l) => l.code !== "en").map((l) => (
                      <div className={styles.field} key={l.code}>
                        <label>{l.label}</label>
                        <input
                          value={catDraft.translations?.[l.code]?.name || ""}
                          onChange={(e) => setCatDraft({
                            ...catDraft,
                            translations: { ...catDraft.translations, [l.code]: { name: e.target.value } },
                          })}
                        />
                      </div>
                    ))}
                  </div>
                  <div>
                    <button type="button" className={styles.primaryBtn} disabled={catBusy} onClick={() => void saveCategory()}>
                      {catBusy ? "Saving…" : "Save category"}
                    </button>
                  </div>
                </div>
              )}

              {/* Skills filter & table */}
              <div className={styles.toolbar}>
                <h2>Skills ({filteredSkills.length})</h2>
                <div className={styles.filters}>
                  <input type="search" placeholder="Search skills…" value={search} onChange={(e) => setSearch(e.target.value)} />
                  <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
                    <option value="all">All categories</option>
                    {(overview?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                    <option value="all">All statuses</option>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="cms-table-wrap">
                <table className="cms-table">
                  <thead>
                    <tr><th>Skill</th><th>Category</th><th>Status</th><th>Media</th><th>Steps</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredSkills.map((skill) => (
                      <tr key={skill.id}>
                        <td>
                          <strong>{skill.title}</strong>
                          <div className={styles.mutedNote}><code>/s/{skill.slug}</code></div>
                        </td>
                        <td>{categoryNames.get(skill.category_id) || skill.category_id}</td>
                        <td><span className={skill.status === "published" ? styles.badgePub : styles.badgeDraft}>{skill.status}</span></td>
                        <td><span className={styles.badgeMedia}>{skill.media_type}</span></td>
                        <td>{skill.steps.length}</td>
                        <td className={styles.actionsCell}>
                          <button type="button" className={styles.rowBtn} onClick={() => openSkillEditor(skill, false)}>Edit</button>
                          <button type="button" className={styles.rowBtn} onClick={() => void openSharePreview(skill)}>Preview /s/</button>
                          {skill.status === "published" && (
                            <a
                              className={styles.rowBtn}
                              href={`/admin/notifications?category=skills&skill=${encodeURIComponent(skill.slug)}&title=${encodeURIComponent(`New guide: ${skill.title}`)}`}
                            >
                              Announce
                            </a>
                          )}
                          <button type="button" className={styles.dangerBtn} onClick={() => void deleteSkill(skill)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Skill Editor */}
            {editing && (
              <section className="cms-card" ref={editorRef}>
                <div className={styles.toolbar}>
                  <div>
                    <h2>{isNew ? "New skill" : `Edit: ${editing.title}`}</h2>
                    <p className={styles.mutedNote}>Share URL: <code>https://fishing.fishnz.space/s/{editing.slug || "…"}</code></p>
                  </div>
                  <div className={styles.actionsCell}>
                    {!isNew && <button type="button" className={styles.rowBtn} onClick={() => void openSharePreview(editing)}>Preview share page</button>}
                    <button type="button" className={styles.rowBtn} onClick={() => setEditing(null)}>Cancel</button>
                    <button type="button" className={styles.primaryBtn} disabled={saveBusy} onClick={() => void saveSkill()}>
                      {saveBusy ? "Saving…" : "Save skill"}
                    </button>
                  </div>
                </div>

                {editorError && <p className="cms-error" role="alert">{editorError}</p>}

                <div className={styles.langTabs} role="tablist" aria-label="Skill language">
                  {LANGS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      role="tab"
                      className={styles.langTab}
                      aria-selected={langTab === l.code}
                      onClick={() => setLangTab(l.code)}
                    >{l.label}</button>
                  ))}
                  {langTab !== "en" && (
                    <button
                      type="button"
                      className={styles.rowBtn}
                      disabled={aiBusy}
                      onClick={() => void autoTranslateSkill([langTab])}
                    >{aiBusy ? "Translating…" : `Auto-translate ${LANGS.find((l) => l.code === langTab)?.label}`}</button>
                  )}
                  <button
                    type="button"
                    className={styles.rowBtn}
                    disabled={aiBusy}
                    onClick={() => void autoTranslateSkill(["zh-Hans", "zh-Hant", "ko", "hi"])}
                  >{aiBusy ? "Translating…" : "Auto-translate all 4"}</button>
                </div>

                <div className={styles.split}>
                  <div>
                    {langTab === "en" ? (
                      <div className={styles.formGrid}>
                        <div className={styles.field}>
                          <label>Title</label>
                          <input value={editing.title} onChange={(e) => {
                            const title = e.target.value;
                            setEditing({ ...editing, title, slug: isNew ? slugify(title) : editing.slug });
                          }} />
                        </div>
                        <div className={styles.field}>
                          <label>Slug</label>
                          <input value={editing.slug} onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })} />
                        </div>
                        <div className={styles.field}>
                          <label>Category</label>
                          <select value={editing.category_id} onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}>
                            {(overview?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </div>
                        <div className={styles.field}>
                          <label>Status</label>
                          <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as "draft" | "published" })}>
                            <option value="draft">Draft (CMS preview only)</option>
                            <option value="published">Published (live in app &amp; /s/)</option>
                          </select>
                        </div>
                        <div className={styles.field}>
                          <label>Difficulty</label>
                          <select value={editing.difficulty} onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as Skill["difficulty"] })}>
                            <option value="beginner">Beginner</option>
                            <option value="intermediate">Intermediate</option>
                            <option value="advanced">Advanced</option>
                          </select>
                        </div>
                        <div className={styles.field}>
                          <label>Sort order</label>
                          <input type="number" value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) || 0 })} />
                        </div>
                        <div className={`${styles.field} ${styles.fullSpan}`}>
                          <label>Summary</label>
                          <textarea rows={2} value={editing.summary} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} />
                        </div>
                        <div className={styles.field}>
                          <label>Best for (comma separated)</label>
                          <input value={bestForText} onChange={(e) => setBestForText(e.target.value)} />
                        </div>
                        <div className={styles.field}>
                          <label>Visual media type</label>
                          <select value={editing.media_type} onChange={(e) => setEditing({ ...editing, media_type: e.target.value as Skill["media_type"] })}>
                            <option value="vector">Vector animation (interactive canvas)</option>
                            <option value="video">Video (MP4 / WebM)</option>
                            <option value="gif">Animated GIF</option>
                            <option value="image">Image (PNG / JPEG / WebP)</option>
                          </select>
                        </div>
                        <div className={`${styles.field} ${styles.fullSpan}`}>
                          <label>Practical tips (one per line)</label>
                          <textarea rows={3} value={tipsText} onChange={(e) => setTipsText(e.target.value)} />
                        </div>

                        {editing.media_type === "vector" ? (
                          <div className={`${styles.field} ${styles.fullSpan}`}>
                            <label>Vector animation JSON {animError && <span style={{ color: "#9b2c1f" }}>— {animError}</span>}</label>
                            <textarea className={styles.mono} rows={10} value={animText} onChange={(e) => updateAnimJson(e.target.value)} />
                          </div>
                        ) : (
                          <div className={`${styles.field} ${styles.fullSpan}`}>
                            <label>Upload video/GIF/image to R2 (max 15 MB) or paste HTTPS URL</label>
                            <div className={styles.actionsCell}>
                              <input type="file" accept="video/mp4,video/webm,image/gif,image/webp,image/png,image/jpeg" disabled={uploadBusy} onChange={(e) => void uploadMediaFile(e)} />
                            </div>
                            <input
                              placeholder="https://…"
                              value={editing.media_url || ""}
                              onChange={(e) => setEditing({ ...editing, media_key: null, media_url: e.target.value || null })}
                            />
                          </div>
                        )}

                        <div className={`${styles.field} ${styles.fullSpan}`}>
                          <div className={styles.stepHead}>
                            <span className={styles.fieldTitle}>Steps ({editing.steps.length})</span>
                            <button
                              type="button"
                              className={styles.rowBtn}
                              onClick={() => setEditing({
                                ...editing,
                                steps: [...editing.steps, { title: `Step ${editing.steps.length + 1}`, description: "", media_key: null, media_url: null, media_type: null }],
                              })}
                            >+ Add step</button>
                          </div>
                          {editing.steps.map((step, idx) => (
                            <div className={styles.stepCard} key={idx}>
                              <div className={styles.stepHead}>
                                <strong>Step {idx + 1}</strong>
                                <div className={styles.actionsCell}>
                                  {idx > 0 && <button type="button" className={styles.rowBtn} onClick={() => {
                                    const next = [...editing.steps];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    setEditing({ ...editing, steps: next });
                                  }}>Up</button>}
                                  {idx < editing.steps.length - 1 && <button type="button" className={styles.rowBtn} onClick={() => {
                                    const next = [...editing.steps];
                                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                    setEditing({ ...editing, steps: next });
                                  }}>Down</button>}
                                  {editing.steps.length > 1 && <button type="button" className={styles.dangerBtn} onClick={() => {
                                    setEditing({ ...editing, steps: editing.steps.filter((_, i) => i !== idx) });
                                  }}>Remove</button>}
                                </div>
                              </div>
                              <div className={styles.field}>
                                <label>Step title</label>
                                <input value={step.title} onChange={(e) => {
                                  const next = [...editing.steps];
                                  next[idx] = { ...step, title: e.target.value };
                                  setEditing({ ...editing, steps: next });
                                }} />
                              </div>
                              <div className={styles.field}>
                                <label>Description</label>
                                <textarea rows={2} value={step.description} onChange={(e) => {
                                  const next = [...editing.steps];
                                  next[idx] = { ...step, description: e.target.value };
                                  setEditing({ ...editing, steps: next });
                                }} />
                              </div>
                              <div className={styles.field}>
                                <label>Optional step image/GIF (R2 upload)</label>
                                <input type="file" accept="image/gif,image/webp,image/png,image/jpeg" disabled={uploadBusy} onChange={(e) => void uploadMediaFile(e, idx)} />
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {step.media_url && <img src={step.media_url} alt="" className={styles.stepThumb} />}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      /* Localized fields for zh-Hans, zh-Hant, ko, hi */
                      (() => {
                        const tr = editing.translations[langTab] || {};
                        const setTr = (patch: Partial<SkillTranslation>) => setEditing({
                          ...editing,
                          translations: { ...editing.translations, [langTab]: { ...tr, ...patch } },
                        });
                        const labelsList = collectDiagramLabels(editing.animation);
                        return (
                          <div className={styles.formGrid}>
                            <div className={`${styles.field} ${styles.fullSpan}`}>
                              <label>Translated title ({editing.title})</label>
                              <input value={tr.title || ""} onChange={(e) => setTr({ title: e.target.value })} />
                            </div>
                            <div className={`${styles.field} ${styles.fullSpan}`}>
                              <label>Translated summary</label>
                              <textarea rows={2} value={tr.summary || ""} onChange={(e) => setTr({ summary: e.target.value })} />
                            </div>
                            <div className={styles.field}>
                              <label>Best for (comma separated)</label>
                              <input
                                value={(tr.best_for || []).join(", ")}
                                onChange={(e) => setTr({ best_for: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                              />
                            </div>
                            <div className={styles.field}>
                              <label>Tips (one per line)</label>
                              <textarea
                                rows={3}
                                value={(tr.tips || []).join("\n")}
                                onChange={(e) => setTr({ tips: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })}
                              />
                            </div>
                            <div className={`${styles.field} ${styles.fullSpan}`}>
                              <span className={styles.fieldTitle}>Translated steps</span>
                              {editing.steps.map((enStep, idx) => {
                                const trSteps = [...(tr.steps || [])];
                                while (trSteps.length <= idx) trSteps.push({ title: "", description: "" });
                                return (
                                  <div className={styles.stepCard} key={idx}>
                                    <div className={styles.field}>
                                      <label>Step {idx + 1}: {enStep.title}</label>
                                      <input
                                        value={trSteps[idx]?.title || ""}
                                        onChange={(e) => {
                                          trSteps[idx] = { ...trSteps[idx], title: e.target.value };
                                          setTr({ steps: trSteps });
                                        }}
                                      />
                                    </div>
                                    <div className={styles.field}>
                                      <textarea
                                        rows={2}
                                        placeholder={enStep.description}
                                        value={trSteps[idx]?.description || ""}
                                        onChange={(e) => {
                                          trSteps[idx] = { ...trSteps[idx], description: e.target.value };
                                          setTr({ steps: trSteps });
                                        }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            {labelsList.length > 0 && (
                              <div className={`${styles.field} ${styles.fullSpan}`}>
                                <span className={styles.fieldTitle}>Diagram label translations</span>
                                {labelsList.map((lbl) => (
                                  <div className={styles.field} key={lbl}>
                                    <label>{lbl}</label>
                                    <input
                                      value={tr.labels?.[lbl] || ""}
                                      onChange={(e) => setTr({ labels: { ...(tr.labels || {}), [lbl]: e.target.value } })}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </div>

                  {/* Live Preview Column */}
                  <div>
                    <h3 style={{ marginTop: 0 }}>Live preview ({langTab})</h3>
                    {editing.media_type === "vector" && editing.animation ? (
                      <SkillCanvasPreview
                        animation={editing.animation}
                        labels={activeDiagramLabels}
                        activeStep={previewStep}
                        onStepChange={setPreviewStep}
                      />
                    ) : editing.media_type === "video" && editing.media_url ? (
                      <div className={styles.mediaFrame}><video controls playsInline src={editing.media_url} /></div>
                    ) : (editing.media_type === "gif" || editing.media_type === "image") && editing.media_url ? (
                      <div className={styles.mediaFrame}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={editing.media_url} alt={editing.title} />
                      </div>
                    ) : (
                      <p className={styles.mutedNote}>Upload or enter a media URL to preview it here.</p>
                    )}
                    <p className={styles.mutedNote} style={{ marginTop: 12 }}>
                      Changes appear in the Android and iPhone apps automatically on their next catalog check once status is <strong>Published</strong>.
                    </p>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
