"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./skills.module.css";

export type VectorShape = {
  kind: "path" | "circle" | "hook" | "fish" | "arrow" | "label";
  points?: number[][];
  smooth?: boolean;
  closed?: boolean;
  dashed?: boolean;
  fill?: boolean;
  opacity?: number;
  underGap?: boolean;
  width?: number;
  color?: string;
  animate?: string;
  delay?: number;
  span?: number;
  cx?: number;
  cy?: number;
  r?: number;
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
  circle?: boolean;
  flip?: boolean;
  text?: string;
  align?: CanvasTextAlign;
};

export type VectorAnimation = {
  viewBox?: [number, number];
  steps: Array<{ duration?: number; shapes: VectorShape[] }>;
};

const PALETTE = {
  bg: "#f3f6fd",
  line: "#315de0",
  tag: "#dc5a2c",
  leader: "#0e8a74",
  metal: "#5c6c84",
  accent: "#288848",
  danger: "#c93b2b",
  muted: "#6c7b93",
  text: "#172235",
};

function roleColor(name: string | undefined): string {
  return (name && (PALETTE as Record<string, string>)[name]) || PALETTE.line;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function subProgress(shape: VectorShape, u: number): number {
  const animKind = shape.animate || "none";
  if (animKind === "none") return 1;
  const delay = typeof shape.delay === "number" ? shape.delay : 0;
  const span = typeof shape.span === "number" && shape.span > 0.05 ? shape.span : 0.7;
  return clamp01((u - delay) / span);
}

function samplePoints(pts: number[][] | undefined, smooth?: boolean, closed?: boolean): number[][] {
  if (!pts || pts.length < 2) return pts || [];
  if (!smooth || pts.length < 3) return pts;
  const out: number[][] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    const prev = out[out.length - 1];
    for (let s = 1; s <= 6; s++) {
      const t = s / 6;
      const it = 1 - t;
      out.push([
        it * it * prev[0] + 2 * it * t * p0[0] + t * t * mx,
        it * it * prev[1] + 2 * it * t * p0[1] + t * t * my,
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  if (closed) out.push(pts[0]);
  return out;
}

function partialPolyline(pts: number[][], frac: number): number[][] {
  if (frac >= 0.999 || pts.length < 2) return pts;
  if (frac <= 0.001) return [pts[0]];
  const lens = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(total);
  }
  if (total <= 0) return pts;
  const target = total * frac;
  const out = [pts[0]];
  for (let j = 1; j < pts.length; j++) {
    if (lens[j] <= target) {
      out.push(pts[j]);
      continue;
    }
    const segLen = lens[j] - lens[j - 1];
    const t = segLen > 0 ? (target - lens[j - 1]) / segLen : 0;
    out.push([
      pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * t,
      pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * t,
    ]);
    break;
  }
  return out;
}

function strokePoly(ctx: CanvasRenderingContext2D, pts: number[][], width: number, color: string, dashed: boolean | undefined, opacity: number) {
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
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

function drawHook(ctx: CanvasRenderingContext2D, s: VectorShape) {
  const x = s.x || 0;
  const y = s.y || 0;
  const sc = s.scale || 1;
  const rot = ((s.rotation || 0) * Math.PI) / 180;
  const col = roleColor(s.color || "metal");
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.strokeStyle = col;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(20, -10, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(14.5, -10);
  ctx.lineTo(-14, -10);
  ctx.bezierCurveTo(-28, -10, -30, 18, -12, 18);
  if (s.circle) {
    ctx.bezierCurveTo(2, 18, 6, 4, -2, -2);
  } else {
    ctx.bezierCurveTo(2, 18, 4, 2, 0, -4);
    ctx.moveTo(0, -4);
    ctx.lineTo(-5, 2);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFish(ctx: CanvasRenderingContext2D, s: VectorShape) {
  const x = s.x || 0;
  const y = s.y || 0;
  const sc = s.scale || 1;
  const flip = s.flip ? -1 : 1;
  const col = roleColor(s.color || "line");
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * flip, sc);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.quadraticCurveTo(-12, -18, 22, -6);
  ctx.lineTo(36, -14);
  ctx.lineTo(31, 0);
  ctx.lineTo(36, 14);
  ctx.lineTo(22, 6);
  ctx.quadraticCurveTo(-12, 18, -36, 0);
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fill();
  ctx.restore();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10, -11);
  ctx.lineTo(6, -19);
  ctx.lineTo(10, -8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-18, -3, 6, -0.7, 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-25, -3, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function SkillCanvasPreview({
  animation,
  labels = {},
  activeStep,
  onStepChange,
}: {
  animation: VectorAnimation;
  labels?: Record<string, string>;
  activeStep?: number;
  onStepChange?: (idx: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 0.5>(1);
  const totalSteps = animation.steps?.length || 0;
  const safeStep = totalSteps > 0 ? Math.min(activeStep ?? stepIdx, totalSteps - 1) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !totalSteps) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTs = 0;
    let elapsed = playing ? 0 : 10;

    function draw(u: number) {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = 320;
      const ch = 200;
      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PALETTE.bg;
      ctx.fillRect(0, 0, cw, ch);

      const vb = animation.viewBox || [320, 200];
      const scale = Math.min(cw / vb[0], ch / vb[1]);
      ctx.save();
      ctx.translate((cw - vb[0] * scale) / 2, (ch - vb[1] * scale) / 2);
      ctx.scale(scale, scale);

      const step = animation.steps[safeStep] || { shapes: [] };
      for (const s of step.shapes || []) {
        const p = subProgress(s, u);
        const animKind = s.animate || "none";
        const baseOp = typeof s.opacity === "number" ? s.opacity : 1;
        const op = animKind === "fade" ? baseOp * p : animKind === "pulse" ? baseOp * (0.72 + 0.28 * Math.sin(u * Math.PI * 2)) : baseOp;
        if (op <= 0.01) continue;
        const col = roleColor(s.color);
        if (s.kind === "hook") { drawHook(ctx, s); continue; }
        if (s.kind === "fish") { drawFish(ctx, s); continue; }
        if (s.kind === "circle") {
          ctx.save();
          ctx.globalAlpha = op;
          ctx.strokeStyle = col;
          ctx.fillStyle = col;
          ctx.lineWidth = s.width || 2.8;
          if (s.dashed) ctx.setLineDash([5, 4]);
          ctx.beginPath();
          const endAng = animKind === "draw" ? Math.PI * 2 * p : Math.PI * 2;
          ctx.arc(s.cx || 0, s.cy || 0, s.r || 8, 0, endAng);
          if (s.fill) ctx.fill(); else ctx.stroke();
          ctx.restore();
          continue;
        }
        if (s.kind === "path") {
          const pts = samplePoints(s.points, s.smooth, s.closed);
          const active = animKind === "draw" ? partialPolyline(pts, p) : pts;
          if (active.length < 2) continue;
          if (s.fill && s.closed) {
            ctx.save();
            ctx.globalAlpha = op;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(active[0][0], active[0][1]);
            for (let k = 1; k < active.length; k++) ctx.lineTo(active[k][0], active[k][1]);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          if (s.underGap) strokePoly(ctx, active, (s.width || 3.4) + 5.5, PALETTE.bg, false, 1);
          strokePoly(ctx, active, s.width || 3.4, col, s.dashed, op);
          continue;
        }
        if (s.kind === "arrow") {
          const apts = samplePoints(s.points, false, false);
          const aActive = animKind === "draw" ? partialPolyline(apts, p) : apts;
          if (aActive.length < 2) continue;
          strokePoly(ctx, aActive, s.width || 2.6, col, false, op);
          const a0 = aActive[aActive.length - 2];
          const a1 = aActive[aActive.length - 1];
          const ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]);
          const sz = 7;
          strokePoly(ctx, [
            [a1[0] - sz * Math.cos(ang - 0.55), a1[1] - sz * Math.sin(ang - 0.55)],
            a1,
            [a1[0] - sz * Math.cos(ang + 0.55), a1[1] - sz * Math.sin(ang + 0.55)],
          ], s.width || 2.6, col, false, op);
          continue;
        }
        if (s.kind === "label") {
          const text = labels[s.text || ""] || s.text || "";
          ctx.save();
          ctx.globalAlpha = op;
          ctx.fillStyle = s.color ? col : PALETTE.text;
          ctx.font = "600 11.5px system-ui,-apple-system,sans-serif";
          ctx.textAlign = s.align || "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text, s.x || 0, s.y || 0);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    function tick(ts: number) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      const dur = animation.steps[safeStep]?.duration || 2.5;
      if (playing) {
        elapsed += dt * speed;
        if (elapsed >= dur + 0.5) {
          const next = (safeStep + 1) % totalSteps;
          setStepIdx(next);
          onStepChange?.(next);
          elapsed = 0;
        }
        draw(clamp01(elapsed / dur));
        rafId = requestAnimationFrame(tick);
      } else {
        draw(1);
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animation, labels, playing, safeStep, speed, totalSteps, onStepChange]);

  if (!totalSteps) return <p className={styles.mutedNote}>Add at least one step in animation.steps to preview.</p>;

  function jump(idx: number) {
    const next = (idx + totalSteps) % totalSteps;
    setStepIdx(next);
    onStepChange?.(next);
  }

  return (
    <div className={styles.previewBox}>
      <canvas ref={canvasRef} className={styles.previewCanvas} />
      <div className={styles.previewControls}>
        <div className={styles.controlCluster}>
          <button type="button" onClick={() => jump(safeStep - 1)}>Prev</button>
          <button type="button" className={styles.primaryBtn} onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button>
          <button type="button" onClick={() => jump(safeStep + 1)}>Next</button>
        </div>
        <span className={styles.stepIndicator}>Step {safeStep + 1} / {totalSteps}</span>
        <button type="button" onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}>{speed}x</button>
      </div>
    </div>
  );
}
