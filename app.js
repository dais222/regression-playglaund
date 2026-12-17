"use strict";

// ---- 設定 ----
const DMIN = 0, DMAX = 100;            // データ座標の範囲（x, y 共通）
const PAD = { l: 44, r: 14, t: 14, b: 36 };
const HIT_R = 12;                      // 点のヒット判定半径(px)
const LERP = 0.28;                     // 直線の追従の柔らかさ（1で即時）
const COLORS = {
  reg: "#2563eb", mean: "#ea580c", median: "#16a34a",
  resid: "#dc2626", ghost: "#9ca3af", grid: "#eef0f3",
  axis: "#9ca3af", label: "#6b7280", point: "#1d2230",
};

// ---- 状態 ----
const canvas = document.getElementById("plot");
const ctx = canvas.getContext("2d");
let W = 0, H = 0;

let points = [];        // {x, y}
const history = [];     // Undo 用スナップショット
let dragIdx = -1;
let hoverIdx = -1;
let ghost = null;       // ドラッグ開始時の直線 {y0, y1}
let disp = null;        // 画面上で表示中の直線（目標に向かって補間）{y0, y1}
let eraseMode = false;
let dirty = true;
const show = { reg: true, mean: true, median: true, resid: false, ghost: true };

// ---- 座標変換 ----
const plotW = () => W - PAD.l - PAD.r;
const plotH = () => H - PAD.t - PAD.b;
const toPx = (x) => PAD.l + ((x - DMIN) / (DMAX - DMIN)) * plotW();
const toPy = (y) => H - PAD.b - ((y - DMIN) / (DMAX - DMIN)) * plotH();
const fromPx = (px) => DMIN + ((px - PAD.l) / plotW()) * (DMAX - DMIN);
const fromPy = (py) => DMIN + ((H - PAD.b - py) / plotH()) * (DMAX - DMIN);
const clamp = (v) => Math.min(DMAX, Math.max(DMIN, v));

// ---- 統計 ----
function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function computeStats(pts) {
  const n = pts.length;
  const st = { n };
  if (n === 0) return st;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  st.mx = xs.reduce((a, b) => a + b, 0) / n;
  st.my = ys.reduce((a, b) => a + b, 0) / n;
  st.medx = median(xs);
  st.medy = median(ys);
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) {
    const dx = p.x - st.mx, dy = p.y - st.my;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  if (n >= 2) {
    st.sdx = Math.sqrt(sxx / (n - 1));
    st.sdy = Math.sqrt(syy / (n - 1));
  }
  const EPS = 1e-9;
  if (n >= 2 && sxx > EPS) {
    st.slope = sxy / sxx;
    st.intercept = st.my - st.slope * st.mx;
    if (syy > EPS) {
      st.r = sxy / Math.sqrt(sxx * syy);
      st.r2 = st.r * st.r;
    }
  }
  return st;
}

let stats = computeStats(points);

// ---- 状態変更 ----
function snapshot() {
  history.push(points.map((p) => ({ ...p })));
  if (history.length > 200) history.shift();
}
function changed() {
  stats = computeStats(points);
  dirty = true;
  updatePanel();
}
function undo() {
  if (!history.length) return;
  points = history.pop();
  dragIdx = hoverIdx = -1;
  ghost = null;
  changed();
}

function targetLine() {
  if (stats.slope === undefined) return null;
  return { y0: stats.intercept + stats.slope * DMIN, y1: stats.intercept + stats.slope * DMAX };
}

// ---- 入力 ----
function eventPos(e) {
  const r = canvas.getBoundingClientRect();
  return { px: e.clientX - r.left, py: e.clientY - r.top };
}
function hitTest(px, py) {
  let best = -1, bestD = HIT_R * HIT_R;
  points.forEach((p, i) => {
    const d = (toPx(p.x) - px) ** 2 + (toPy(p.y) - py) ** 2;
    if (d <= bestD) { bestD = d; best = i; }
  });
  return best;
}
function insidePlot(px, py) {
  return px >= PAD.l && px <= W - PAD.r && py >= PAD.t && py <= H - PAD.b;
}

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

canvas.addEventListener("pointerdown", (e) => {
  const { px, py } = eventPos(e);
  const idx = hitTest(px, py);
  const wantsDelete = e.button === 2 || e.shiftKey || eraseMode;

  if (idx >= 0 && wantsDelete) {
    snapshot();
    points.splice(idx, 1);
    hoverIdx = -1;
    changed();
    return;
  }
  if (e.button !== 0 || wantsDelete) return;

  if (idx >= 0) {
    snapshot();
    dragIdx = idx;
  } else if (insidePlot(px, py)) {
    snapshot();
    points.push({ x: clamp(fromPx(px)), y: clamp(fromPy(py)) });
    dragIdx = points.length - 1;   // 追加した点はそのままドラッグできる
    changed();
  } else {
    return;
  }
  ghost = targetLine();
  canvas.setPointerCapture(e.pointerId);
  updateCursor();
});

canvas.addEventListener("pointermove", (e) => {
  const { px, py } = eventPos(e);
  if (dragIdx >= 0) {
    points[dragIdx].x = clamp(fromPx(px));
    points[dragIdx].y = clamp(fromPy(py));
    changed();
  } else {
    const h = hitTest(px, py);
    if (h !== hoverIdx) { hoverIdx = h; dirty = true; }
  }
  updateCursor();
});

function endDrag() {
  if (dragIdx < 0) return;
  hoverIdx = dragIdx;
  dragIdx = -1;
  ghost = null;
  dirty = true;
  updateCursor();
}
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("pointerleave", () => {
  if (dragIdx < 0 && hoverIdx !== -1) { hoverIdx = -1; dirty = true; }
});

function updateCursor() {
  canvas.style.cursor =
    dragIdx >= 0 ? "grabbing" :
    hoverIdx >= 0 ? (eraseMode ? "not-allowed" : "grab") :
    eraseMode ? "default" : "crosshair";
}

window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
  }
});

// ---- ボタン ----
function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

document.getElementById("btn-random").onclick = () => {
  snapshot();
  const slope = 0.3 + Math.random() * 0.6 * (Math.random() < 0.25 ? -1 : 1);
  const n = 15 + Math.floor(Math.random() * 15);
  const noise = 6 + Math.random() * 12;
  points = [];
  for (let i = 0; i < n; i++) {
    const x = 10 + Math.random() * 80;
    const y = 50 + slope * (x - 50) + randn() * noise;
    points.push({ x: clamp(x), y: clamp(y) });
  }
  changed();
};

document.getElementById("btn-outlier").onclick = () => {
  snapshot();
  // 現在の傾向と逆側の隅に置く
  const s = stats.slope ?? 1;
  points.push(s >= 0 ? { x: 92, y: 8 } : { x: 92, y: 92 });
  changed();
};

document.getElementById("btn-undo").onclick = undo;

document.getElementById("btn-clear").onclick = () => {
  if (!points.length) return;
  snapshot();
  points = [];
  changed();
};

const eraseBtn = document.getElementById("btn-erase");
eraseBtn.onclick = () => {
  eraseMode = !eraseMode;
  eraseBtn.setAttribute("aria-pressed", String(eraseMode));
  updateCursor();
};

document.querySelectorAll("[data-show]").forEach((el) => {
  el.addEventListener("change", () => {
    show[el.dataset.show] = el.checked;
    dirty = true;
  });
});

// ---- パネル ----
const $ = (id) => document.getElementById(id);
const fmt = (v, d = 2) => (v === undefined || Number.isNaN(v) ? "—" : v.toFixed(d));

function updatePanel() {
  const s = stats;
  $("s-n").textContent = s.n;
  $("s-mx").textContent = fmt(s.mx, 1);
  $("s-my").textContent = fmt(s.my, 1);
  $("s-medx").textContent = fmt(s.medx, 1);
  $("s-medy").textContent = fmt(s.medy, 1);
  $("s-sdx").textContent = fmt(s.sdx, 1);
  $("s-sdy").textContent = fmt(s.sdy, 1);
  $("s-slope").textContent = fmt(s.slope, 3);
  $("s-intercept").textContent = fmt(s.intercept, 2);
  $("s-r").textContent = fmt(s.r, 3);
  $("s-r2").textContent = fmt(s.r2, 3);
  $("s-r2bar").style.width = s.r2 === undefined ? "0%" : `${(s.r2 * 100).toFixed(1)}%`;
  $("s-eq").textContent = s.slope === undefined ? "" :
    `ŷ = ${s.slope.toFixed(2)}x ${s.intercept >= 0 ? "+" : "−"} ${Math.abs(s.intercept).toFixed(1)}`;
}

// ---- 描画 ----
function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  dirty = true;
}
new ResizeObserver(resize).observe(canvas);

function drawAxes() {
  ctx.lineWidth = 1;
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillStyle = COLORS.label;
  for (let v = DMIN; v <= DMAX; v += 10) {
    const x = Math.round(toPx(v)) + 0.5, y = Math.round(toPy(v)) + 0.5;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(x, PAD.t); ctx.lineTo(x, H - PAD.b);
    ctx.moveTo(PAD.l, y); ctx.lineTo(W - PAD.r, y);
    ctx.stroke();
    if (v % 20 === 0) {
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(v, x, H - PAD.b + 6);
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(v, PAD.l - 6, y);
    }
  }
  ctx.strokeStyle = COLORS.axis;
  ctx.strokeRect(PAD.l + 0.5, PAD.t + 0.5, plotW() - 1, plotH() - 1);
  ctx.textAlign = "center"; ctx.textBaseline = "bottom";
  ctx.fillText("x", W - PAD.r - 6, H - 4);
}

function hLine(y, color, dash, label) {
  const py = toPy(y);
  ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(PAD.l, py); ctx.lineTo(W - PAD.r, py); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color; ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "right"; ctx.textBaseline = "bottom";
  ctx.fillText(label, W - PAD.r - 4, py - 3);
}
function vLine(x, color, dash, label) {
  const px = toPx(x);
  ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(px, PAD.t); ctx.lineTo(px, H - PAD.b); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color; ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText(label, px + 4, PAD.t + 4);
}

function drawLine(line, color, width, dash = []) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(toPx(DMIN), toPy(line.y0));
  ctx.lineTo(toPx(DMAX), toPy(line.y1));
  ctx.stroke();
  ctx.setLineDash([]);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  drawAxes();

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD.l, PAD.t, plotW(), plotH());
  ctx.clip();

  const s = stats;
  if (s.n > 0) {
    if (show.median) {
      vLine(s.medx, COLORS.median, [2, 4], "中央値");
      hLine(s.medy, COLORS.median, [2, 4], "中央値");
    }
    if (show.mean) {
      vLine(s.mx, COLORS.mean, [7, 5], "平均");
      hLine(s.my, COLORS.mean, [7, 5], "平均");
    }
  }

  if (show.ghost && ghost && dragIdx >= 0) drawLine(ghost, COLORS.ghost, 2, [6, 6]);

  if (show.resid && disp) {
    ctx.strokeStyle = COLORS.resid; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.7;
    for (const p of points) {
      const yhat = disp.y0 + ((disp.y1 - disp.y0) * (p.x - DMIN)) / (DMAX - DMIN);
      ctx.beginPath();
      ctx.moveTo(toPx(p.x), toPy(p.y));
      ctx.lineTo(toPx(p.x), toPy(yhat));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (show.reg && disp) drawLine(disp, COLORS.reg, 3);

  // 平均点 (x̄, ȳ)
  if (s.n > 0 && (show.reg || show.mean)) {
    const cx = toPx(s.mx), cy = toPy(s.my);
    ctx.strokeStyle = COLORS.mean; ctx.lineWidth = 2;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 4);
    ctx.stroke();
  }
  ctx.restore();

  // 点
  points.forEach((p, i) => {
    const active = i === dragIdx || i === hoverIdx;
    ctx.beginPath();
    ctx.arc(toPx(p.x), toPy(p.y), active ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = i === dragIdx ? COLORS.resid : (active && eraseMode ? "#f87171" : COLORS.point);
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
  });

  // ホバー／ドラッグ中の座標表示
  const ti = dragIdx >= 0 ? dragIdx : hoverIdx;
  if (ti >= 0 && points[ti]) {
    const p = points[ti];
    const text = `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`;
    ctx.font = "12px ui-monospace, Menlo, monospace";
    const tw = ctx.measureText(text).width + 12;
    let tx = toPx(p.x) + 12, ty = toPy(p.y) - 28;
    if (tx + tw > W - PAD.r) tx = toPx(p.x) - 12 - tw;
    if (ty < PAD.t) ty = toPy(p.y) + 12;
    ctx.fillStyle = "rgba(29,34,48,0.88)";
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, 20, 5); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(text, tx + 6, ty + 10);
  }

  if (points.length === 0) {
    ctx.fillStyle = COLORS.label; ctx.font = "14px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("クリックして点を打ってみよう", PAD.l + plotW() / 2, PAD.t + plotH() / 2);
  }
}

// 直線をふわっと目標へ追従させる（グニャッと感）
function tick() {
  const t = targetLine();
  if (!t) {
    if (disp) { disp = null; dirty = true; }
  } else if (!disp) {
    disp = { ...t }; dirty = true;
  } else {
    const d0 = t.y0 - disp.y0, d1 = t.y1 - disp.y1;
    if (Math.abs(d0) > 0.01 || Math.abs(d1) > 0.01) {
      disp.y0 += d0 * LERP; disp.y1 += d1 * LERP; dirty = true;
    } else if (d0 !== 0 || d1 !== 0) {
      disp.y0 = t.y0; disp.y1 = t.y1; dirty = true;
    }
  }
  if (dirty && W > 0) { draw(); dirty = false; }
  requestAnimationFrame(tick);
}

// ---- 初期データ ----
points = [
  { x: 12, y: 22 }, { x: 20, y: 30 }, { x: 28, y: 27 }, { x: 35, y: 40 },
  { x: 42, y: 38 }, { x: 50, y: 52 }, { x: 58, y: 49 }, { x: 65, y: 60 },
  { x: 72, y: 58 }, { x: 80, y: 70 }, { x: 88, y: 72 },
];
changed();
resize();
requestAnimationFrame(tick);
