// 公仔畫法：粗管 + 波波關節，行路循環
// drawFigure(ctx, phase 0..1, opts)  — 畫喺透明 canvas 上
export const UW = 1000, UH = 1350;          // 設計單位（畫布比例）
const W = 100, R = 50, GAP = 6, LAYERS = 22;
const CLEAR = R + GAP;
const GROUND = 1265, THIGH = 235, SHIN = 225, UARM = 160, FARM = 150, TORSO = 420;

export const PRESETS = {
  原版: { arm: ['#3050E8', '#E4B4EE'], leg: ['#13961E', '#F6E61E'], joint: ['#EF6B66', '#F7A6A2'] },
  海島: { arm: ['#0E6BA8', '#8FE3F0'], leg: ['#E0702A', '#FFD27A'], joint: ['#F0567A', '#FFB3C6'] },
  日落: { arm: ['#B3245C', '#FF9EB8'], leg: ['#D9501E', '#FFC04D'], joint: ['#6A3FC2', '#C9B3FF'] },
  薄荷: { arm: ['#14866D', '#9FF2D4'], leg: ['#2B59C3', '#A9C8FF'], joint: ['#F28C28', '#FFD3A1'] },
  黑白: { arm: ['#1A1A1A', '#BDBDBD'], leg: ['#3A3A3A', '#E6E6E6'], joint: ['#000000', '#8A8A8A'] },
};

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
// 由「邊色 + 主色」砌出漸層：邊 → 過渡 → 主色 → 淺 → 白芯
export function makeRamp(edge, main) {
  const e = hex(edge), m = hex(main), w = [255, 255, 255];
  return [[1, e], [0.86, mix(e, m, 0.55)], [0.72, m], [0.42, mix(m, w, 0.35)], [0.2, mix(m, w, 0.65)], [0, mix(m, w, 0.88)]];
}
function rampAt(st, t) {
  for (let i = 0; i < st.length - 1; i++) {
    const [t0, c0] = st[i], [t1, c1] = st[i + 1];
    if (t <= t0 && t >= t1) {
      const f = t0 === t1 ? 0 : (t0 - t) / (t0 - t1);
      const c = mix(c0, c1, f).map(Math.round);
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  const c = st[st.length - 1][1].map(Math.round);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = a => Math.hypot(a[0], a[1]);
const unit = a => { const n = len(a); return n > 1e-9 ? [a[0] / n, a[1] / n] : a; };
const dirv = deg => { const r = deg * Math.PI / 180; return [Math.sin(r), Math.cos(r)]; };

function resample(pts, step = 4) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = len(sub(b, a)), n = Math.max(1, Math.floor(L / step));
    for (let k = 1; k <= n; k++) out.push(add(a, mul(sub(b, a), k / n)));
  }
  return out;
}
function cutStart(pts, d) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const L = len(sub(pts[i + 1], pts[i]));
    if (acc + L >= d) { const f = L > 0 ? (d - acc) / L : 0; return [add(pts[i], mul(sub(pts[i + 1], pts[i]), f)), ...pts.slice(i + 1)]; }
    acc += L;
  }
  return pts.slice(-2);
}
const trim = (pts, d0, d1) => cutStart(cutStart(pts, d0).reverse(), d1).reverse();

function tubePoly(pts, h, H) {
  const d = H - h;
  const c = Math.min(0.24 * W * (0.55 + 0.45 * h / H), h * 0.75);
  pts = trim(pts, d + c, d + c);
  const n = pts.length;
  if (n < 2) return null;
  const nr = pts.map((_, i) => {
    const t = unit(i === 0 ? sub(pts[1], pts[0]) : i === n - 1 ? sub(pts[n - 1], pts[n - 2]) : sub(pts[i + 1], pts[i - 1]));
    return [-t[1], t[0]];
  });
  const t0 = unit(sub(pts[1], pts[0])), t1 = unit(sub(pts[n - 1], pts[n - 2]));
  const n0 = nr[0], n1 = nr[n - 1], ps = pts[0], pe = pts[n - 1];
  const left = pts.map((p, i) => add(p, mul(nr[i], h)));
  const right = pts.map((p, i) => sub(p, mul(nr[i], h))).reverse();
  return [...left, add(add(pe, mul(t1, c)), mul(n1, h - c)), sub(add(pe, mul(t1, c)), mul(n1, h - c)),
    ...right, sub(sub(ps, mul(t0, c)), mul(n0, h - c)), add(sub(ps, mul(t0, c)), mul(n0, h - c))];
}

function drawTube(ctx, pts, ramp) {
  pts = resample(pts);
  const H = W / 2;
  for (let k = 0; k < LAYERS; k++) {
    const t = 1 - k / LAYERS;
    const h = Math.max(k ? H * t : H, H * 0.06);
    const poly = tubePoly(pts, h, H);
    if (!poly) continue;
    ctx.beginPath();
    poly.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    ctx.fillStyle = rampAt(ramp, t);
    ctx.fill();
  }
}
function drawJoint(ctx, c, ramp) {
  for (let k = 0; k < LAYERS; k++) {
    const t = 1 - k / LAYERS;
    ctx.beginPath(); ctx.arc(c[0], c[1], R * Math.max(t, 0.05), 0, Math.PI * 2);
    ctx.fillStyle = rampAt(ramp, t); ctx.fill();
  }
}
function bez(p0, mid, end, k = 0.72) {
  const c1 = add(p0, mul(sub(mid, p0), k)), c2 = add(end, mul(sub(mid, end), k)), out = [];
  for (let i = 0; i <= 80; i++) {
    const u = i / 80, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3;
    out.push([a * p0[0] + b * c1[0] + c * c2[0] + d * end[0], a * p0[1] + b * c1[1] + c * c2[1] + d * end[1]]);
  }
  return out;
}
function leg(hip, p, stride) {
  const s = Math.sin(2 * Math.PI * p), a = 26 * stride * s;
  const k = 6 + 48 * stride * Math.max(0, Math.cos(2 * Math.PI * (p + 0.06))) ** 2;
  const knee = add(hip, mul(dirv(a), THIGH));
  return [knee, add(knee, mul(dirv(a - k), SHIN))];
}
function arm(sh, p, swing) {
  const s = Math.sin(2 * Math.PI * p), a = -34 * swing * s, e = 12 + 58 * swing * Math.max(0, -s);
  const elbow = add(sh, mul(dirv(a), UARM));
  return [elbow, add(elbow, mul(dirv(a + e), FARM))];
}

// opts: {arm:[edge,main], leg:[...], joint:[...], hands:true, stride:1, swing:1}
export function drawFigure(ctx, p, o) {
  return drawBody(ctx, p, o);
}
function drawBody(ctx, p, o) {
  const A = makeRamp(...o.arm), L = makeRamp(...o.leg), J = makeRamp(...o.joint);
  const stride = o.stride ?? 1, swing = o.swing ?? 1, hipx = 491;
  const a0 = leg([hipx, 0], p, stride)[1], a1 = leg([hipx, 0], p + 0.5, stride)[1];
  const hip = [hipx, GROUND - W * 0.5 - Math.max(a0[1], a1[1])];
  const sh = add(hip, [28, -TORSO]);
  const limb = (root, mid, end, ramp, endClear) => {
    let pts = bez(add(root, mul(unit(sub(mid, root)), CLEAR)), mid, end);
    if (endClear) pts = trim(resample(pts), 0, endClear);
    drawTube(ctx, pts, ramp);
  };
  const [eF, hF] = arm(sh, p + 0.5, swing), [kF, fF] = leg(hip, p + 0.5, stride);
  const [eN, hN] = arm(sh, p, swing), [kN, fN] = leg(hip, p, stride);
  limb(sh, eF, hF, A, o.hands ? CLEAR : 0); if (o.hands) drawJoint(ctx, hF, J);
  limb(hip, kF, fF, L, 0);
  const td = unit(sub(hip, sh));
  drawTube(ctx, [add(sh, mul(td, CLEAR)), sub(hip, mul(td, CLEAR))], A);
  const nr = 135, start = add(sh, [0, -CLEAR]), cen = add(start, [nr, 0]), arc = [];
  for (let i = 0; i < 40; i++) { const th = i / 39 * Math.PI / 2; arc.push([cen[0] - nr * Math.cos(th), cen[1] - nr * Math.sin(th)]); }
  drawTube(ctx, arc, L);
  drawJoint(ctx, add(arc[39], [CLEAR, 0]), J);
  drawJoint(ctx, sh, J); drawJoint(ctx, hip, J);
  limb(hip, kN, fN, L, 0);
  limb(sh, eN, hN, A, o.hands ? CLEAR : 0); if (o.hands) drawJoint(ctx, hN, J);
}

// 將整個公仔畫落 canvas（尺寸任意），flip = 面向左
export function renderFrame(canvas, p, o) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = Math.min(canvas.width / UW, canvas.height / UH);
  const ox = (canvas.width - UW * s) / 2, oy = (canvas.height - UH * s) / 2;
  if (o.flip) ctx.setTransform(-s, 0, 0, s, canvas.width - ox, oy);
  else ctx.setTransform(s, 0, 0, s, ox, oy);
  drawFigure(ctx, p, o);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------- 場景用 ----------
// 公仔喺設計單位入面：腳底 y = GROUND，身體中線 x = HIPX，可見高度約 FIG_H
export const HIPX = 491, FOOT_Y = GROUND, FIG_H = 1140, FIG_W = 640;

// 喺 (x, y) 畫一個公仔：x = 身體中線，y = 腳底，h = 公仔高度（px）
export function drawFigureAt(ctx, p, o, x, y, h, flip, shadow) {
  const s = h / FIG_H;
  ctx.save();
  ctx.translate(x, y); ctx.scale(flip ? -s : s, s); ctx.translate(-HIPX, -FOOT_Y);
  if (shadow) drawShadow(ctx, p, o);
  drawBody(ctx, p, o);
  ctx.restore();
}

// 陰影：一片好淡嘅環境陰影，加上每隻腳嘅接觸陰影（腳提起時會變淡變散）
function blob(ctx, cx, rx, ry, alpha) {
  if (alpha <= 0.002) return;
  ctx.save(); ctx.translate(cx, GROUND); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(10,20,15,${alpha})`);
  g.addColorStop(0.45, `rgba(10,20,15,${alpha * 0.55})`);
  g.addColorStop(1, 'rgba(10,20,15,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawShadow(ctx, p, o) {
  const stride = o.stride ?? 1;
  const a0 = leg([HIPX, 0], p, stride)[1], a1 = leg([HIPX, 0], p + 0.5, stride)[1];
  const lowY = Math.max(a0[1], a1[1]);
  const feet = [a0, a1].map(a => ({ x: a[0], lift: lowY - a[1] }));
  const mid = (feet[0].x + feet[1].x) / 2, spread = Math.abs(feet[0].x - feet[1].x);
  blob(ctx, mid, 170 + spread * 0.55, 26, 0.16);
  for (const f of feet) {
    const k = Math.max(0, 1 - f.lift / 140);
    blob(ctx, f.x, 70 + f.lift * 0.35, 14 + f.lift * 0.05, 0.42 * k * k);
  }
}

// 每個循環身體向前移動幾多（設計單位）：量度支撐腳向後滑嘅距離
const strideCache = new Map();
export function strideDistance(stride) {
  const k = stride.toFixed(3);
  if (strideCache.has(k)) return strideCache.get(k);
  const N = 240; let dist = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const p = i / N, a = leg([0, 0], p, stride)[1], b = leg([0, 0], p + 0.5, stride)[1];
    const sup = a[1] >= b[1] ? a : b, which = a[1] >= b[1] ? 0 : 1;
    if (prev && prev.which === which) dist += Math.max(0, prev.x - sup[0]);
    prev = { x: sup[0], which };
  }
  strideCache.set(k, dist);
  return dist;
}
