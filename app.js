import { renderFrame, PRESETS, UW, UH } from './figure.js';
import { GIFEncoder, quantize, applyPalette } from './lib/gifenc.esm.js';

const $ = id => document.getElementById(id);
const cv = $('cv'), stage = $('stage');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 設定 ----------
const KEY = 'walker-settings-v1';
const st = { preset: '原版', ...PRESETS.原版, cyc: 1, stride: 1, swing: 1, flip: false, hands: true, fmt: 'webm', dur: 8, size: '540', fps: '30', matte: '', matteC: '#1f8fb3' };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
const opts = () => ({ arm: st.arm, leg: st.leg, joint: st.joint, stride: st.stride, swing: st.swing, flip: st.flip, hands: st.hands });

// 顏色
const colorIds = [['armE', 'arm', 0], ['armM', 'arm', 1], ['legE', 'leg', 0], ['legM', 'leg', 1], ['jE', 'joint', 0], ['jM', 'joint', 1]];
function syncColors() { colorIds.forEach(([id, k, i]) => $(id).value = st[k][i]); }
colorIds.forEach(([id, k, i]) => $(id).addEventListener('input', e => {
  st[k] = [...st[k]]; st[k][i] = e.target.value; st.preset = ''; paintPresets(); save();
}));
const pr = $('presets');
pr.innerHTML = Object.keys(PRESETS).map(n => `<button data-n="${n}">${n}</button>`).join('');
function paintPresets() { pr.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === st.preset)); }
pr.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const p = PRESETS[b.dataset.n]; st.preset = b.dataset.n; st.arm = [...p.arm]; st.leg = [...p.leg]; st.joint = [...p.joint];
  syncColors(); paintPresets(); save();
});

// 滑桿
const sliders = [['cyc', v => v.toFixed(2) + ' 秒'], ['stride', v => Math.round(v * 100) + '%'], ['swing', v => Math.round(v * 100) + '%'], ['dur', v => v + ' 秒']];
sliders.forEach(([id, f]) => {
  const el = $(id), out = $(id + 'O');
  el.value = st[id]; out.textContent = f(+el.value);
  el.addEventListener('input', () => { st[id] = +el.value; out.textContent = f(st[id]); info(); save(); });
});
// 方向
const dir = $('dir');
const paintDir = () => dir.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'l') === st.flip));
dir.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.flip = b.dataset.v === 'l'; paintDir(); save(); });
$('hands').checked = st.hands;
$('hands').addEventListener('change', e => { st.hands = e.target.checked; save(); });
// 導出設定
['fmt', 'size', 'fps', 'matte'].forEach(id => {
  $(id).value = st[id];
  $(id).addEventListener('change', e => { st[id] = e.target.value; paintExport(); info(); save(); });
});
$('matteC').value = st.matteC;
$('matteC').addEventListener('input', e => { st.matteC = e.target.value; save(); });
function paintExport() {
  $('matteRow').hidden = st.fmt !== 'gif';
  $('matteC').hidden = st.matte !== 'custom';
}

// 預覽背景
const bgs = [['格紋（透明）', 'checker'], ['白', '#ffffff'], ['黑', '#111116'], ['海藍', '#1f8fb3'], ['沙色', '#f3dfb4'], ['珊瑚', '#ff7a6b']];
const sw = $('sw');
sw.innerHTML = bgs.map((b, i) => `<button aria-label="${b[0]}" title="${b[0]}" aria-pressed="${i === 0}" data-i="${i}" style="background:${b[1] === 'checker' ? 'repeating-conic-gradient(#d5d5dd 0 25%,#fff 0 50%) 0 0/14px 14px' : b[1]}"></button>`).join('');
sw.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const v = bgs[b.dataset.i][1];
  stage.classList.toggle('checker', v === 'checker'); stage.style.background = v === 'checker' ? '' : v;
  sw.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
});

// ---------- 預覽 ----------
let phase = 0, last = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!reduce) phase = (phase + dt / st.cyc) % 1;
  renderFrame(cv, phase, opts());
  requestAnimationFrame(tick);
}

// ---------- 導出 ----------
function plan() {
  const fps = +st.fps, cycF = Math.max(2, Math.round(st.cyc * fps));
  const loops = Math.max(1, Math.round(st.dur * fps / cycF));
  let h = +st.size; h -= h % 2;
  let w = Math.round(h * UW / UH); w -= w % 2;
  return { fps, cycF, loops, total: cycF * loops, w, h, secs: cycF * loops / fps };
}
function info() {
  const p = plan();
  $('info').textContent = st.fmt === 'apng'
    ? `將匯出 ${p.w}×${p.h}，${p.cycF} 格（單一循環，播放時會無限重複，因此無須設定片長）。`
    : `將匯出 ${p.w}×${p.h}，共 ${p.total} 格，約 ${p.secs.toFixed(1)} 秒（${p.loops} 個完整循環，可無縫重複播放）。`;
}
const msg = t => $('msg').textContent = t;
const prog = f => $('prog').style.width = (f * 100).toFixed(1) + '%';
const idle = () => new Promise(r => setTimeout(r, 0));

function frameCanvas(p) { const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; return c; }
async function* cycleFrames(p) {
  const c = frameCanvas(p), ctx = c.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < p.cycF; i++) { renderFrame(c, i / p.cycF, opts()); yield { i, c, ctx }; }
}

async function exportGif(p) {
  const enc = GIFEncoder(), delay = Math.round(1000 / p.fps), cache = [];
  const matte = st.matte === 'custom' ? st.matteC : st.matte;
  const m = matte ? [1, 3, 5].map(k => parseInt(matte.slice(k, k + 2), 16)) : null;
  for await (const { i, c, ctx } of cycleFrames(p)) {
    const d = ctx.getImageData(0, 0, p.w, p.h).data;
    for (let k = 0; k < d.length; k += 4) {
      const a = d[k + 3];
      if (m && a > 0 && a < 255) { const f = a / 255; d[k] = d[k] * f + m[0] * (1 - f); d[k + 1] = d[k + 1] * f + m[1] * (1 - f); d[k + 2] = d[k + 2] * f + m[2] * (1 - f); }
      d[k + 3] = (m ? a > 8 : a > 127) ? 255 : 0;
    }
    const palette = quantize(d, 256, { format: 'rgba4444', oneBitAlpha: true });
    const index = applyPalette(d, palette, 'rgba4444');
    const ti = palette.findIndex(q => q[3] === 0);
    cache.push({ index, palette, ti });
    prog((i + 1) / p.cycF * 0.8); await idle();
  }
  for (let l = 0; l < p.loops; l++) for (const f of cache)
    enc.writeFrame(f.index, p.w, p.h, { palette: f.palette, delay, transparent: f.ti >= 0, transparentIndex: Math.max(0, f.ti), dispose: 2, repeat: 0 });
  enc.finish(); prog(1);
  return new Blob([enc.bytes()], { type: 'image/gif' });
}

async function exportApng(p) {
  const bufs = [];
  for await (const { i, ctx } of cycleFrames(p)) { bufs.push(ctx.getImageData(0, 0, p.w, p.h).data.buffer); prog((i + 1) / p.cycF * 0.5); await idle(); }
  const all = [], dels = [];
  bufs.forEach(b => { all.push(b); dels.push(Math.round(1000 / p.fps)); });  // APNG 只出一個循環，會無限 loop（檔案細好多）
  await idle();
  const out = UPNG.encode(all, p.w, p.h, 0, dels);
  prog(1);
  return new Blob([out], { type: 'image/png' });
}

async function exportZip(p) {
  const files = {}, pad = n => String(n).padStart(4, '0');
  for await (const { i, c } of cycleFrames(p)) {
    const b = await new Promise(r => c.toBlob(r, 'image/png'));
    const u = new Uint8Array(await b.arrayBuffer());
    for (let l = 0; l < p.loops; l++) files[`walk_${pad(l * p.cycF + i)}.png`] = u;
    prog((i + 1) / p.cycF * 0.9); await idle();
  }
  const z = fflate.zipSync(files, { level: 0 });
  prog(1);
  return new Blob([z], { type: 'application/zip' });
}

// WebM 透明：色彩同透明度分開兩條 VP9 編碼，透明度放入 BlockAdditional（同 Chrome 自己做法一樣）
async function exportWebm(p) {
  if (!('VideoEncoder' in window)) throw new Error('此瀏覽器不支援匯出 WebM，請使用電腦版 Chrome 或 Edge，或選擇其他格式。');
  const cfg = { codec: 'vp09.00.10.08', width: p.w, height: p.h, bitrate: Math.round(p.w * p.h * p.fps * 0.45), framerate: p.fps };
  if (!(await VideoEncoder.isConfigSupported(cfg)).supported) throw new Error('此瀏覽器不支援匯出 WebM，請使用電腦版 Chrome 或 Edge，或選擇其他格式。');
  const muxer = new WebMMuxer.Muxer({ target: new WebMMuxer.ArrayBufferTarget(), video: { codec: 'V_VP9', width: p.w, height: p.h, frameRate: p.fps, alpha: true } });
  let err = null; const colorQ = [], alphaQ = [];
  const flushPairs = () => {
    while (colorQ.length && alphaQ.length) {
      const [ch, meta] = colorQ.shift(), al = alphaQ.shift();
      muxer.addVideoChunk(ch, { ...(meta || {}), alphaSideData: al });
    }
  };
  const encC = new VideoEncoder({ output: (ch, meta) => { colorQ.push([ch, meta]); flushPairs(); }, error: e => err = e });
  const encA = new VideoEncoder({ output: ch => { const u = new Uint8Array(ch.byteLength); ch.copyTo(u); alphaQ.push(u); flushPairs(); }, error: e => err = e });
  encC.configure(cfg); encA.configure({ ...cfg, bitrate: cfg.bitrate });
  const src = frameCanvas(p), sctx = src.getContext('2d', { willReadFrequently: true });
  const col = frameCanvas(p), cctx = col.getContext('2d');
  const N = p.w * p.h, yuv = new Uint8Array(N * 3 / 2), dur = 1e6 / p.fps;
  // 一個循環嘅格先畫好，之後重複用
  const cache = [];
  for (let i = 0; i < p.cycF; i++) {
    renderFrame(src, i / p.cycF, opts());
    const id = sctx.getImageData(0, 0, p.w, p.h), d = id.data, alpha = new Uint8Array(N);
    for (let k = 0, j = 0; j < N; k += 4, j++) { alpha[j] = d[k + 3]; d[k + 3] = 255; }
    cache.push({ id, alpha });
  }
  for (let n = 0; n < p.total; n++) {
    const f = cache[n % p.cycF], ts = Math.round(n * dur), key = n % (p.fps * 2) === 0;
    cctx.putImageData(f.id, 0, 0);
    const vc = new VideoFrame(col, { timestamp: ts, duration: Math.round(dur), alpha: 'discard' });
    yuv.set(f.alpha, 0); yuv.fill(128, N);
    const va = new VideoFrame(yuv, { format: 'I420', codedWidth: p.w, codedHeight: p.h, timestamp: ts, duration: Math.round(dur), colorSpace: { fullRange: true, matrix: 'bt709', primaries: 'bt709', transfer: 'bt709' } });
    encC.encode(vc, { keyFrame: key }); encA.encode(va, { keyFrame: key }); vc.close(); va.close();
    while (encC.encodeQueueSize > 6 || encA.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 5));
    if (err) throw err;
    prog((n + 1) / p.total * 0.95); if (n % 5 === 0) await idle();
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
  go.disabled = true; prog(0); msg('正在產生…');
  try {
    const blob = await FN[st.fmt](p);
    const name = st.fmt === 'apng' ? `walk_${p.w}x${p.h}_loop_apng.png` : `walk_${p.w}x${p.h}_${p.secs.toFixed(0)}s.${EXT[st.fmt]}`;
    window.__lastExport = { name, size: blob.size, blob };
    await deliver(blob, name);
  } catch (e) { msg(e.message || String(e)); console.error(e); }
  go.disabled = false;
});

syncColors(); paintPresets(); paintDir(); paintExport(); info();
requestAnimationFrame(tick);
