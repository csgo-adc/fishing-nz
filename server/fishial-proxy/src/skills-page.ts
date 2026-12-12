import { escapeHtml } from "./privacy";
import type { ShareConfig } from "./share-page";

export type SkillCategoryView = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  sort_order: number;
  translations: Record<string, { name?: string }>;
};

export type SkillStepView = {
  title: string;
  description: string;
  media_key?: string | null;
  media_url?: string | null;
  media_type?: string | null;
};

export type SkillVectorAnimation = {
  viewBox?: [number, number];
  steps: Array<{ duration?: number; shapes: Array<Record<string, unknown>> }>;
};

export type SkillTranslationEntry = {
  title?: string;
  summary?: string;
  best_for?: string[];
  tips?: string[];
  steps?: Array<{ title?: string; description?: string }>;
  labels?: Record<string, string>;
};

export type SkillView = {
  id: string;
  slug: string;
  category_id: string;
  status: "draft" | "published";
  sort_order: number;
  title: string;
  summary: string;
  difficulty: string;
  best_for: string[];
  tips: string[];
  media_type: "vector" | "video" | "gif" | "image";
  media_key?: string | null;
  media_url?: string | null;
  animation: SkillVectorAnimation | null;
  steps: SkillStepView[];
  translations: Record<string, SkillTranslationEntry>;
};

const IOS_BUNDLE_SCHEME = "nz.fishingnz.catchcheck";
const ANDROID_PACKAGE = "nz.fishingnz.app";
const SUPPORTED_LANGS = ["en", "zh-Hans", "zh-Hant", "ko", "hi"] as const;
type Lang = (typeof SUPPORTED_LANGS)[number];

const LANG_LABELS: Record<Lang, string> = {
  en: "EN",
  "zh-Hans": "简体",
  "zh-Hant": "繁體",
  ko: "한국어",
  hi: "हिन्दी",
};

const UI_STRINGS: Record<Lang, {
  kicker: string;
  draftBanner: string;
  stepsHeading: string;
  tipsHeading: string;
  bestForHeading: string;
  openInApp: string;
  alreadyInstalled: string;
  openAppShort: string;
  downloadIos: string;
  downloadAndroid: string;
  copyLink: string;
  notInstalled: string;
  ctaTitle: string;
  ctaLead: string;
  play: string;
  pause: string;
  prev: string;
  next: string;
  speed: string;
  stepOf: string;
  difficulty: Record<string, string>;
}> = {
  en: {
    kicker: "Fishing skill",
    draftBanner: "Draft preview — not yet published to the app.",
    stepsHeading: "Steps",
    tipsHeading: "Practical tips",
    bestForHeading: "Best for",
    openInApp: "Open in the app",
    alreadyInstalled: "Already installed",
    openAppShort: "Open in app",
    downloadIos: "Download for iPhone",
    downloadAndroid: "Download for Android",
    copyLink: "Copy link",
    notInstalled: "Nothing opened? The app may not be installed yet.",
    ctaTitle: "Practice with Fishdays - NZ",
    ctaLead: "Save your favourite knots and rigs offline, check tides and fishing windows, and read local NZ fishing rules.",
    play: "Play",
    pause: "Pause",
    prev: "Prev",
    next: "Next",
    speed: "Speed",
    stepOf: "Step {0} of {1}",
    difficulty: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
  },
  "zh-Hans": {
    kicker: "钓鱼技巧",
    draftBanner: "草稿预览 — 尚未正式发布到应用。",
    stepsHeading: "步骤图解",
    tipsHeading: "实用贴士",
    bestForHeading: "适用场景",
    openInApp: "在应用中打开",
    alreadyInstalled: "已安装应用",
    openAppShort: "打开应用",
    downloadIos: "下载 iPhone 版",
    downloadAndroid: "下载 Android 版",
    copyLink: "复制链接",
    notInstalled: "没有跳转？可能尚未安装应用。",
    ctaTitle: "在 Fishdays - NZ 中练习",
    ctaLead: "离线收藏常用鱼结与钓组，查询新西兰潮汐、最佳出钓窗口与渔业法规。",
    play: "播放",
    pause: "暂停",
    prev: "上一步",
    next: "下一步",
    speed: "倍速",
    stepOf: "第 {0} / {1} 步",
    difficulty: { beginner: "入门", intermediate: "进阶", advanced: "高级" },
  },
  "zh-Hant": {
    kicker: "釣魚技巧",
    draftBanner: "草稿預覽 — 尚未正式發佈到應用。",
    stepsHeading: "步驟圖解",
    tipsHeading: "實用貼士",
    bestForHeading: "適用場景",
    openInApp: "在應用中打開",
    alreadyInstalled: "已安裝應用",
    openAppShort: "打開應用",
    downloadIos: "下載 iPhone 版",
    downloadAndroid: "下載 Android 版",
    copyLink: "複製連結",
    notInstalled: "沒有跳轉？可能尚未安裝應用。",
    ctaTitle: "在 Fishdays - NZ 中練習",
    ctaLead: "離線收藏常用魚結與釣組，查詢紐西蘭潮汐、最佳出釣窗口與漁業法規。",
    play: "播放",
    pause: "暫停",
    prev: "上一步",
    next: "下一步",
    speed: "倍速",
    stepOf: "第 {0} / {1} 步",
    difficulty: { beginner: "入門", intermediate: "進階", advanced: "高級" },
  },
  ko: {
    kicker: "낚시 기술",
    draftBanner: "초안 미리보기 — 아직 앱에 게시되지 않았습니다.",
    stepsHeading: "단계별 안내",
    tipsHeading: "실전 팁",
    bestForHeading: "추천 용도",
    openInApp: "앱에서 열기",
    alreadyInstalled: "이미 설치됨",
    openAppShort: "앱에서 열기",
    downloadIos: "iPhone용 다운로드",
    downloadAndroid: "Android용 다운로드",
    copyLink: "링크 복사",
    notInstalled: "열리지 않나요? 앱이 아직 설치되지 않았을 수 있습니다.",
    ctaTitle: "Fishdays - NZ에서 활용하기",
    ctaLead: "자주 쓰는 매듭과 채비를 오프라인으로 저장하고, 뉴질랜드 물때·낚시 시간·어업 규정을 확인하세요.",
    play: "재생",
    pause: "일시정지",
    prev: "이전",
    next: "다음",
    speed: "속도",
    stepOf: "{0} / {1} 단계",
    difficulty: { beginner: "초급", intermediate: "중급", advanced: "고급" },
  },
  hi: {
    kicker: "मछली पकड़ने के कौशल",
    draftBanner: "ड्राफ्ट पूर्वावलोकन — अभी ऐप में प्रकाशित नहीं हुआ है।",
    stepsHeading: "चरण-दर-चरण",
    tipsHeading: "उपयोगी सुझाव",
    bestForHeading: "किसके लिए उपयुक्त",
    openInApp: "ऐप में खोलें",
    alreadyInstalled: "पहले से इंस्टॉल है",
    openAppShort: "ऐप में खोलें",
    downloadIos: "iPhone के लिए डाउनलोड",
    downloadAndroid: "Android के लिए डाउनलोड",
    copyLink: "लिंक कॉपी करें",
    notInstalled: "ऐप नहीं खुला? हो सकता है यह अभी इंस्टॉल न हो।",
    ctaTitle: "Fishdays - NZ के साथ अभ्यास करें",
    ctaLead: "पसंदीदा गाँठें और रिग्स ऑफ़लाइन सहेजें, ज्वार और फिशिंग विंडो देखें, और NZ नियम जानें।",
    play: "चलाएँ",
    pause: "रोकें",
    prev: "पिछला",
    next: "अगला",
    speed: "गति",
    stepOf: "चरण {0} / {1}",
    difficulty: { beginner: "शुरुआती", intermediate: "मध्यम", advanced: "उन्नत" },
  },
};

// Static browser script (hashed by SHA-256 for strict CSP). Dynamic data comes from #skill-data JSON.
const PAGE_SCRIPT = `(function () {
  var root = document.documentElement, body = document.body, ua = navigator.userAgent || "";
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  root.setAttribute("data-platform", ios ? "ios" : android ? "android" : "desktop");
  var wechat = /MicroMessenger/i.test(ua);
  if (wechat || /FBAN|FBAV|Instagram|Line\\/|Snapchat|TikTok|musical_ly|Twitter/i.test(ua)) {
    var hint = document.getElementById("hint");
    if (hint) hint.hidden = false;
    var zh = document.getElementById("hint-zh");
    if (zh && wechat) zh.hidden = false;
  }
  var missing = document.getElementById("not-installed");
  Array.prototype.forEach.call(document.querySelectorAll("[data-open-app]"), function (button) {
    button.addEventListener("click", function (event) {
      event.preventDefault();
      var target = body.getAttribute(ios ? "data-open-ios" : "data-open-android");
      if (!target) return;
      window.location.href = target;
      if (ios && missing) setTimeout(function () { if (!document.hidden) missing.hidden = false; }, 1500);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[aria-disabled=true]"), function (link) {
    link.addEventListener("click", function (event) { event.preventDefault(); });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy-link]"), function (button) {
    var label = button.textContent;
    button.addEventListener("click", function () {
      var done = function () { button.textContent = "Link copied"; setTimeout(function () { button.textContent = label; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(window.location.href).then(done, function () {}); return; }
      var field = document.createElement("textarea");
      field.value = window.location.href; field.setAttribute("readonly", ""); field.style.position = "fixed"; field.style.opacity = "0";
      document.body.appendChild(field); field.select();
      try { if (document.execCommand("copy")) done(); } catch (e) {}
      document.body.removeChild(field);
    });
  });

  var dataEl = document.getElementById("skill-data");
  var canvas = document.getElementById("skill-canvas");
  if (!dataEl || !canvas) return;
  var payload;
  try { payload = JSON.parse(dataEl.textContent || "{}"); } catch (e) { return; }
  var anim = payload.animation;
  if (!anim || !Array.isArray(anim.steps) || !anim.steps.length) return;

  var ctx = canvas.getContext("2d");
  if (!ctx) return;
  var stepIdx = 0, playing = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches), speed = 1;
  var elapsed = playing ? 0 : 10, lastTime = 0;
  var labelsMap = payload.labels || {};
  var stepTemplate = payload.stepTemplate || "Step {0} of {1}";
  var playLabel = payload.playLabel || "Play", pauseLabel = payload.pauseLabel || "Pause";

  var playBtn = document.getElementById("btn-play");
  var prevBtn = document.getElementById("btn-prev");
  var nextBtn = document.getElementById("btn-next");
  var speedBtn = document.getElementById("btn-speed");
  var stepLabel = document.getElementById("step-indicator");
  var dotsWrap = document.getElementById("step-dots");
  var stepCards = Array.prototype.slice.call(document.querySelectorAll("[data-step-index]"));

  function palette() {
    var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return dark ? {
      bg: "#1e2a40", line: "#8bb2ff", tag: "#f59d70", leader: "#4fd1b5", metal: "#9fb0c8",
      accent: "#7fd39a", danger: "#ff8a7a", muted: "#93a4be", text: "#eaf1fc"
    } : {
      bg: "#f3f6fd", line: "#315de0", tag: "#dc5a2c", leader: "#0e8a74", metal: "#5c6c84",
      accent: "#288848", danger: "#c93b2b", muted: "#6c7b93", text: "#172235"
    };
  }
  function roleColor(name, pal) { return pal[name] || pal.line; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function subProgress(shape, u) {
    var animKind = shape.animate || "none";
    if (animKind === "none") return 1;
    var delay = typeof shape.delay === "number" ? shape.delay : 0;
    var span = typeof shape.span === "number" && shape.span > 0.05 ? shape.span : 0.7;
    return clamp01((u - delay) / span);
  }
  function samplePoints(pts, smooth, closed) {
    if (!pts || pts.length < 2) return pts || [];
    if (!smooth || pts.length < 3) return pts;
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = pts[i], p1 = pts[i + 1];
      var mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
      var prev = out[out.length - 1];
      for (var s = 1; s <= 6; s++) {
        var t = s / 6, it = 1 - t;
        out.push([it * it * prev[0] + 2 * it * t * p0[0] + t * t * mx, it * it * prev[1] + 2 * it * t * p0[1] + t * t * my]);
      }
    }
    out.push(pts[pts.length - 1]);
    if (closed) out.push(pts[0]);
    return out;
  }
  function partialPolyline(pts, frac) {
    if (frac >= 0.999 || pts.length < 2) return pts;
    if (frac <= 0.001) return [pts[0]];
    var lens = [0], total = 0;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
      total += Math.hypot(dx, dy); lens.push(total);
    }
    if (total <= 0) return pts;
    var target = total * frac, out = [pts[0]];
    for (var j = 1; j < pts.length; j++) {
      if (lens[j] <= target) { out.push(pts[j]); continue; }
      var segLen = lens[j] - lens[j - 1];
      var t = segLen > 0 ? (target - lens[j - 1]) / segLen : 0;
      out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t]);
      break;
    }
    return out;
  }
  function strokePoly(pts, width, color, dashed, opacity) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (dashed) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
  }
  function drawHook(s, pal) {
    var x = s.x || 0, y = s.y || 0, sc = s.scale || 1, rot = (s.rotation || 0) * Math.PI / 180;
    var col = roleColor(s.color || "metal", pal);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
    ctx.strokeStyle = col; ctx.lineWidth = 3.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.arc(20, -10, 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14.5, -10); ctx.lineTo(-14, -10);
    ctx.bezierCurveTo(-28, -10, -30, 18, -12, 18);
    if (s.circle) {
      ctx.bezierCurveTo(2, 18, 6, 4, -2, -2);
    } else {
      ctx.bezierCurveTo(2, 18, 4, 2, 0, -4);
      ctx.moveTo(0, -4); ctx.lineTo(-5, 2);
    }
    ctx.stroke();
    ctx.restore();
  }
  function drawFish(s, pal) {
    var x = s.x || 0, y = s.y || 0, sc = s.scale || 1, flip = s.flip ? -1 : 1;
    var col = roleColor(s.color || "line", pal);
    ctx.save();
    ctx.translate(x, y); ctx.scale(sc * flip, sc);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.quadraticCurveTo(-12, -18, 22, -6);
    ctx.lineTo(36, -14); ctx.lineTo(31, 0); ctx.lineTo(36, 14); ctx.lineTo(22, 6);
    ctx.quadraticCurveTo(-12, 18, -36, 0);
    ctx.save(); ctx.globalAlpha = 0.14; ctx.fill(); ctx.restore();
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -11); ctx.lineTo(6, -19); ctx.lineTo(10, -8); ctx.stroke();
    ctx.beginPath(); ctx.arc(-18, -3, 6, -0.7, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(-25, -3, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawFrame(u) {
    var pal = palette();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rect = canvas.getBoundingClientRect();
    var cw = Math.max(240, Math.round(rect.width)), ch = Math.max(150, Math.round(rect.height));
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr; canvas.height = ch * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, cw, ch);

    var vb = anim.viewBox || [320, 200];
    var scale = Math.min(cw / vb[0], ch / vb[1]);
    var ox = (cw - vb[0] * scale) / 2, oy = (ch - vb[1] * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    var step = anim.steps[stepIdx] || { shapes: [] };
    (step.shapes || []).forEach(function (s) {
      var p = subProgress(s, u);
      var animKind = s.animate || "none";
      var baseOp = typeof s.opacity === "number" ? s.opacity : 1;
      var op = animKind === "fade" ? baseOp * p : animKind === "pulse" ? baseOp * (0.72 + 0.28 * Math.sin(u * Math.PI * 2)) : baseOp;
      if (op <= 0.01) return;
      var col = roleColor(s.color || "line", pal);
      if (s.kind === "hook") { drawHook(s, pal); return; }
      if (s.kind === "fish") { drawFish(s, pal); return; }
      if (s.kind === "circle") {
        ctx.save(); ctx.globalAlpha = op;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = s.width || 2.8;
        if (s.dashed) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        var endAng = animKind === "draw" ? Math.PI * 2 * p : Math.PI * 2;
        ctx.arc(s.cx || 0, s.cy || 0, s.r || 8, 0, endAng);
        if (s.fill) ctx.fill(); else ctx.stroke();
        ctx.restore();
        return;
      }
      if (s.kind === "path") {
        var pts = samplePoints(s.points, s.smooth, s.closed);
        var active = animKind === "draw" ? partialPolyline(pts, p) : pts;
        if (active.length < 2) return;
        if (s.fill && s.closed) {
          ctx.save(); ctx.globalAlpha = op; ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(active[0][0], active[0][1]);
          for (var k = 1; k < active.length; k++) ctx.lineTo(active[k][0], active[k][1]);
          ctx.closePath(); ctx.fill(); ctx.restore();
        }
        if (s.underGap) strokePoly(active, (s.width || 3.4) + 5.5, pal.bg, false, 1);
        strokePoly(active, s.width || 3.4, col, s.dashed, op);
        return;
      }
      if (s.kind === "arrow") {
        var apts = samplePoints(s.points, false, false);
        var aActive = animKind === "draw" ? partialPolyline(apts, p) : apts;
        if (aActive.length < 2) return;
        strokePoly(aActive, s.width || 2.6, col, false, op);
        var a0 = aActive[aActive.length - 2], a1 = aActive[aActive.length - 1];
        var ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]), sz = 7;
        strokePoly([[a1[0] - sz * Math.cos(ang - 0.55), a1[1] - sz * Math.sin(ang - 0.55)], a1,
                    [a1[0] - sz * Math.cos(ang + 0.55), a1[1] - sz * Math.sin(ang + 0.55)]], s.width || 2.6, col, false, op);
        return;
      }
      if (s.kind === "label") {
        var text = labelsMap[s.text] || s.text || "";
        ctx.save(); ctx.globalAlpha = op;
        ctx.fillStyle = s.color ? col : pal.text;
        ctx.font = "600 11.5px system-ui,-apple-system,sans-serif";
        ctx.textAlign = s.align || "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, s.x || 0, s.y || 0);
        ctx.restore();
      }
    });
    ctx.restore();
  }

  function syncUi() {
    if (playBtn) playBtn.textContent = playing ? pauseLabel : playLabel;
    if (speedBtn) speedBtn.textContent = speed + "x";
    if (stepLabel) stepLabel.textContent = stepTemplate.replace("{0}", String(stepIdx + 1)).replace("{1}", String(anim.steps.length));
    if (dotsWrap) {
      Array.prototype.forEach.call(dotsWrap.children, function (dot, idx) {
        dot.setAttribute("aria-current", idx === stepIdx ? "step" : "false");
      });
    }
    stepCards.forEach(function (card, idx) {
      if (idx === stepIdx) card.classList.add("active"); else card.classList.remove("active");
    });
  }

  function selectStep(idx) {
    stepIdx = (idx + anim.steps.length) % anim.steps.length;
    elapsed = playing ? 0 : 10;
    syncUi();
    drawFrame(playing ? 0 : 1);
  }

  if (playBtn) playBtn.addEventListener("click", function () { playing = !playing; if (playing && elapsed >= ((anim.steps[stepIdx].duration || 2.5))) elapsed = 0; syncUi(); });
  if (prevBtn) prevBtn.addEventListener("click", function () { selectStep(stepIdx - 1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { selectStep(stepIdx + 1); });
  if (speedBtn) speedBtn.addEventListener("click", function () { speed = speed === 1 ? 0.5 : 1; syncUi(); });
  stepCards.forEach(function (card) {
    card.addEventListener("click", function () {
      var idx = Number(card.getAttribute("data-step-index") || 0);
      selectStep(idx);
    });
  });
  if (dotsWrap) {
    Array.prototype.forEach.call(dotsWrap.children, function (dot, idx) {
      dot.addEventListener("click", function () { selectStep(idx); });
    });
  }

  function tick(ts) {
    if (!lastTime) lastTime = ts;
    var dt = Math.min(0.1, (ts - lastTime) / 1000);
    lastTime = ts;
    var dur = (anim.steps[stepIdx] && anim.steps[stepIdx].duration) || 2.5;
    if (playing) {
      elapsed += dt * speed;
      if (elapsed >= dur + 0.5) {
        stepIdx = (stepIdx + 1) % anim.steps.length;
        elapsed = 0;
        syncUi();
      }
      drawFrame(clamp01(elapsed / dur));
    } else {
      drawFrame(1);
    }
    requestAnimationFrame(tick);
  }

  syncUi();
  requestAnimationFrame(tick);
})();`;

let scriptHash: Promise<string> | undefined;
function pageScriptHash(): Promise<string> {
  scriptHash ??= crypto.subtle.digest("SHA-256", new TextEncoder().encode(PAGE_SCRIPT))
    .then((digest) => btoa(String.fromCharCode(...new Uint8Array(digest))));
  return scriptHash;
}

const STYLE = `
:root{color-scheme:light dark;--bg:#f6f8fc;--surface:#fff;--text:#172235;--muted:#536179;--line:#dde4f0;--primary:#315de0;--on-primary:#fff;--soft:#e5ecff;--on-soft:#17367f;--note:#fff6e8;--on-note:#6b3f00;--shadow:0 1px 2px rgba(23,34,53,.06),0 8px 24px rgba(23,34,53,.06);--tile:#edf1f8;--on-tile:#536179}
@media (prefers-color-scheme:dark){:root{--bg:#0d1523;--surface:#162235;--text:#eaf1fc;--muted:#a9b6cc;--line:#2a3a55;--primary:#afc5ff;--on-primary:#122d73;--soft:#263c69;--on-soft:#dce6ff;--note:#3a2c12;--on-note:#ffd9a0;--shadow:none;--tile:#223049;--on-tile:#b4c1d5}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
a{color:var(--primary)}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1040px;margin:0 auto;padding:14px 16px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;color:var(--text);text-decoration:none}
.brand img{width:36px;height:36px;border-radius:9px;display:block}
.layout{display:grid;gap:20px;max-width:1040px;margin:0 auto;padding:4px 16px 32px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:22px;box-shadow:var(--shadow)}
.kicker{margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--primary)}
h1{margin:0;font-size:clamp(26px,5.5vw,38px);line-height:1.15;overflow-wrap:anywhere}
h2{margin:0 0 10px;font-size:18px;line-height:1.3}
.meta{margin:8px 0 0;color:var(--muted)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.chip{display:inline-block;padding:3px 11px;border-radius:999px;background:var(--soft);color:var(--on-soft);font-size:13px;font-weight:600}
.chip.muted{background:var(--tile);color:var(--on-tile)}
.langs{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.langs a{padding:4px 10px;border-radius:999px;border:1px solid var(--line);font-size:12px;font-weight:600;text-decoration:none;color:var(--muted)}
.langs a[aria-current=true]{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.player{margin-top:18px;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--tile)}
.player canvas{display:block;width:100%;height:auto;aspect-ratio:16/10}
.player video,.player img{display:block;width:100%;max-height:360px;object-fit:contain;background:#0d1523}
.controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:var(--surface);border-top:1px solid var(--line)}
.ctrl-group{display:flex;align-items:center;gap:6px}
.ctrl-btn{padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--tile);color:var(--text);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.ctrl-btn.primary{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.dots{display:flex;align-items:center;gap:5px}
.dot{width:8px;height:8px;border-radius:999px;border:0;padding:0;background:var(--line);cursor:pointer}
.dot[aria-current=step]{width:20px;background:var(--primary)}
.step-status{font-size:13px;color:var(--muted);font-weight:600}
section{margin-top:24px}
.steps{display:grid;gap:10px;padding:0;margin:0;list-style:none}
.step{display:grid;grid-template-columns:30px minmax(0,1fr);gap:12px;align-items:start;padding:12px 14px;border:1px solid var(--line);border-radius:14px;cursor:pointer;transition:border-color .15s,background .15s}
.step.active{border-color:var(--primary);background:var(--soft)}
.step .num{width:30px;height:30px;border-radius:999px;display:grid;place-items:center;background:var(--tile);color:var(--text);font-weight:700;font-size:14px}
.step.active .num{background:var(--primary);color:var(--on-primary)}
.step h3{margin:0 0 3px;font-size:15px}
.step p{margin:0;font-size:14px;color:var(--muted)}
.step.active p{color:var(--on-soft)}
.step img{margin-top:10px;max-width:100%;max-height:220px;border-radius:10px;border:1px solid var(--line)}
.tips{margin:0;padding:14px 16px 14px 32px;border-radius:14px;background:var(--note);color:var(--on-note);font-size:14px}
.tips li+li{margin-top:6px}
.draft{margin:0 0 14px;padding:10px 14px;border-radius:12px;background:var(--note);color:var(--on-note);font-size:13px;font-weight:600}
.get h2{font-size:20px}
.get p{margin:0 0 16px;color:var(--muted)}
.btn{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:52px;padding:10px 16px;border-radius:14px;border:1px solid var(--primary);background:var(--primary);color:var(--on-primary);font:inherit;font-weight:700;text-decoration:none;text-align:center;cursor:pointer;width:100%}
.btn small{font-size:12px;font-weight:500;opacity:.85}
.btn.ghost{background:transparent;color:var(--primary)}
.btn.soon{background:transparent;color:var(--muted);border-color:var(--line);cursor:default}
.stack{display:grid;gap:10px}
.mobile-only,.top-open{display:none}
html[data-platform=ios] .mobile-only,html[data-platform=android] .mobile-only{display:flex}
html[data-platform=ios] .btn.top-open,html[data-platform=android] .btn.top-open{display:inline-flex;flex-direction:row;width:auto;min-height:38px;padding:6px 16px}
html[data-platform=ios] #store-android,html[data-platform=android] #store-ios{order:2}
.stack>[data-copy-link]{order:3}
#hint{max-width:1040px;margin:0 auto 12px;padding:12px 16px;border-radius:14px;background:var(--note);color:var(--on-note);font-size:14px}
#hint p{margin:0}#hint p+p{margin-top:6px}
#not-installed{margin:10px 0 0;font-size:14px;color:var(--muted)}
footer{max-width:1040px;margin:0 auto;padding:8px 16px 40px;color:var(--muted);font-size:13px}
footer p{margin:0 0 8px}
@media (min-width:880px){.top{padding:20px 16px}.layout{grid-template-columns:minmax(0,1fr) 340px;align-items:start;gap:24px}.card{padding:32px}.get{position:sticky;top:24px}}
@media print{.get,.top-open,#hint,.controls,.langs{display:none!important}body{background:#fff}.card{box-shadow:none}}
`;

export function normalizeSkillLang(raw: string | null): Lang {
  if (!raw) return "en";
  return (SUPPORTED_LANGS as readonly string[]).includes(raw) ? raw as Lang : "en";
}

function localizedSkill(skill: SkillView, category: SkillCategoryView | undefined, lang: Lang) {
  const tr = lang === "en" ? undefined : skill.translations?.[lang];
  const catTr = lang === "en" ? undefined : category?.translations?.[lang];
  return {
    title: tr?.title?.trim() || skill.title,
    summary: tr?.summary?.trim() || skill.summary,
    categoryName: catTr?.name?.trim() || category?.name || skill.category_id,
    bestFor: tr?.best_for && tr.best_for.length === skill.best_for.length ? tr.best_for : skill.best_for,
    tips: tr?.tips && tr.tips.length === skill.tips.length ? tr.tips : skill.tips,
    steps: skill.steps.map((step, i) => ({
      title: tr?.steps?.[i]?.title?.trim() || step.title,
      description: tr?.steps?.[i]?.description?.trim() || step.description,
      media_url: step.media_url ?? null,
      media_type: step.media_type ?? null,
    })),
    labels: tr?.labels ?? {},
  };
}

function storeButton(id: string, label: string, store: string, href: string): string {
  if (href === "#") return `<a id="${id}" class="btn soon" href="#" aria-disabled="true"><span>${escapeHtml(label)}</span><small>${escapeHtml(store)} link coming soon</small></a>`;
  return `<a id="${id}" class="btn" href="${escapeHtml(href)}" rel="noopener"><span>${escapeHtml(label)}</span><small>${escapeHtml(store)}</small></a>`;
}

function androidIntent(config: ShareConfig, slug: string, link: string): string {
  const host = new URL(config.origin).host;
  return `intent://${host}/s/${slug}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(link)};end`;
}

const HINT = `<div id="hint" role="note" hidden><p>Opened from inside another app? Tap the <strong>⋯</strong> or share menu and choose <strong>Open in browser</strong> (Safari or Chrome). From there you can open this guide in Fishdays - NZ or download the app.</p>
<p id="hint-zh" lang="zh-Hans" hidden>请点击右上角的「⋯」，选择「在浏览器中打开」，即可在 Fishdays - NZ 中查看或下载应用。</p></div>`;

function htmlResponse(title: string, description: string, head: string, body: string, bodyAttributes: string, hash: string, lang: Lang, status: number): Response {
  const html = `<!doctype html>
<html lang="${lang === "en" ? "en-NZ" : lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="light dark">
<link rel="icon" href="/share/icon.png"><link rel="apple-touch-icon" href="/share/icon.png">
${head}
<style>${STYLE}</style></head>
<body${bodyAttributes}>
${body}
<script>${PAGE_SCRIPT}</script>
</body></html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
      "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; img-src 'self' https:; media-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    },
  });
}

export async function renderSkillSharePage(
  skill: SkillView,
  category: SkillCategoryView | undefined,
  config: ShareConfig,
  lang: Lang,
  isDraftPreview: boolean,
): Promise<Response> {
  const hash = await pageScriptHash();
  const ui = UI_STRINGS[lang];
  const loc = localizedSkill(skill, category, lang);
  const canonical = `${config.origin}/s/${skill.slug}`;
  const link = lang === "en" ? canonical : `${canonical}?lang=${encodeURIComponent(lang)}`;
  const image = `${config.origin}/share/icon.png`;
  const difficultyLabel = ui.difficulty[skill.difficulty] || skill.difficulty;

  const head = [
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="article"><meta property="og:site_name" content="Fishdays - NZ">`,
    `<meta property="og:title" content="${escapeHtml(loc.title)}"><meta property="og:description" content="${escapeHtml(loc.summary)}">`,
    `<meta property="og:url" content="${escapeHtml(link)}"><meta property="og:image" content="${escapeHtml(image)}">`,
    `<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapeHtml(loc.title)}"><meta name="twitter:description" content="${escapeHtml(loc.summary)}">`,
  ].join("\n");

  const langSwitcher = `<div class="langs" aria-label="Language">${SUPPORTED_LANGS.map((code) => {
    const href = code === "en" ? `/s/${skill.slug}` : `/s/${skill.slug}?lang=${encodeURIComponent(code)}`;
    return `<a href="${escapeHtml(href)}"${code === lang ? ` aria-current="true"` : ""}>${escapeHtml(LANG_LABELS[code])}</a>`;
  }).join("")}</div>`;

  let playerHtml = "";
  let jsonDataHtml = "";
  if (skill.media_type === "vector" && skill.animation?.steps?.length) {
    const dots = skill.animation.steps.map((_, i) => `<button type="button" class="dot" aria-label="Step ${i + 1}" aria-current="${i === 0 ? "step" : "false"}"></button>`).join("");
    const safeJson = JSON.stringify({
      animation: skill.animation,
      labels: loc.labels,
      stepTemplate: ui.stepOf,
      playLabel: ui.play,
      pauseLabel: ui.pause,
    }).replace(/<\//g, "<\\/");
    jsonDataHtml = `<script id="skill-data" type="application/json">${safeJson}</script>`;
    playerHtml = `<div class="player">
  <canvas id="skill-canvas" width="640" height="400" aria-label="${escapeHtml(loc.title)}"></canvas>
  <div class="controls">
    <div class="ctrl-group">
      <button type="button" id="btn-prev" class="ctrl-btn">${escapeHtml(ui.prev)}</button>
      <button type="button" id="btn-play" class="ctrl-btn primary">${escapeHtml(ui.pause)}</button>
      <button type="button" id="btn-next" class="ctrl-btn">${escapeHtml(ui.next)}</button>
    </div>
    <div class="dots" id="step-dots">${dots}</div>
    <div class="ctrl-group">
      <span id="step-indicator" class="step-status">${escapeHtml(ui.stepOf.replace("{0}", "1").replace("{1}", String(skill.animation.steps.length)))}</span>
      <button type="button" id="btn-speed" class="ctrl-btn">1x</button>
    </div>
  </div>
</div>`;
  } else if (skill.media_type === "video" && skill.media_url) {
    playerHtml = `<div class="player"><video controls playsinline preload="metadata" src="${escapeHtml(skill.media_url)}"></video></div>`;
  } else if ((skill.media_type === "gif" || skill.media_type === "image") && skill.media_url) {
    playerHtml = `<div class="player"><img src="${escapeHtml(skill.media_url)}" alt="${escapeHtml(loc.title)}"></div>`;
  }

  const bestForHtml = loc.bestFor.length
    ? `<section aria-labelledby="best-for"><h2 id="best-for">${escapeHtml(ui.bestForHeading)}</h2><div class="chips">${loc.bestFor.map((b) => `<span class="chip muted">${escapeHtml(b)}</span>`).join("")}</div></section>`
    : "";

  const stepsHtml = loc.steps.length
    ? `<section aria-labelledby="steps"><h2 id="steps">${escapeHtml(ui.stepsHeading)}</h2><ol class="steps">${loc.steps.map((s, idx) =>
      `<li class="step${idx === 0 ? " active" : ""}" data-step-index="${idx}"><span class="num">${idx + 1}</span><div><h3>${escapeHtml(s.title)}</h3><p>${escapeHtml(s.description)}</p>${s.media_url ? `<img src="${escapeHtml(s.media_url)}" alt="${escapeHtml(s.title)}">` : ""}</div></li>`,
    ).join("")}</ol></section>`
    : "";

  const tipsHtml = loc.tips.length
    ? `<section aria-labelledby="tips"><h2 id="tips">${escapeHtml(ui.tipsHeading)}</h2><ul class="tips">${loc.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul></section>`
    : "";

  const soon = config.iosUrl === "#" && config.androidUrl === "#";
  const aside = `<aside class="card get" aria-labelledby="get-title">
  <h2 id="get-title">${escapeHtml(ui.ctaTitle)}</h2>
  <p>${escapeHtml(ui.ctaLead)}</p>
  <div class="stack">
    <button class="btn mobile-only" type="button" data-open-app><span>${escapeHtml(ui.openInApp)}</span><small>${escapeHtml(ui.alreadyInstalled)}</small></button>
    ${storeButton("store-ios", ui.downloadIos, "App Store", config.iosUrl)}
    ${storeButton("store-android", ui.downloadAndroid, "Google Play", config.androidUrl)}
    <button class="btn ghost" type="button" data-copy-link>${escapeHtml(ui.copyLink)}</button>
  </div>
  <p id="not-installed" hidden>${escapeHtml(ui.notInstalled)}${soon ? "" : " Use a download button above."}</p>
</aside>`;

  const body = `<header class="top"><div class="brand"><img src="/share/icon.png" alt="" width="36" height="36"><span>Fishdays - NZ</span></div>
<button class="btn top-open" type="button" data-open-app>${escapeHtml(ui.openAppShort)}</button></header>
${HINT}
<main class="layout">
<article class="card">
  ${isDraftPreview ? `<div class="draft">${escapeHtml(ui.draftBanner)}</div>` : ""}
  <p class="kicker">${escapeHtml(ui.kicker)} · ${escapeHtml(loc.categoryName)}</p>
  <h1>${escapeHtml(loc.title)}</h1>
  <p class="meta">${escapeHtml(loc.summary)}</p>
  <div class="chips"><span class="chip">${escapeHtml(loc.categoryName)}</span><span class="chip muted">${escapeHtml(difficultyLabel)}</span></div>
  ${langSwitcher}
  ${playerHtml}
  ${bestForHtml}
  ${stepsHtml}
  ${tipsHtml}
</article>
${aside}
</main>
${jsonDataHtml}
<footer>
<p>Fishdays - NZ is an independent app and is not affiliated with or endorsed by the New Zealand Government, MPI or LINZ.</p>
<p>Weather and offshore waves: Open-Meteo. Tide predictions, where verified: LINZ. <a href="/privacy">Privacy policy</a></p>
</footer>`;

  const bodyAttributes = ` data-open-ios="${IOS_BUNDLE_SCHEME}://s/${escapeHtml(skill.slug)}" data-open-android="${escapeHtml(androidIntent(config, skill.slug, link))}"`;
  return htmlResponse(`${loc.title} · Fishdays - NZ`, loc.summary, head, body, bodyAttributes, hash, lang, 200);
}

export async function renderInvalidSkillPage(config: ShareConfig): Promise<Response> {
  const hash = await pageScriptHash();
  const soon = config.iosUrl === "#" && config.androidUrl === "#";
  const body = `<header class="top"><div class="brand"><img src="/share/icon.png" alt="" width="36" height="36"><span>Fishdays - NZ</span></div></header>
<main class="layout">
<article class="card">
  <p class="kicker">Fishing skill</p>
  <h1>This skill guide isn't available</h1>
  <p class="meta">The link may be typed wrongly, or the guide is no longer published. Open Fishdays - NZ to browse all knots, NZ rigs, and fish care guides.</p>
</article>
<aside class="card get" aria-labelledby="get-title">
  <h2 id="get-title">Fishdays - NZ</h2>
  <p>Tides, weather, fishing windows, MPI rules, and fishing skills in one app.</p>
  <div class="stack">
    ${storeButton("store-ios", "Download for iPhone", "App Store", config.iosUrl)}
    ${storeButton("store-android", "Download for Android", "Google Play", config.androidUrl)}
  </div>
  <p id="not-installed" hidden>Nothing opened?${soon ? "" : " Use a download button above."}</p>
</aside>
</main>
<footer><p>Fishdays - NZ · <a href="/privacy">Privacy policy</a></p></footer>`;
  return htmlResponse("Skill not found · Fishdays - NZ", "This fishing skill guide is not available.", "", body, "", hash, "en", 404);
}
