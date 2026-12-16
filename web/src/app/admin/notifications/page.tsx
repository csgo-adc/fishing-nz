"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { AdminHeader, ApiError, Stat, When, api, number, readParams, useNow } from "../cms";
import styles from "./notifications.module.css";

type Readiness = { apns_ready: boolean; fcm_ready: boolean };
type Stats = {
  total_devices: number;
  ios_active: number;
  android_active: number;
  suggestion_subscribers: number;
  pending_pushes: number;
};
type Campaign = {
  id: string;
  kind: string;
  category: "rules" | "skills" | "announcement" | "suggestion";
  title_en: string;
  body_en: string;
  action_type: string;
  action_target: string;
  delivery_mode: string;
  status: string;
  scheduled_for: string | null;
  targeted_count: number;
  sent_count: number;
  failed_count: number;
  opened_count: number;
  created_at: string;
  sent_at: string | null;
};
type SuggestionRules = {
  enabled: boolean;
  min_comfort_grade: number;
  lookahead_min_hours: number;
  lookahead_max_hours: number;
  cooldown_days: number;
  weekend_outlook_enabled: boolean;
  quiet_start_hour_nz: number;
  quiet_end_hour_nz: number;
};
type Overview = {
  readiness: Readiness;
  stats: Stats;
  campaigns: Campaign[];
  suggestion_rules: SuggestionRules;
  last_run: { at?: string; day_nz?: string; evaluated?: number; queued?: number; skipped_no_plan?: number } | null;
};
type SkillOption = { id: string; slug: string; title: string; status: string };

const RULES_AREAS = [
  { id: "auckland-kermadec", name: "Auckland / Kermadec" },
  { id: "central", name: "Central" },
  { id: "challenger", name: "Challenger" },
  { id: "south-east", name: "South-East" },
  { id: "southland", name: "Southland" },
  { id: "kaikoura", name: "Kaikōura" },
  { id: "chatham-rise", name: "Chatham Rise" },
  { id: "fiordland", name: "Fiordland" },
];

const EXTRA_LANGS = [
  { code: "zh-Hans", label: "简体中文 (zh-Hans)" },
  { code: "zh-Hant", label: "繁體中文 (zh-Hant)" },
  { code: "ko", label: "한국어 (ko)" },
  { code: "hi", label: "हिन्दी (hi)" },
];

export default function NotificationsPage() {
  const now = useNow();
  const [tab, setTab] = useState<"compose" | "history" | "rules">("compose");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [skills, setSkills] = useState<SkillOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  // Compose state
  const [category, setCategory] = useState<"rules" | "skills" | "announcement">("announcement");
  const [deliveryMode, setDeliveryMode] = useState<"push_and_inbox" | "inbox_only" | "push_only">("push_and_inbox");
  const [titleEn, setTitleEn] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [showTranslations, setShowTranslations] = useState(false);
  const [translations, setTranslations] = useState<Record<string, { title: string; body: string }>>({});
  const [actionType, setActionType] = useState<"none" | "rules" | "skill" | "tide" | "trips" | "window">("none");
  const [actionTarget, setActionTarget] = useState("");
  const [audPlatform, setAudPlatform] = useState<"all" | "ios" | "android">("all");
  const [audArea, setAudArea] = useState("");
  const [audLang, setAudLang] = useState("");
  const [audVersion, setAudVersion] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [testRecipient, setTestRecipient] = useState("");
  const [estimate, setEstimate] = useState<{ estimated_devices: number; estimated_pushable: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dispatchProgress, setDispatchProgress] = useState<{ sent: number; targeted: number; remaining: number } | null>(null);

  // Suggestion rules state
  const [rulesDraft, setRulesDraft] = useState<SuggestionRules | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Overview>("/notifications");
      setOverview(data);
      setRulesDraft(data.suggestion_rules);
      setSignedOut(false);
      setUpdatedAt(Date.now());
      setError("");
      api<{ skills?: SkillOption[] }>("/skills").then((res) => {
        if (Array.isArray(res.skills)) setSkills(res.skills.filter((s) => s.status === "published"));
      }).catch(() => {});
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) setSignedOut(true);
      else setError(cause instanceof Error ? cause.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  // Apply 1-click prefill query params from Rules or Skills CMS pages.
  useEffect(() => {
    queueMicrotask(() => {
      const params = readParams();
      const qCat = params.get("category");
      const qArea = params.get("area");
      const qSkill = params.get("skill");
      const qTitle = params.get("title");
      const qBody = params.get("body");
      if (qCat === "rules" || qCat === "skills" || qCat === "announcement") setCategory(qCat);
      if (qArea) {
        setAudArea(qArea);
        setActionType("rules");
        setActionTarget(qArea);
      }
      if (qSkill) {
        setActionType("skill");
        setActionTarget(`https://fishing.fishnz.space/s/${qSkill}`);
      }
      if (qTitle) setTitleEn(qTitle);
      if (qBody) setBodyEn(qBody);
    });
  }, []);

  const refreshEstimate = useCallback(async () => {
    try {
      const res = await api<{ estimated_devices: number; estimated_pushable: number }>("/notifications/estimate", "POST", {
        category,
        delivery_mode: deliveryMode,
        audience: { platform: audPlatform, rules_area: audArea, language: audLang, app_version: audVersion },
      });
      setEstimate(res);
    } catch {
      setEstimate(null);
    }
  }, [category, deliveryMode, audPlatform, audArea, audLang, audVersion]);

  useEffect(() => {
    if (!signedOut && overview) queueMicrotask(() => void refreshEstimate());
  }, [signedOut, overview, refreshEstimate]);

  async function signOut() {
    await api("/session", "DELETE").catch(() => {});
    setSignedOut(true);
  }

  async function runChunkedDispatch(campaignId: string, targeted: number) {
    let remaining = targeted;
    let totalSent = 0;
    setDispatchProgress({ sent: 0, targeted, remaining });
    while (remaining > 0) {
      const step = await api<{ attempted: number; sent: number; failed: number; remaining: number; campaign?: Campaign }>(
        `/notifications/campaigns/${encodeURIComponent(campaignId)}/dispatch`,
        "POST"
      );
      totalSent += step.sent;
      remaining = step.remaining;
      setDispatchProgress({ sent: totalSent, targeted, remaining });
      if (step.attempted === 0 && remaining === 0) break;
      if (step.attempted === 0 && remaining > 0) break;
    }
  }

  async function submitCampaign(mode: "send_now" | "schedule" | "test") {
    if (!titleEn.trim() || !bodyEn.trim()) {
      setError("Enter both an English title and message body.");
      return;
    }
    if (mode === "schedule" && !scheduledFor) {
      setError("Choose a date and time to schedule this notification.");
      return;
    }
    if (mode === "test" && !testRecipient.trim()) {
      setError("Enter a test account email or device UUID.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    setDispatchProgress(null);

    try {
      const created = await api<{ campaign: Campaign; targeted: number }>("/notifications/campaigns", "POST", {
        category,
        title_en: titleEn.trim(),
        body_en: bodyEn.trim(),
        translations,
        action_type: actionType,
        action_target: actionTarget.trim(),
        delivery_mode: deliveryMode,
        audience: { platform: audPlatform, rules_area: audArea, language: audLang, app_version: audVersion },
        mode: mode === "test" ? "draft" : mode,
        scheduled_for: mode === "schedule" ? new Date(scheduledFor).toISOString() : undefined,
      });

      if (mode === "test") {
        const recipient = testRecipient.trim();
        const isUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(recipient);
        const res = await api<{ platform: string; push: { ok: boolean; error?: string } }>(
          `/notifications/campaigns/${encodeURIComponent(created.campaign.id)}/test`,
          "POST",
          isUuid ? { device_id: recipient } : { email: recipient }
        );
        setNotice(`Test added to inbox (${res.platform}). Push status: ${res.push.ok ? "delivered" : res.push.error || "not sent"}.`);
      } else if (mode === "schedule") {
        setNotice("Notification scheduled. The background cron will deliver it at the scheduled time.");
      } else {
        if (deliveryMode !== "inbox_only" && created.targeted > 0) {
          await runChunkedDispatch(created.campaign.id, created.targeted);
        }
        setNotice(`Notification processed for ${number(created.targeted)} device(s).`);
      }
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) setSignedOut(true);
      else setError(cause instanceof Error ? cause.message : "Could not send notification.");
    } finally {
      setBusy(false);
    }
  }

  async function resumeDispatch(campaign: Campaign) {
    setBusy(true);
    setError("");
    try {
      await runChunkedDispatch(campaign.id, campaign.targeted_count);
      setNotice(`Dispatched pending deliveries for "${campaign.title_en}".`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dispatch failed.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelCampaign(id: string) {
    setBusy(true);
    try {
      await api(`/notifications/campaigns/${encodeURIComponent(id)}/cancel`, "POST");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function deleteCampaign(id: string) {
    setBusy(true);
    try {
      await api(`/notifications/campaigns/${encodeURIComponent(id)}`, "DELETE");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveRules(event: FormEvent) {
    event.preventDefault();
    if (!rulesDraft) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api<{ suggestion_rules: SuggestionRules }>("/notifications/rules", "PUT", rulesDraft);
      setRulesDraft(res.suggestion_rules);
      setNotice("Saved background fishing window suggestion rules.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save rules.");
    } finally {
      setBusy(false);
    }
  }

  async function runSuggestionsNow() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api<{
        refresh: { spots_checked: number; spots_fetched: number };
        evaluation: { evaluated: number; queued: number };
        dispatch: { sent: number; failed: number };
      }>("/notifications/run-suggestions", "POST");
      setNotice(
        `Suggestion cycle ran: ${res.refresh.spots_checked} active spot(s), ${res.refresh.spots_fetched} refreshed, ` +
        `${res.evaluation.evaluated} user(s) evaluated, ${res.evaluation.queued} suggestion(s) queued, ${res.dispatch.sent} push(es) sent.`
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not run suggestion cycle.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cms-page">
      <AdminHeader
        page="notifications"
        updatedAt={updatedAt}
        now={now}
        refreshing={loading}
        onRefresh={signedOut ? undefined : () => void load()}
        onSignOut={signedOut ? undefined : () => void signOut()}
      />

      <main className="cms-main">
        <div className="cms-title-row">
          <div>
            <h1>Notifications &amp; Window Alerts</h1>
            <p className="cms-subtitle">Send targeted push &amp; inbox messages to anglers, and manage automatic backend fishing window suggestions.</p>
          </div>
        </div>

        {signedOut && (
          <section className="cms-card">
            <p>Your CMS session has ended. <Link href="/admin">Sign in on Accounts</Link>.</p>
          </section>
        )}

        {error && <p className="cms-error" role="alert">{error}</p>}
        {notice && <p className={styles.notice} role="status">{notice}</p>}

        {overview && !signedOut && (
          <>
            <div className={styles.readinessRow}>
              <span className={overview.readiness.apns_ready ? styles.badgeReady : styles.badgeMissing}>
                iOS APNs: {overview.readiness.apns_ready ? "Configured" : "Not configured (Inbox still works)"}
              </span>
              <span className={overview.readiness.fcm_ready ? styles.badgeReady : styles.badgeMissing}>
                Android FCM: {overview.readiness.fcm_ready ? "Configured" : "Not configured (Inbox still works)"}
              </span>
            </div>

            <section className="cms-stats" aria-label="Notification metrics">
              <Stat title="Registered devices" value={overview.stats.total_devices} detail="All installs synced" />
              <Stat title="Active iOS push" value={overview.stats.ios_active} detail="Valid APNs tokens" />
              <Stat title="Active Android push" value={overview.stats.android_active} detail="Valid FCM tokens" />
              <Stat title="Window subscribers" value={overview.stats.suggestion_subscribers} detail="Opted in with saved plan" />
              <Stat title="Pending queue" value={overview.stats.pending_pushes} detail="Waiting for dispatch" />
            </section>

            <div className={styles.tabs} role="tablist" aria-label="Notification views">
              <button type="button" role="tab" className={styles.tab} aria-selected={tab === "compose"} onClick={() => setTab("compose")}>Compose &amp; Send</button>
              <button type="button" role="tab" className={styles.tab} aria-selected={tab === "history"} onClick={() => setTab("history")}>History ({overview.campaigns.length})</button>
              <button type="button" role="tab" className={styles.tab} aria-selected={tab === "rules"} onClick={() => setTab("rules")}>Auto Window Rules</button>
            </div>

            {tab === "compose" && (
              <section className="cms-card">
                <div className="cms-section-heading">
                  <div>
                    <h2>Send a message to users</h2>
                    <p>Messages arrive in the in-app inbox and, where enabled, as iOS/Android push notifications.</p>
                  </div>
                </div>

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label htmlFor="notif-cat">Category</label>
                    <select id="notif-cat" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                      <option value="announcement">Announcement / Weather</option>
                      <option value="rules">Fishing rules &amp; safety</option>
                      <option value="skills">New fishing skill guide</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="notif-delivery">Delivery</label>
                    <select id="notif-delivery" value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value as typeof deliveryMode)}>
                      <option value="push_and_inbox">Push + In-app Inbox</option>
                      <option value="inbox_only">In-app Inbox only (silent)</option>
                      <option value="push_only">Push notification only</option>
                    </select>
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor="notif-title">Title (English)</label>
                  <input id="notif-title" maxLength={120} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="e.g. Auckland rules updated or Calm weekend forecast" />
                </div>

                <div className={styles.field}>
                  <label htmlFor="notif-body">Message (English)</label>
                  <textarea id="notif-body" rows={3} maxLength={500} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} placeholder="Keep it concise so it fits cleanly on a phone lock screen." />
                </div>

                <button type="button" className={styles.secondaryBtn} onClick={() => setShowTranslations(!showTranslations)}>
                  {showTranslations ? "Hide translations" : "Optional translations (zh-Hans, zh-Hant, ko, hi)"}
                </button>

                {showTranslations && (
                  <div className={styles.langGrid}>
                    {EXTRA_LANGS.map((lang) => (
                      <div key={lang.code} className={styles.langCard}>
                        <h4>{lang.label}</h4>
                        <div className={styles.field}>
                          <input
                            placeholder={`Title in ${lang.code} (defaults to English)`}
                            value={translations[lang.code]?.title ?? ""}
                            onChange={(e) => setTranslations({ ...translations, [lang.code]: { title: e.target.value, body: translations[lang.code]?.body ?? "" } })}
                          />
                        </div>
                        <div className={styles.field}>
                          <textarea
                            rows={2}
                            placeholder={`Body in ${lang.code} (defaults to English)`}
                            value={translations[lang.code]?.body ?? ""}
                            onChange={(e) => setTranslations({ ...translations, [lang.code]: { title: translations[lang.code]?.title ?? "", body: e.target.value } })}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h3 style={{ marginTop: 18 }}>Tap destination &amp; audience</h3>
                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label htmlFor="notif-action">Open screen on tap</label>
                    <select id="notif-action" value={actionType} onChange={(e) => { setActionType(e.target.value as typeof actionType); setActionTarget(""); }}>
                      <option value="none">Inbox / Home</option>
                      <option value="rules">Fishing rules area</option>
                      <option value="skill">Fishing skill guide</option>
                      <option value="tide">Tide tab</option>
                      <option value="trips">Trips tab</option>
                      <option value="window">Shared window link (/w/...)</option>
                    </select>
                  </div>

                  {actionType === "rules" && (
                    <div className={styles.field}>
                      <label htmlFor="notif-action-area">Rules area</label>
                      <select id="notif-action-area" value={actionTarget} onChange={(e) => setActionTarget(e.target.value)}>
                        <option value="">Any / user’s rules area</option>
                        {RULES_AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </div>
                  )}

                  {actionType === "skill" && (
                    <div className={styles.field}>
                      <label htmlFor="notif-action-skill">Skill guide</label>
                      <select id="notif-action-skill" value={actionTarget} onChange={(e) => setActionTarget(e.target.value)}>
                        <option value="">Choose a published skill…</option>
                        {skills.map((s) => (
                          <option key={s.id} value={`https://fishing.fishnz.space/s/${s.slug}`}>{s.title} (/s/{s.slug})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {actionType === "window" && (
                    <div className={styles.field}>
                      <label htmlFor="notif-action-url">Shared window URL</label>
                      <input id="notif-action-url" value={actionTarget} onChange={(e) => setActionTarget(e.target.value)} placeholder="https://fishing.fishnz.space/w/..." />
                    </div>
                  )}
                </div>

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label htmlFor="aud-platform">Platform</label>
                    <select id="aud-platform" value={audPlatform} onChange={(e) => setAudPlatform(e.target.value as typeof audPlatform)}>
                      <option value="all">All platforms</option>
                      <option value="ios">iOS only</option>
                      <option value="android">Android only</option>
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="aud-area">Rules area</label>
                    <select id="aud-area" value={audArea} onChange={(e) => setAudArea(e.target.value)}>
                      <option value="">All regions</option>
                      {RULES_AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="aud-lang">Language</label>
                    <select id="aud-lang" value={audLang} onChange={(e) => setAudLang(e.target.value)}>
                      <option value="">All languages</option>
                      <option value="en">English (en)</option>
                      {EXTRA_LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="aud-ver">App version (optional)</label>
                    <input id="aud-ver" value={audVersion} onChange={(e) => setAudVersion(e.target.value)} placeholder="e.g. 1.0.86" />
                  </div>
                </div>

                {estimate && (
                  <div className={styles.estimateBox}>
                    Estimated audience: <strong>{number(estimate.estimated_devices)}</strong> device(s) ({number(estimate.estimated_pushable)} pushable)
                  </div>
                )}

                <div className={styles.formGrid} style={{ marginTop: 14 }}>
                  <div className={styles.field}>
                    <label htmlFor="test-recipient">Send test to email or device UUID</label>
                    <input id="test-recipient" value={testRecipient} onChange={(e) => setTestRecipient(e.target.value)} placeholder="you@example.com or device UUID" />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="schedule-at">Schedule for later (local time, optional)</label>
                    <input id="schedule-at" type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
                  </div>
                </div>

                <div className={styles.actionsRow}>
                  <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={() => void submitCampaign("test")}>Send test</button>
                  <button type="button" className={styles.primaryBtn} disabled={busy} onClick={() => void submitCampaign("send_now")}>
                    {busy ? "Sending…" : "Send now"}
                  </button>
                  <button type="button" className={styles.secondaryBtn} disabled={busy || !scheduledFor} onClick={() => void submitCampaign("schedule")}>
                    Schedule
                  </button>
                </div>

                {dispatchProgress && (
                  <div>
                    <div className={styles.progressWrap}>
                      <div
                        className={styles.progressBar}
                        style={{ width: `${dispatchProgress.targeted > 0 ? Math.min(100, Math.round(((dispatchProgress.targeted - dispatchProgress.remaining) / dispatchProgress.targeted) * 100)) : 100}%` }}
                      />
                    </div>
                    <p className={styles.muted}>
                      Dispatched {number(dispatchProgress.sent)} · Remaining {number(dispatchProgress.remaining)} of {number(dispatchProgress.targeted)}
                    </p>
                  </div>
                )}
              </section>
            )}

            {tab === "history" && (
              <section className="cms-card">
                <div className="cms-section-heading"><h2>Campaign history</h2></div>
                {overview.campaigns.length === 0 ? (
                  <p className="empty-state">No notifications sent from the CMS yet.</p>
                ) : (
                  <div className="cms-table-wrap">
                    <table>
                      <thead>
                        <tr><th>Title</th><th>Category</th><th>Status</th><th>Sent / Target</th><th>Opened</th><th>When</th><th /></tr>
                      </thead>
                      <tbody>
                        {overview.campaigns.map((c) => {
                          const openRate = c.targeted_count > 0 ? Math.round((c.opened_count / c.targeted_count) * 100) : 0;
                          return (
                            <tr key={c.id}>
                              <td>
                                <strong>{c.title_en}</strong>
                                <div className={styles.muted}>{c.body_en.slice(0, 90)}{c.body_en.length > 90 ? "…" : ""}</div>
                              </td>
                              <td>{c.category}</td>
                              <td><span className={styles.badgeStatus}>{c.status}</span></td>
                              <td>{number(c.sent_count)} / {number(c.targeted_count)}{c.failed_count > 0 ? ` (${number(c.failed_count)} failed)` : ""}</td>
                              <td>{number(c.opened_count)} ({openRate}%)</td>
                              <td><When value={c.sent_at ?? c.scheduled_for ?? c.created_at} now={now} /></td>
                              <td>
                                <div className={styles.actionsRow} style={{ marginTop: 0 }}>
                                  {c.status === "sending" && (
                                    <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={() => void resumeDispatch(c)}>Resume</button>
                                  )}
                                  {(c.status === "draft" || c.status === "scheduled") && (
                                    <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={() => void cancelCampaign(c.id)}>Cancel</button>
                                  )}
                                  <button type="button" className={styles.dangerBtn} disabled={busy} onClick={() => void deleteCampaign(c.id)}>Delete</button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {tab === "rules" && rulesDraft && (
              <section className="cms-card">
                <div className="cms-section-heading">
                  <div>
                    <h2>Backend fishing window suggestion rules</h2>
                    <p>Runs on Cloudflare Worker crons only for users who saved a fishing plan and enabled suggestions.</p>
                  </div>
                  <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={() => void runSuggestionsNow()}>
                    {busy ? "Running…" : "Run cycle now"}
                  </button>
                </div>

                <form onSubmit={(e) => void saveRules(e)}>
                  <p>
                    <label className={styles.toggle}>
                      <input type="checkbox" checked={rulesDraft.enabled} onChange={(e) => setRulesDraft({ ...rulesDraft, enabled: e.target.checked })} />
                      Enable automatic backend window suggestions
                    </label>
                  </p>
                  <p>
                    <label className={styles.toggle}>
                      <input
                        type="checkbox"
                        checked={rulesDraft.weekend_outlook_enabled}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, weekend_outlook_enabled: e.target.checked })}
                      />
                      Thursday evening Weekend Outlook digest (Sat–Sun)
                    </label>
                  </p>

                  <div className={styles.formGrid}>
                    <div className={styles.field}>
                      <label htmlFor="rule-grade">Minimum window quality</label>
                      <select
                        id="rule-grade"
                        value={rulesDraft.min_comfort_grade}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, min_comfort_grade: Number(e.target.value) })}
                      >
                        <option value={0}>Comfortable / Great only (Grade 0)</option>
                        <option value={1}>Okay or better (Grade 0–1)</option>
                      </select>
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="rule-cooldown">Cooldown per device (days)</label>
                      <input
                        id="rule-cooldown"
                        type="number"
                        min={1}
                        max={14}
                        value={rulesDraft.cooldown_days}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, cooldown_days: Number(e.target.value) })}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="rule-min-h">Min lookahead (hours)</label>
                      <input
                        id="rule-min-h"
                        type="number"
                        min={1}
                        max={48}
                        value={rulesDraft.lookahead_min_hours}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, lookahead_min_hours: Number(e.target.value) })}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="rule-max-h">Max lookahead (hours)</label>
                      <input
                        id="rule-max-h"
                        type="number"
                        min={12}
                        max={96}
                        value={rulesDraft.lookahead_max_hours}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, lookahead_max_hours: Number(e.target.value) })}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="rule-quiet-start">Quiet hours start (NZ hour 0–23)</label>
                      <input
                        id="rule-quiet-start"
                        type="number"
                        min={0}
                        max={23}
                        value={rulesDraft.quiet_start_hour_nz}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, quiet_start_hour_nz: Number(e.target.value) })}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="rule-quiet-end">Quiet hours end (NZ hour 0–23)</label>
                      <input
                        id="rule-quiet-end"
                        type="number"
                        min={0}
                        max={23}
                        value={rulesDraft.quiet_end_hour_nz}
                        onChange={(e) => setRulesDraft({ ...rulesDraft, quiet_end_hour_nz: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className={styles.actionsRow}>
                    <button type="submit" className={styles.primaryBtn} disabled={busy}>Save rules</button>
                  </div>
                </form>

                {overview.last_run && (
                  <p className={styles.muted} style={{ marginTop: 14 }}>
                    Last run: {overview.last_run.at ? <When value={overview.last_run.at} now={now} /> : "—"} · Evaluated {number(overview.last_run.evaluated)} · Queued {number(overview.last_run.queued)} · Skipped (no saved plan) {number(overview.last_run.skipped_no_plan)}
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
