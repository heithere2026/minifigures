import { PRESETS, drawFigureAt, strideDistance, FIG_H, FIG_W } from './figure.js';
import { GIFEncoder, quantize, applyPalette } from './lib/gifenc.esm.js';

const $ = id => document.getElementById(id);
const cv = $('cv');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PNAMES = Object.keys(PRESETS);

// ---------- 設定（儲存在瀏覽器） ----------
const KEY = 'walker-scene-v3';
const DEF = {
  ratio: '原比例', rw: 21, rh: 9, res: '1080', bg: 'none', bg1: '#bfe6f2', bg2: '#fdf2d6', shadow: false,
  count: 1, layout: 'line', motion: 'inplace', size: 0.84, persp: true, seed: 1,
  palMode: 'same', preset: '原版', ...PRESETS.原版,
  cyc: 1, stride: 1, swing: 1, hands: true,
  fmt: 'webm', dur: 8, fps: '30', matte: '', matteC: '#1f8fb3', figs: null,
};
const st = { ...DEF };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
if (!['720', '1080', '1440', '2160'].includes(String(st.res))) st.res = '1080';
if (!['15', '24', '25', '30', '50', '60'].includes(String(st.fps))) st.fps = '30';
let bgImg = null;     // 上載的背景圖（不會儲存）
let sel = -1;         // 個別設定中的人物（-1 = 全部）

// ---------- 尺寸 ----------
const RATIOS = { '原比例': 1000 / 1350, '9:16': 9 / 16, '4:5': 4 / 5, '3:4': 3 / 4, '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '自訂': 0 };
const ratioVal = () => st.ratio === '自訂' ? Math.min(4, Math.max(0.25, (+st.rw || 1) / (+st.rh || 1))) : (RATIOS[st.ratio] || 1);
const ratioName = () => st.ratio === '自訂' ? `${st.rw}:${st.rh}` : st.ratio;
const RES = [['720', '720p'], ['1080', '1080p'], ['1440', '2K'], ['2160', '4K']];
function dims(short) {
  const r = ratioVal(), ev = v => { v = Math.round(v); return v - (v % 2); };
  return r < 1 ? { w: ev(short), h: ev(short / r) } : { w: ev(short * r), h: ev(short) };
}

// ---------- 人物 ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const newFig = (R, i) => ({ x: 0.5, y: 0.937, off: R(), dir: 1, sp: 1, sz: 1, pal: '' });
// 依排列方式重新計算位置；保留每人已有的方向、速度、大小及配色
function arrange() {
  const n = st.count, R = rng(st.seed), old = Array.isArray(st.figs) ? st.figs : [];
  const figs = [];
  for (let i = 0; i < n; i++) {
    const f = old[i] ? { ...old[i] } : newFig(R, i);
    if (n === 1) { f.x = 0.5; f.y = 0.937; }
    else if (st.layout === 'line') { f.x = (i + 0.5) / n; f.y = 0.937; }
    else if (st.layout === 'rows') {
      const front = Math.ceil(n / 2), back = n - front, isBack = i >= front, j = isBack ? i - front : i, m = isBack ? back : front;
      f.x = isBack ? (j + 1) / (m + 1) : (j + 0.5) / m; f.y = isBack ? 0.78 : 0.95;
    } else { f.x = 0.08 + R() * 0.84; f.y = 0.70 + R() * 0.27; }
    figs.push(f);
  }
  st.figs = figs;
  if (sel >= n) sel = -1;
}
if (!Array.isArray(st.figs) || st.figs.length !== st.count) arrange();

const persp = y => st.persp ? Math.min(1.05, Math.max(0.35, 0.45 + 0.55 * (y - 0.55) / 0.4)) : 1;
const figH = (f, H) => st.size * H * persp(f.y) * f.sz;
const figCyc = f => st.cyc / f.sp;
function figPal(f, i) {
  if (f.pal && PRESETS[f.pal]) return PRESETS[f.pal];
  if (st.palMode === 'mixed' && i > 0) return PRESETS[PNAMES[i % PNAMES.length]];
  return { arm: st.arm, leg: st.leg, joint: st.joint };
}

// 每人在片長 T 內走多少個循環（m）及橫越畫面多少次（k）。
// 走動模式：先決定橫越次數，再調整步頻，令腳步與移動速度吻合。
function walkPlan(W, h, cyc) {
  const T = st.dur, fw = h * FIG_W / FIG_H, S = W + fw;
  let m = Math.max(1, Math.round(T / cyc)), k = 0;
  if (st.motion === 'walk') {
    const D = strideDistance(st.stride) * h / FIG_H;
    k = Math.max(1, Math.round(T / cyc * D / S));
    m = Math.max(1, Math.round(k * S / D));
  }
  return { m, k, S, fw };
}
function layoutAt(W, H, t) {
  const T = st.dur;
  return st.figs.map((f, i) => {
    const h = figH(f, H), { m, k, S, fw } = walkPlan(W, h, figCyc(f));
    let x = f.x * W;
    if (st.motion === 'walk') { x = (x + f.dir * k * S * t / T + fw / 2) % S; if (x < 0) x += S; x -= fw / 2; }
    return { i, x, y: f.y * H, h, dir: f.dir, phase: (t * m / T + f.off) % 1, pal: figPal(f, i) };
  }).sort((a, b) => a.y - b.y);
}
function cadenceRatio() {
  if (st.motion !== 'walk') return 1;
  const { w, h: H } = dims(540); let worst = 1;
  st.figs.forEach(f => {
    const c = figCyc(f), r = walkPlan(w, figH(f, H), c).m * c / st.dur;
    if (Math.abs(Math.log(r)) > Math.abs(Math.log(worst))) worst = r;
  });
  return worst;
}

// ---------- 繪畫 ----------
function drawBg(ctx, W, H) {
  if (st.bg === 'solid') { ctx.fillStyle = st.bg1; ctx.fillRect(0, 0, W, H); }
  else if (st.bg === 'grad') { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, st.bg1); g.addColorStop(1, st.bg2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  else if (st.bg === 'image' && bgImg) {
    const s = Math.max(W / bgImg.width, H / bgImg.height), iw = bgImg.width * s, ih = bgImg.height * s;
    ctx.drawImage(bgImg, (W - iw) / 2, (H - ih) / 2, iw, ih);
  }
}
const opaqueBg = () => st.bg === 'solid' || st.bg === 'grad' || (st.bg === 'image' && !!bgImg);
function renderScene(canvas, t, preview) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  drawBg(ctx, W, H);
  const base = { stride: st.stride, swing: st.swing, hands: st.hands };
  const list = layoutAt(W, H, t);
  for (const f of list) drawFigureAt(ctx, f.phase, { ...base, ...f.pal }, f.x, f.y, f.h, f.dir < 0, st.shadow);
  if (preview && sel >= 0) {
    const f = list.find(q => q.i === sel);
    if (f) {
      const bw = f.h * 0.52, x0 = f.x - bw / 2, y0 = f.y - f.h * 1.02, lw = Math.max(1.5, W / 400);
      ctx.save(); ctx.strokeStyle = '#ff6b4a'; ctx.lineWidth = lw; ctx.setLineDash([lw * 4, lw * 3]);
      ctx.beginPath(); ctx.roundRect(x0, y0, bw, f.h * 1.08, lw * 6); ctx.stroke();
      const r = Math.max(10, W / 60); ctx.setLineDash([]); ctx.fillStyle = '#ff6b4a';
      const cx = f.x, cy = y0 - r * 0.6;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `800 ${r * 1.1}px "Chiron GoRound TC", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(sel + 1), cx, cy + r * 0.05); ctx.restore();
    }
  }
}

// ---------- 介面元件 ----------
function seg(id, items, get, set) {
  const el = $(id);
  el.innerHTML = items.map(([v, label]) => `<button type="button" data-v="${v}">${label}</button>`).join('');
  const paint = () => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(get())));
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); paints.forEach(p => p()); changed(); });
  paints.push(paint);
}
const paints = [];
const bind = (id, key) => [() => st[key], v => st[key] = v];
function slider(id, fmt, get, set) {
  const el = $(id), out = $(id + 'O');
  const paint = () => { el.value = get(); out.textContent = fmt(+el.value); };
  el.addEventListener('input', () => { set(+el.value); paints.forEach(p => p()); changed(); });
  paints.push(paint);
}
function toggle(id, key) { const el = $(id); paints.push(() => el.checked = !!st[key]); el.addEventListener('change', () => { st[key] = el.checked; changed(); }); }
const pct = v => Math.round(v * 100) + '%';

// 分頁
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('.pane').forEach(p => p.hidden = p.dataset.p !== b.dataset.t);
});

// 畫面
seg('ratio', Object.keys(RATIOS).map(k => [k, k]), ...bind('ratio', 'ratio'));
seg('res', RES, ...bind('res', 'res'));
['rw', 'rh'].forEach(id => { paints.push(() => $(id).value = st[id]); $(id).addEventListener('input', e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 100) { st[id] = v; changed(); } }); });
paints.push(() => $('customRow').hidden = st.ratio !== '自訂');
seg('bgMode', [['none', '透明'], ['solid', '純色'], ['grad', '漸層'], ['image', '圖片']], ...bind('bg', 'bg'));
['bg1', 'bg2', 'matteC'].forEach(id => { paints.push(() => $(id).value = st[id]); $(id).addEventListener('input', e => { st[id] = e.target.value; changed(); }); });
$('bgFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try { bgImg = await createImageBitmap(f); msg(''); } catch (er) { msg('無法讀取此圖片，請改用 JPG 或 PNG。'); }
  changed();
});
toggle('shadow', 'shadow');

// 人物（整體）
slider('count', v => v + ' 人', () => st.count, v => {
  st.count = v; arrange();
  st.size = v === 1 ? 0.84 : Math.max(0.22, 0.75 / (1 + 0.28 * v));
});
seg('layout', [['line', '一字排開'], ['rows', '前後兩排'], ['random', '隨機']], () => st.layout, v => { st.layout = v; if (v === 'random') st.seed = (Math.random() * 1e9) | 0; arrange(); });
seg('motion', [['inplace', '原地踏步'], ['walk', '在畫面中走動']], ...bind('motion', 'motion'));
const dirAll = () => { const d = st.figs.map(f => f.dir); return d.every(x => x === 1) ? 'r' : d.every(x => x === -1) ? 'l' : 'mix'; };
seg('dirAll', [['r', '全部向右'], ['l', '全部向左'], ['alt', '左右交替']], dirAll, v => st.figs.forEach((f, i) => f.dir = v === 'r' ? 1 : v === 'l' ? -1 : (i % 2 ? -1 : 1)));
slider('size', pct, () => st.size, v => st.size = v);
toggle('persp', 'persp');

// 人物（個別）
const fig = () => st.figs[sel];
function paintPeople() {
  $('people').innerHTML = `<button type="button" class="all" data-i="-1" aria-pressed="${sel < 0}">全部</button>` +
    st.figs.map((_, i) => `<button type="button" data-i="${i}" aria-pressed="${sel === i}" aria-label="第 ${i + 1} 位">${i + 1}</button>`).join('');
  $('figbox').hidden = sel < 0;
}
$('people').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; select(+b.dataset.i); });
function select(i) { sel = i; paints.forEach(p => p()); }
paints.push(paintPeople);
seg('fDir', [['1', '向右'], ['-1', '向左']], () => sel >= 0 ? fig().dir : '', v => fig().dir = +v);
slider('fSp', v => v.toFixed(2) + '×', () => sel >= 0 ? fig().sp : 1, v => fig().sp = v);
slider('fSz', pct, () => sel >= 0 ? fig().sz : 1, v => fig().sz = v);
slider('fX', v => Math.round(v * 100) + '', () => sel >= 0 ? fig().x : 0.5, v => fig().x = v);
slider('fY', v => Math.round(v * 100) + '', () => sel >= 0 ? fig().y : 0.9, v => fig().y = v);
$('fPal').innerHTML = `<option value="">跟隨整體配色</option>` + PNAMES.map(n => `<option>${n}</option>`).join('');
paints.push(() => { if (sel >= 0) $('fPal').value = fig().pal || ''; });
$('fPal').addEventListener('change', e => { fig().pal = e.target.value; changed(); });
$('fReset').addEventListener('click', () => { Object.assign(fig(), { sp: 1, sz: 1, pal: '' }); paints.forEach(p => p()); changed(); });

// 外觀
seg('palMode', [['same', '全部相同'], ['mixed', '每人不同']], ...bind('palMode', 'palMode'));
seg('presets', PNAMES.map(n => [n, n]), () => st.preset, v => { const p = PRESETS[v]; st.preset = v; st.arm = [...p.arm]; st.leg = [...p.leg]; st.joint = [...p.joint]; });
[['armE', 'arm', 0], ['armM', 'arm', 1], ['legE', 'leg', 0], ['legM', 'leg', 1], ['jE', 'joint', 0], ['jM', 'joint', 1]].forEach(([id, k, i]) => {
  paints.push(() => $(id).value = st[k][i]);
  $(id).addEventListener('input', e => { st[k] = [...st[k]]; st[k][i] = e.target.value; st.preset = ''; paints.forEach(p => p()); changed(); });
});
slider('cyc', v => v.toFixed(2) + ' 秒', () => st.cyc, v => st.cyc = v);
slider('stride', pct, () => st.stride, v => st.stride = v);
slider('swing', pct, () => st.swing, v => st.swing = v);
toggle('hands', 'hands');

// 匯出
const FMTS = [['webm', 'WebM', '影片，支援透明'], ['gif', 'GIF', '相容性最廣'], ['apng', 'APNG', '透明邊緣最平滑'], ['zip', 'PNG 序列', '逐格圖片 ZIP']];
$('fmt').innerHTML = FMTS.map(([v, n, d]) => `<button type="button" data-v="${v}"><b>${n}</b><small>${d}</small></button>`).join('');
paints.push(() => $('fmt').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === st.fmt)));
$('fmt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.fmt = b.dataset.v; paints.forEach(p => p()); changed(); });
slider('dur', v => v + ' 秒', () => st.dur, v => st.dur = v);
seg('fps', ['15', '24', '25', '30', '50', '60'].map(v => [v, v]), ...bind('fps', 'fps'));
paints.push(() => $('matte').value = st.matte);
$('matte').addEventListener('change', e => { st.matte = e.target.value; changed(); });

// ---------- 預覽 ----------
let lastDims = '';
function syncCanvas() { const d = dims(Math.min(540, +st.res)), k = d.w + 'x' + d.h; if (k !== lastDims) { cv.width = d.w; cv.height = d.h; lastDims = k; } }
const t0 = performance.now();
const now = () => reduce ? 0 : ((performance.now() - t0) / 1000) % st.dur;
function tick() { syncCanvas(); renderScene(cv, now(), true); requestAnimationFrame(tick); }

// 點選及拖曳
let drag = null;
function toCanvas(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
cv.addEventListener('pointerdown', e => {
  const [px, py] = toCanvas(e), list = layoutAt(cv.width, cv.height, now()).reverse();
  const hit = list.find(f => Math.abs(px - f.x) < f.h * 0.32 && py <= f.y + f.h * 0.05 && py >= f.y - f.h);
  if (!hit) { select(-1); return; }
  select(hit.i);
  document.querySelector('.tabs [data-t="people"]').click();
  drag = { i: hit.i, px, py, fx: st.figs[hit.i].x, fy: st.figs[hit.i].y };
  cv.setPointerCapture(e.pointerId); cv.classList.add('drag');
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const [px, py] = toCanvas(e), f = st.figs[drag.i];
  f.x = Math.min(1.05, Math.max(-0.05, drag.fx + (px - drag.px) / cv.width));
  f.y = Math.min(1.0, Math.max(0.3, drag.fy + (py - drag.py) / cv.height));
  paints.forEach(p => p());
});
const endDrag = () => { if (drag) { drag = null; cv.classList.remove('drag'); changed(); } };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

// ---------- 匯出 ----------
function plan() {
  const fps = +st.fps, { w, h } = dims(+st.res);
  return { fps, w, h, total: Math.max(2, Math.round(st.dur * fps)), secs: st.dur };
}
function info() {
  const p = plan(), r = cadenceRatio();
  let s = `${p.w} × ${p.h}，${p.total} 幀，${p.secs} 秒，可無縫循環播放。`;
  if (r > 1.3) s += ' 為了在片長內走完畫面並無縫循環，部分人物的步速會加快；如需較慢步速，請延長片長。';
  if (r < 0.77) s += ' 為了無縫循環，部分人物的步速會放慢；如需較快步速，請縮短片長。';
  if (st.fmt === 'apng' && p.w * p.h * 4 * p.total > 5e8) s += ' APNG 檔案會非常大，建議改用 WebM，或降低清晰度及片長。';
  if (st.fmt === 'gif' && p.w * p.h > 2.2e6) s += ' GIF 在 2K 或 4K 下檔案極大，建議使用 1080p 或改用 WebM。';
  if (st.fmt === 'webm' && Math.min(p.w, p.h) > 1440) s += ' 4K WebM 需要較長時間產生，部分電腦可能不支援。';
  if (st.bg === 'image' && !bgImg) s += ' 請先選擇背景圖片。';
  $('info').textContent = s;
  $('capSize').innerHTML = `<b>${ratioName()}</b>　${p.w} × ${p.h}　${st.count} 人`;
  // 清晰度按鈕顯示實際尺寸
  $('res').querySelectorAll('button').forEach(b => { const d = dims(+b.dataset.v); b.textContent = `${RES.find(r => r[0] === b.dataset.v)[1]}`; b.title = `${d.w} × ${d.h}`; });
}
const msg = t => $('msg').textContent = t;
const prog = f => $('prog').style.width = (f * 100).toFixed(1) + '%';
const idle = () => new Promise(r => setTimeout(r, 0));
function frameCanvas(p) { const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; return c; }
async function* frames(p, from = 0, span = 1) {
  const c = frameCanvas(p), ctx = c.getContext('2d', { willReadFrequently: true });
  for (let n = 0; n < p.total; n++) { renderScene(c, n / p.fps); yield { n, c, ctx }; prog(from + span * (n + 1) / p.total); if (n % 3 === 0) await idle(); }
}

async function exportGif(p) {
  const enc = GIFEncoder(), delay = Math.round(1000 / p.fps), opaque = opaqueBg();
  const matte = st.matte === 'custom' ? st.matteC : st.matte;
  const m = matte ? [1, 3, 5].map(k => parseInt(matte.slice(k, k + 2), 16)) : null;
  for await (const { ctx } of frames(p, 0, 0.98)) {
    const d = ctx.getImageData(0, 0, p.w, p.h).data;
    if (opaque) {
      const palette = quantize(d, 256), index = applyPalette(d, palette);
      enc.writeFrame(index, p.w, p.h, { palette, delay, repeat: 0 });
      continue;
    }
    for (let k = 0; k < d.length; k += 4) {
      const a = d[k + 3];
      if (m && a > 0 && a < 255) { const f = a / 255; d[k] = d[k] * f + m[0] * (1 - f); d[k + 1] = d[k + 1] * f + m[1] * (1 - f); d[k + 2] = d[k + 2] * f + m[2] * (1 - f); }
      d[k + 3] = (m ? a > 8 : a > 127) ? 255 : 0;
    }
    const palette = quantize(d, 256, { format: 'rgba4444', oneBitAlpha: true });
    const index = applyPalette(d, palette, 'rgba4444');
    const ti = palette.findIndex(q => q[3] === 0);
    enc.writeFrame(index, p.w, p.h, { palette, delay, transparent: ti >= 0, transparentIndex: Math.max(0, ti), dispose: 2, repeat: 0 });
  }
  enc.finish(); prog(1);
  return new Blob([enc.bytes()], { type: 'image/gif' });
}

async function exportApng(p) {
  if (p.w * p.h * 4 * p.total > 1.2e9) throw new Error('畫面太大或片長太長，瀏覽器記憶體不足以產生 APNG。請改用 WebM，或降低解像度及片長。');
  const bufs = [], dels = [];
  for await (const { ctx } of frames(p, 0, 0.6)) { bufs.push(ctx.getImageData(0, 0, p.w, p.h).data.buffer); dels.push(Math.round(1000 / p.fps)); }
  await idle();
  const out = UPNG.encode(bufs, p.w, p.h, 0, dels);
  prog(1);
  return new Blob([out], { type: 'image/png' });
}

async function exportZip(p) {
  const files = {}, pad = n => String(n).padStart(4, '0');
  for await (const { n, c } of frames(p, 0, 0.95)) {
    const b = await new Promise(r => c.toBlob(r, 'image/png'));
    files[`frame_${pad(n)}.png`] = new Uint8Array(await b.arrayBuffer());
  }
  const z = fflate.zipSync(files, { level: 0 });
  prog(1);
  return new Blob([z], { type: 'application/zip' });
}

// WebM 透明：色彩同透明度分開兩條 VP9 編碼，透明度放入 BlockAdditional
async function exportWebm(p) {
  const NOSUP = '此瀏覽器不支援匯出 WebM，請使用電腦版 Chrome 或 Edge，或選擇其他格式。';
  if (!('VideoEncoder' in window)) throw new Error(NOSUP);
  const cfg = { codec: 'vp09.00.10.08', width: p.w, height: p.h, bitrate: Math.round(p.w * p.h * p.fps * 0.45), framerate: p.fps };
  if (!(await VideoEncoder.isConfigSupported(cfg)).supported) throw new Error(NOSUP);
  const muxer = new WebMMuxer.Muxer({ target: new WebMMuxer.ArrayBufferTarget(), video: { codec: 'V_VP9', width: p.w, height: p.h, frameRate: p.fps, alpha: true } });
  let err = null; const colorQ = [], alphaQ = [];
  const flushPairs = () => { while (colorQ.length && alphaQ.length) { const [ch, meta] = colorQ.shift(); muxer.addVideoChunk(ch, { ...(meta || {}), alphaSideData: alphaQ.shift() }); } };
  const encC = new VideoEncoder({ output: (ch, meta) => { colorQ.push([ch, meta]); flushPairs(); }, error: e => err = e });
  const encA = new VideoEncoder({ output: ch => { const u = new Uint8Array(ch.byteLength); ch.copyTo(u); alphaQ.push(u); flushPairs(); }, error: e => err = e });
  encC.configure(cfg); encA.configure(cfg);
  const col = frameCanvas(p), cctx = col.getContext('2d');
  const N = p.w * p.h, yuv = new Uint8Array(N * 3 / 2), dur = Math.round(1e6 / p.fps);
  for await (const { n, ctx } of frames(p, 0, 0.95)) {
    const id = ctx.getImageData(0, 0, p.w, p.h), d = id.data;
    for (let k = 0, j = 0; j < N; k += 4, j++) { yuv[j] = d[k + 3]; d[k + 3] = 255; }
    yuv.fill(128, N);
    cctx.putImageData(id, 0, 0);
    const ts = Math.round(n * 1e6 / p.fps), key = n % (p.fps * 2) === 0;
    const vc = new VideoFrame(col, { timestamp: ts, duration: dur, alpha: 'discard' });
    const va = new VideoFrame(yuv, { format: 'I420', codedWidth: p.w, codedHeight: p.h, timestamp: ts, duration: dur, colorSpace: { fullRange: true, matrix: 'bt709', primaries: 'bt709', transfer: 'bt709' } });
    encC.encode(vc, { keyFrame: key }); encA.encode(va, { keyFrame: key }); vc.close(); va.close();
    while (encC.encodeQueueSize > 6 || encA.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 5));
    if (err) throw err;
  }
  await encC.flush(); await encA.flush(); flushPairs(); encC.close(); encA.close();
  if (err) throw err;
  muxer.finalize(); prog(1);
  return new Blob([muxer.target.buffer], { type: 'video/webm' });
}

// 下載：喺 Claude 入面用 downloads；喺普通網站（GitHub Pages）用 <a download>
let dl = null;
if (window.claude && window.claude.use) window.claude.use('downloads').then(x => dl = x).catch(() => { });
async function deliver(blob, name) {
  if (dl) {
    try { await dl.save({ filename: name, data: blob }); msg(`已儲存：${name}`); return; }
    catch (e) { if (e && e.code === 'declined') { msg('已取消儲存。'); return; } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  msg(`已下載：${name}（${(blob.size / 1048576).toFixed(1)} MB）`);
}


const EXT = { gif: 'gif', apng: 'png', zip: 'zip', webm: 'webm' };
const FN = { gif: exportGif, apng: exportApng, zip: exportZip, webm: exportWebm };
$('go').addEventListener('click', async () => {
  const p = plan(), go = $('go');
  if (st.bg === 'image' && !bgImg) { msg('請先選擇背景圖片。'); return; }
  go.disabled = true; prog(0); msg('正在產生…');
  try {
    const blob = await FN[st.fmt](p);
    const name = `walk_${st.count}p_${p.w}x${p.h}_${p.secs}s${st.fmt === 'apng' ? '_apng' : ''}.${EXT[st.fmt]}`;
    window.__lastExport = { name, size: blob.size };
    await deliver(blob, name);
  } catch (e) { msg(e.message || String(e)); console.error(e); }
  go.disabled = false;
});

function changed() {
  $('bgColorRow').hidden = !(st.bg === 'solid' || st.bg === 'grad');
  $('bg2').hidden = st.bg !== 'grad';
  $('bgImgRow').hidden = st.bg !== 'image';
  $('matteRow').hidden = st.fmt !== 'gif' || opaqueBg();
  $('matteC').hidden = st.matte !== 'custom';
  info(); save();
}
paints.forEach(p => p()); changed();
requestAnimationFrame(tick);
