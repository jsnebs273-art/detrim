/* DeTrim 0.4: Video studio */
(() => {
const DT = window.DT, D = DT.data, U = DT.fxu, {$, $$, esc, fmt, toast} = DT, st = DT.st;
const ANIM = ['x','y','scale','rot','opacity'];
const tmk = (...a) => { const o = JSON.parse(JSON.stringify(Object.assign({}, ...a))); for (const k of ['grad', 'strokeGrad', 'light']) if (a[0] && a[0][k]) o[k] = Object.assign({}, a[0][k], o[k]); return o; }; // text settings, deep-copied so clips never share objects
const uid = () => 'c' + Math.random().toString(36).slice(2, 9);
const {clamp, clen, cend, val, pv, srcAt, rateAt, fxDef, trDef, xtDef, txPairs, txExt, srcAtX} = U;
const num = v => Math.round(v * 1000) / 1000;
const even = n => Math.max(2, Math.round(n / 2) * 2);
const isPro = () => DT.st.plan !== 'core';
const VIS = c => c.type !== 'audio';

let P = null, sel = null, T = 0, playing = false, loop = false, pxs = 80, ripple = false, snapOn = st.prefs.snap !== false, showSafe = false;
let hist = [], fut = [], saveTimer = 0, libTab = 'media', libChip = 'All', itab = null, clipboard = null, kfSel = null, exporting = false, uiReady = false, dyn = 1;
st.favs = st.favs || []; st.recent = st.recent || [];
const media = new Map(), els = new Map();
let ac = null, master = null;
const cv = $('#cv'), cx = cv.getContext('2d');
const R = DT.makeRenderer({P: () => P, media, els, redraw: () => requestDraw()});
if (!R) setTimeout(() => toast('Your browser has WebGL 2 turned off. Turn on hardware acceleration to use the Video studio.', 8000), 500);

/* ---------- audio ---------- */
function getAC() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); try { const lim = ac.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .1; master.connect(lim); lim.connect(ac.destination); } catch (e) { master.connect(ac.destination); } } return ac; }

/* ---------- project ---------- */
const mkTrack = (id, name, h) => ({id, name, clips:[], mute:false, hide:false, lock:false, h:h || 58});
function blankProject(asp) {
  const [w, h] = (asp || st.prefs.asp || '1080x1920').split('x').map(Number);
  return {id:'p' + Date.now(), name:'Untitled project', w, h, fps:30, bgc:'#000000', created:Date.now(), updated:Date.now(), markers:[], media:[], auto:null, ver:4, main:'t1',
    tracks:[mkTrack('t4','Track 4',46), mkTrack('t3','Track 3',46), mkTrack('t2','Track 2',58), mkTrack('t1','Track 1',64), mkTrack('t5','Track 5',50)]};
}
const FX_ALIAS = {blur:'gblur', mblur:'dirblur'};
function migrateFx(f) {
  if (FX_ALIAS[f.id]) { const o = f.p || {}; f.id = FX_ALIAS[f.id]; if (f.id === 'dirblur') f.p = {len:o.amount || 30, angle:o.angle || 0}; }
  const d = fxDef(f.id); if (!d) return null; const old = f.p || {};
  const p = U.fxDefaults(f.id); for (const k in old) if (k in p) p[k] = old[k];
  if ((old.mode === 1 || old.beat) && 'drive' in p && !('drive' in old)) { p.drive = 1; p.rate = old.decay || 8; }
  if (old.mode === 2 && 'drive' in p && !('drive' in old)) { p.drive = 6; p.rate = 5; }
  if (f.id === 'shake' && !('amount' in old)) p.amount = 1;
  f.p = p; f.kf = f.kf || {}; return f;
}
function migrate(p) {
  if (!p.ver || p.ver < 4) {
    const names = {t1:'Text', x1:'Effects', v2:'Overlay', v1:'Main', a1:'Audio 1', a2:'Audio 2'}, hs = {text:44, fx:40, visual:62, audio:50};
    p.tracks.forEach(t => { t.name = names[t.id] || t.name || 'Track'; t.h = t.h || hs[t.kind] || 56; delete t.kind; t.clips.forEach(c => { if (c.type === 'adjust') c.type = 'effect'; }); });
    if (p.tracks.find(t => t.id === 'v1')) p.main = 'v1';
    p.ver = 4;
  }
  p.tracks.forEach(t => { t.lock = !!t.lock; t.h = t.h || 56; t.clips.forEach(fixClip); });
  if (!p.main || !p.tracks.find(t => t.id === p.main)) p.main = (p.tracks[p.tracks.length - 1] || {}).id;
  p.media = p.media || []; p.markers = p.markers || []; p.fps = p.fps || 30; p.bgc = p.bgc || '#000000';
  return p;
}
const allClips = () => P ? P.tracks.flatMap(t => t.clips) : [];
const find = id => allClips().find(c => c.id === id);
const trackOf = c => P.tracks.find(t => t.clips.includes(c));
const tr = id => P.tracks.find(t => t.id === id);
const idx = t => P.tracks.indexOf(t);
const dur = () => allClips().reduce((m, c) => Math.max(m, cend(c)), 0);
function newClip(type, mid, d) {
  return {id:uid(), type, media:mid || null, start:0, in:0, out:d, speed:1, curve:null, x:0, y:0, scale:1, rot:0, opacity:1, volume:1, afi:0, afo:0, fit:'cover', blend:'source-over', kf:{}, fx:[], color:{}, look:'none', lookAmt:1,
    tin:{type:'none', d:.4}, tout:{type:'none', d:.4}, crop:{l:0, r:0, t:0, b:0}, radius:0, bw:0, bc:'#ffffff', mask:{type:0, cx:.5, cy:.5, w:.6, h:.6, rot:0, feather:.03, inv:0},
    text: type === 'text' ? tmk(D.TEXT_DEFAULT) : null, shape: type === 'shape' ? Object.assign({}, D.SHAPE_DEFAULT) : null, scene: type === 'scene3d' && DT.three ? DT.three.newScene() : null};
}
function fixClip(c) {
  if (c.type === 'adjust') c.type = 'effect';
  const n = newClip(c.type, c.media, c.out); for (const k in n) if (c[k] === undefined) c[k] = n[k];
  if (c.type === 'text') c.text = tmk(D.TEXT_DEFAULT, c.text || {});
  if (c.type === 'shape') c.shape = Object.assign({}, D.SHAPE_DEFAULT, c.shape || {});
  if (c.type === 'scene3d' && DT.three) { const d = DT.three.newScene(); c.scene = Object.assign(d, c.scene || {}); for (const k of ['camera', 'light', 'rim', 'amb', 'ground']) c.scene[k] = Object.assign(d[k], (c.scene || {})[k] || {}); }
  c.fx = (c.fx || []).map(migrateFx).filter(Boolean);
  if (c.tin && !trDef(c.tin.type)) c.tin.type = 'none'; if (c.tout && !trDef(c.tout.type)) c.tout.type = 'none';
  if (c.tx && !xtDef(c.tx.type)) delete c.tx;
  return c;
}

/* ---------- tracks ---------- */
const freeOn = (t, s, e, ex) => !t.clips.some(o => o !== ex && o.start < e - 1e-3 && cend(o) > s + 1e-3);
const tname = t => /^Track \d+$/.test(t.name || '') || !t.name ? 'Track ' + (P.tracks.indexOf(t) + 1) : t.name;
function insertTrack(at, h) { let n = 1; while (tr('t' + n)) n++; const t = mkTrack('t' + n, 'Track ' + n, h); P.tracks.splice(clamp(at, 0, P.tracks.length), 0, t); return t; }
const mainTrack = () => tr(P.main) || P.tracks[P.tracks.length - 1] || insertTrack(0);
function overTrack(s, len, ex) {
  const e = s + len; let top = P.tracks.length;
  P.tracks.forEach((t, i) => { if (t.clips.some(c => c !== ex && VIS(c) && c.type !== 'effect' && c.start < e && cend(c) > s)) top = Math.min(top, i); });
  if (top === P.tracks.length) { const m = idx(mainTrack()); for (let i = 0; i < m; i++) if (!P.tracks[i].lock && freeOn(P.tracks[i], s, e, ex)) return P.tracks[i]; return insertTrack(Math.max(0, m)); }
  for (let i = top - 1; i >= 0; i--) if (!P.tracks[i].lock && freeOn(P.tracks[i], s, e, ex)) return P.tracks[i];
  return insertTrack(top, 46);
}
function audioTrack(s, len) {
  const e = s + len, m = idx(mainTrack());
  for (let i = P.tracks.length - 1; i > m; i--) { const t = P.tracks[i]; if (!t.lock && t.clips.every(c => c.type === 'audio') && freeOn(t, s, e)) return t; }
  return insertTrack(P.tracks.length, 50);
}
const endOf = t => t.clips.reduce((m, c) => Math.max(m, cend(c)), 0);
const locked = c => { const t = c && trackOf(c); return t && t.lock; };
function pruneTracks() { /* keep empty tracks: users add and remove tracks themselves */ }
function resolveOverlap(c) { const t = trackOf(c); if (!t) return; let o, g = 0; while ((o = t.clips.find(x => x !== c && x.start < cend(c) - 1e-4 && cend(x) > c.start + 1e-4)) && g++ < 80) c.start = cend(o); }
function placeOrLift(c, t) { /* if c overlaps on t, move it to a new track above t */ if (freeOn(t, c.start, cend(c), c)) return t; t.clips.splice(t.clips.indexOf(c), 1); const n = insertTrack(idx(t), t.h); n.clips.push(c); return n; }

/* ---------- media ---------- */
function snapImg(src, w, h, max = 240) { try { const c = document.createElement('canvas'), s = max / Math.max(w, h); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .74); } catch (e) { return ''; } }
async function filmstrip(m) {
  try {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = m.url;
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(res, 6000); });
    const n = Math.max(6, Math.min(30, Math.round(m.dur * 2))), fh = 72, fw = Math.max(24, Math.round(fh * (m.w || 16) / (m.h || 9))), c = document.createElement('canvas'); c.width = fw * n; c.height = fh; const g = c.getContext('2d');
    for (let i = 0; i < n; i++) { v.currentTime = Math.min(m.dur - .05, (i + .5) / n * m.dur); await new Promise(r => { const t = setTimeout(r, 1500); v.onseeked = () => { clearTimeout(t); r(); }; }); g.drawImage(v, i * fw, 0, fw, fh); }
    m.frames = c; m.fn = n; m.fw = fw; m.fh = fh; v.removeAttribute('src'); v.load();
    if (P) drawStrips();
  } catch (e) {}
}
function drawStrip(cnv) {
  const c = find(cnv.dataset.fs), m = c && media.get(c.media); if (!m || !m.frames) return;
  const w = cnv.clientWidth, h = cnv.clientHeight; if (!w || !h) return;
  cnv.width = Math.min(8000, Math.ceil(w)); cnv.height = h; const g = cnv.getContext('2d'), tw = Math.max(16, h * m.fw / m.fh);
  for (let x = 0; x < w; x += tw) { const src = srcAt(c, (x + tw / 2) / pxs), i = clamp(Math.floor(src / m.dur * m.fn), 0, m.fn - 1); g.drawImage(m.frames, i * m.fw, 0, m.fw, m.fh, x, 0, tw, h); }
}
const drawStrips = () => $$('#tracks canvas.fs').forEach(drawStrip);
async function registerMedia(blob, name, kind, id, persist) {
  id = id || ('m' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const url = URL.createObjectURL(blob), m = {id, name, kind, url, blob, dur:3, w:0, h:0, thumb:'', env:null, hasAudio:false};
  if (kind === 'video') {
    await new Promise(res => {
      const v = document.createElement('video'); let done = false; const fin = () => { if (!done) { done = true; res(); } };
      v.preload = 'auto'; v.muted = true; v.playsInline = true; v.src = url;
      v.onloadedmetadata = () => { m.dur = isFinite(v.duration) ? v.duration : 1; m.w = v.videoWidth; m.h = v.videoHeight; v.currentTime = Math.min(1, m.dur / 3); };
      v.onseeked = () => { m.thumb = snapImg(v, m.w, m.h); fin(); }; v.onerror = fin; setTimeout(fin, 10000);
    });
    filmstrip(m);
  } else if (kind === 'image') {
    await new Promise(res => { const im = new Image(); im.onload = () => { m.w = im.naturalWidth; m.h = im.naturalHeight; m.img = im; m.thumb = snapImg(im, m.w, m.h); res(); }; im.onerror = () => res(); im.src = url; });
  } else {
    await new Promise(res => { const a = new Audio(); let done = false; const fin = () => { if (!done) { done = true; res(); } }; a.preload = 'metadata'; a.src = url; a.onloadedmetadata = () => { m.dur = isFinite(a.duration) ? a.duration : 1; fin(); }; a.onerror = fin; setTimeout(fin, 10000); });
  }
  media.set(id, m);
  if (kind !== 'image') analyse(m);
  if (persist) { try { await DT.idb.put('media', {id, name, kind, blob}); } catch (e) { toast('This file could not be stored in the browser. It will be gone after a reload.'); } }
  if (P && !P.media.find(x => x.id === id)) P.media.push({id, name, kind});
  if (kind === 'video') setTimeout(() => queueAnalysis(m), 400); return m;
}
async function analyse(m) {
  try {
    const buf = await getAC().decodeAudioData(await m.blob.arrayBuffer());
    const n = buf.length, hop = Math.max(1, Math.floor(buf.sampleRate / 100)), env = new Float32Array(Math.ceil(n / hop));
    const d0 = buf.getChannelData(0), d1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    for (let i = 0; i < env.length; i++) { let s = 0, cnt = 0; const a = i * hop, b = Math.min(n, a + hop); for (let j = a; j < b; j += 2) { const v = d1 ? (d0[j] + d1[j]) * .5 : d0[j]; s += v * v; cnt++; } env[i] = Math.sqrt(s / (cnt || 1)); }
    m.env = env; m.hasAudio = env.some(v => v > .002); try { m.bands = bandsOf(buf); } catch (e) { m.bands = null; } if (P) drawWaves();
  } catch (e) { m.env = null; m.hasAudio = false; }
}
function kindOf(f) { return f.type.startsWith('video') ? 'video' : f.type.startsWith('audio') ? 'audio' : f.type.startsWith('image') ? 'image' : /\.(mp4|mov|webm|mkv)$/i.test(f.name) ? 'video' : /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name) ? 'audio' : /\.(png|jpe?g|gif|webp)$/i.test(f.name) ? 'image' : null; }
async function importFiles(files, trackId, at) {
  let list = [...files]; let n = 0; const addNow = !!trackId;
  // 3D models (and the texture or .bin files that came with them) go to a 3D scene
  if (DT.three && DT.three.ok) { const ms = list.filter(f => DT.three.isModelFile(f));
    if (ms.length) { const needsParts = ms.some(f => /\.(gltf|obj)$/i.test(f.name)), parts = needsParts ? list.filter(f => /\.(bin|mtl|png|jpe?g|webp|ktx2|tga|bmp)$/i.test(f.name)) : [];
      list = list.filter(f => !ms.includes(f) && !parts.includes(f)); await importModels(ms.concat(parts)); if (!list.length) return; } }
  for (const f of list) {
    const kind = kindOf(f); if (!kind) continue;
    toast('Importing ' + f.name + '…', 8000);
    const m = await registerMedia(f, f.name, kind, null, true); n++;
    if (addNow) addClip(m.id, trackId || null, at ?? null, true);
  }
  libTab === 'media' && renderLib();
  if (n) { markDirty(); renderInsp(); toast(n + (n > 1 ? ' files' : ' file') + ' imported' + (addNow ? ' to the timeline.' : ' to Media. Drag to the timeline, or hover a card: + adds at the end, Insert pushes clips right, Layer puts it on top.')); if (!addNow && libTab !== 'media') { libTab = 'media'; renderLib(); } }
  else toast('Those files are not video, audio or images.');
}

/* ---------- elements per clip ---------- */
function elFor(c) {
  const m = media.get(c.media); if (!m) return null;
  let e = els.get(c.id); if (e && e.mid === m.id) return e;
  if (e) dropEl(c.id);
  const el = document.createElement(c.type === 'audio' ? 'audio' : 'video');
  el.preload = 'auto'; el.playsInline = true; el.crossOrigin = 'anonymous'; el.src = m.url; $('#elpool').appendChild(el);
  e = {el, mid:m.id, gain:null, primed:false};
  try { const ctx = getAC(), s = ctx.createMediaElementSource(el), g = ctx.createGain(); s.connect(g); g.connect(master); e.gain = g; } catch (err) {}
  el.addEventListener('seeked', () => { if (!playing && !exporting) requestDraw(); });
  el.addEventListener('loadeddata', () => { if (!playing && !exporting) requestDraw(); });
  els.set(c.id, e); return e;
}
function dropEl(id) { const e = els.get(id); if (!e) return; try { e.el.pause(); e.el.removeAttribute('src'); e.el.load(); e.el.remove(); if (e.gain) e.gain.disconnect(); } catch (err) {} els.delete(id); }
function cleanupEls() { const ids = new Set(allClips().map(c => c.id)); [...els.keys()].forEach(id => { if (!ids.has(id)) { dropEl(id); R && R.forget(id); } }); }
function audioVol(c, local) { const len = clen(c); let v = c.volume ?? 1; if (c.afi > 0 && local < c.afi) v *= local / c.afi; if (c.afo > 0 && local > len - c.afo) v *= (len - local) / c.afo; return Math.max(0, v); }
function syncMedia(Tt0, play) {
  for (const [c, t, Tt] of mediaEntries(Tt0)) {
    if (c.type !== 'video' && c.type !== 'audio') continue;
    const x = txExt(c, t.clips), active = Tt >= c.start - x.pre && Tt < cend(c) + x.post;
    if (!active) {
      const e0 = els.get(c.id);
      if (play && c.start - x.pre > Tt && c.start - x.pre - Tt < 1.5) { const e = elFor(c); if (e && !e.primed) { e.primed = true; try { e.el.currentTime = srcAtX(c, -x.pre, (media.get(c.media) || {}).dur); } catch (err) {} } }
      else if (e0) { if (!e0.el.paused) e0.el.pause(); e0.primed = false; }
      continue;
    }
    const e = elFor(c); if (!e) continue; const el = e.el;
    const len = clen(c), local = Tt - c.start, target = srcAtX(c, local, (media.get(c.media) || {}).dur);
    let vol = (t.mute || c.detached || exporting) ? 0 : audioVol(c, clamp(local, 0, len));
    if (local < 0) vol *= clamp(1 + local / Math.max(.01, x.pre), 0, 1); else if (local > len) vol *= clamp(1 - (local - len) / Math.max(.01, x.post), 0, 1);
    if (e.gain) e.gain.gain.value = vol; else el.volume = Math.min(1, vol);
    if (play) {
      const rate = clamp(rateAt(c, local), .0625, 16);
      if (Math.abs(el.playbackRate - rate) > .01) el.playbackRate = rate;
      if (Math.abs(el.currentTime - target) > .3) el.currentTime = target;
      if (el.paused) el.play().catch(() => {});
    } else { if (!el.paused) el.pause(); e.primed = false; if (Math.abs(el.currentTime - target) > 1 / 90) el.currentTime = target; }
  }
}

/* ---------- playback ---------- */
let raf = 0, lastNow = 0, drawPending = false, rtAvg = 0, fresh = true; const msel = new Set();
function setPlayIcon() { document.body.classList.toggle('playing', playing); document.body.style.setProperty('--beat', (60 / clamp(lastBpm || 120, 50, 220)).toFixed(3) + 's'); $('#tPlay').innerHTML = `<svg class="i"><use href="#${playing ? 'pause' : 'play'}"/></svg>`; $('#tPlay').setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
function play() {
  if (playing || !P || !R) return; const d = dur(); if (d <= 0) { toast('Add a clip first.'); return; }
  getAC().resume(); if (T >= d - .02) T = 0; if (loop && P.range && P.range.out > P.range.in + .05 && (T < P.range.in || T >= P.range.out - .02)) T = P.range.in;
  playing = true; lastNow = performance.now(); rtAvg = 0; setPlayIcon(); $('#xf').hidden = true; syncMedia(T, true); raf = requestAnimationFrame(tick);
}
function stopPlay() { if (!P) return; playing = false; cancelAnimationFrame(raf); if (dyn !== 1) { dyn = 1; setupCanvas(); } syncMedia(T, false); setPlayIcon(); requestDraw(); }
function tick(now) {
  if (!playing) return;
  const dt = Math.min(.1, (now - lastNow) / 1000); lastNow = now; T += dt;
  const d = dur();
  const rg = P.range && P.range.out > P.range.in + .05 ? P.range : null, lo = rg && loop ? rg.in : 0, hi = rg && loop ? rg.out : d;
  if (T >= hi) { if (loop && hi > 0) { T = lo; syncMedia(T, false); } else { T = d; stopPlay(); updateTime(); return; } }
  syncMedia(T, true);
  const t0 = performance.now(); R.render(cv, cx, T); const rt = performance.now() - t0; rtAvg = rtAvg ? rtAvg * .9 + rt * .1 : rt;
  if (rtAvg > 28 && dyn > .35) { dyn = Math.max(.35, dyn - .2); setupCanvas(); rtAvg = 0; }
  updateTime(true); raf = requestAnimationFrame(tick);
}
function requestDraw() {
  if (!P || playing || drawPending || exporting || !R) return; drawPending = true;
  requestAnimationFrame(() => { drawPending = false; if (!P || playing || exporting) return; syncMedia(T, false); R.G.setHQ && R.G.setHQ(true); R.render(cv, cx, T, {hold:!fresh}); R.G.setHQ && R.G.setHQ(false); fresh = false; if (!allClips().length) emptyMsg(); updateTime(); updateXf(); });
}
function emptyMsg() { const W = cv.width, H = cv.height; cx.fillStyle = '#0b0b0d'; cx.fillRect(0, 0, W, H); cx.fillStyle = 'rgba(255,255,255,.5)'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `600 ${Math.round(W / 22)}px Inter, Manrope, sans-serif`; const tr = DT.i18n ? DT.i18n.t : x => x; cx.fillText(tr('Import a video, song or photo'), W / 2, H / 2 - W / 30); cx.font = `500 ${Math.round(W / 32)}px Inter, Manrope, sans-serif`; cx.fillText(tr('or drop files anywhere'), W / 2, H / 2 + W / 30); }
function seek(t) { T = clamp(t, 0, Math.max(dur(), 0)); if (!playing) requestDraw(); updateTime(); if (!playing && !scrubbing) followHead(T * pxs, false); softInsp(); }
let scrubbing = false;
function updateTime(follow) {
  if (!P) return;
  $('#tTime').innerHTML = `<b>${fmt(T)}</b> / ${fmt(dur())}`;
  const x = T * pxs; $('#tph').style.transform = `translateX(${x}px)`;
  if (geOn) { if (follow) { const G = geGeom(); const px2 = (T - geX) * pxs; if (px2 > G.W - 40 || px2 < 0) geX = T - 60 / pxs; } drawGE(); }
  followHead(x, follow);
}
/* the timeline follows the playhead: while playing it glides with the video, after a seek it brings the playhead back into view */
let userScrollAt = 0;
function followHead(x, playingNow) {
  const sc = $('#tlscroll'); if (!sc || DT.st.prefs.follow === false) return;
  const w = sc.clientWidth, left = sc.scrollLeft;
  if (playingNow) {
    if (performance.now() - userScrollAt < 1500) return;
    const anchor = w * .35;
    if (x - left > anchor || x < left + 20) sc.scrollLeft = Math.max(0, x - anchor);
  } else if (x < left + 10 || x > left + w - 30) {
    sc.scrollTo({left: Math.max(0, x - w * .35), behavior: Math.abs(x - left) > w * 3 ? 'auto' : 'smooth'});
  }
}


/* ---------- 3D: library, inspector, viewport ---------- */
const P3 = [
  ['Spinning title', 'Chrome 3D text turning slowly under a soft light.', () => ({objects:[DT.three.newObject('text3d', {text:'YOUR TITLE', font:'montserrat', mat:'chrome', color:'#ffffff', metal:1, rough:.08, spin:{x:0, y:25, z:0}, ry:-25})], camera:{dist:9, el:6}, rim:{int:2, color:'#ff8fa3', az:150}})],
  ['Logo drop', '3D text falls in and lands with a bounce.', () => { const o = DT.three.newObject('text3d', {text:'DROP', font:'anton', mat:'glossy', color:'#ff8fa3', depth:.5}); o.kf = {y:[{t:0, v:5}, {t:.55, v:-.2}, {t:.75, v:.15}, {t:.95, v:0}], rx:[{t:0, v:-60}, {t:.55, v:0}]}; return {objects:[o], camera:{dist:7, el:10}}; }],
  ['Product turntable', 'The camera circles a glossy object with a real shadow on the floor.', () => ({objects:[DT.three.newObject('knot', {mat:'glossy', color:'#7ef9ff', metal:.2, rough:.12})], camera:{dist:6, el:16, orbit:35}})],
  ['Floating shapes', 'Soft shapes drift and turn in the air.', () => ({objects:[['sphere', -2.2, .6, -1, '#ff8fa3'], ['box', 1.9, .8, -1.5, '#8fd3ff'], ['torus', 0, -.2, 0, '#ffe14d'], ['gem', -1, 1.6, -2.5, '#b18cff'], ['capsule', 2.4, -.6, .5, '#5af0c3']].map(([k, x, y, z, col], i) => DT.three.newObject(k, {x, y, z, s:.6, color:col, float:1, spin:{x:12 + i * 6, y:20 - i * 7, z:0}})), camera:{dist:8, el:6}, ground:{on:1, y:-2, opacity:.35}})],
  ['Planet', 'A planet with a ring, slowly turning in space.', () => ({objects:[DT.three.newObject('sphere', {s:1.2, color:'#3a7bd5', mat:'matte', rough:.8, spin:{x:0, y:15, z:0}}), DT.three.newObject('ring', {s:1.9, rx:-70, color:'#ffcf5a', mat:'metal', metal:.6, rough:.4, opacity:.9})], camera:{dist:7, el:12, orbit:8}, ground:{on:0}, env:1, bg:'#050510', rim:{int:2.5, color:'#9fe7ff', az:160}})],
  ['Neon knot', 'A glowing knot spinning in the dark.', () => ({objects:[DT.three.newObject('knot', {mat:'neon', color:'#ff00e1', glow:2.5, glowColor:'#ff00e1', spin:{x:20, y:35, z:0}})], camera:{dist:6, el:5}, bg:'#06000c', ground:{on:0}, amb:{int:.1}})],
  ['Glass orbs', 'Clear glass spheres reflecting the room.', () => ({objects:[-1.7, 0, 1.7].map((x, i) => DT.three.newObject('sphere', {x, s:.7, mat:'glass', color:['#ffffff', '#ffd1f0', '#9fe7ff'][i], rough:.04, float:.6})), camera:{dist:6.5, el:8}})],
  ['Gold coin', 'A gold coin flipping on the spot.', () => ({objects:[DT.three.newObject('cylinder', {sy:.08, s:1.1, rx:90, mat:'gold', color:'#ffcf5a', metal:1, rough:.2, spin:{x:0, y:0, z:180}})], camera:{dist:6, el:4}})],
  ['Heart pop', 'A shiny heart that floats and turns.', () => ({objects:[DT.three.newObject('heart', {color:'#ff2f62', mat:'glossy', float:1, spin:{x:0, y:45, z:0}, s:1.2})], camera:{dist:6, el:5}})],
  ['Crystal', 'A faceted gem with sharp reflections.', () => ({objects:[DT.three.newObject('gem', {mat:'glass', color:'#b18cff', s:1.3, spin:{x:10, y:30, z:0}})], camera:{dist:6, el:10}, rim:{int:3, color:'#ff8fa3', az:140}})]
];
let myModels = null;
function addModelObj(m) { add3d('model', null, {model:m.id, name:m.name, color:'#ffffff', mat:'plastic'}); if (m.anims && m.anims.length) toast(`${m.name} has ${m.anims.length} animation${m.anims.length > 1 ? 's' : ''}. It plays with the timeline; pick another in the Object settings.`); }
async function importModels(files) {
  toast('Opening the 3D model…'); const m = await DT.three.importModel(files); if (!m) return;
  myModels = null; addModelObj(m); if (libTab === 'three') renderLib();
  if (m.tris > 3e6) setTimeout(() => toast(`${m.name} has ${(m.tris / 1e6).toFixed(1)} million triangles. The preview may be slow on this computer; export still renders every frame.`, 9000), 2500);
}
function threePane(match = () => true) {
  if (!DT.three || !DT.three.ok) return '<p class="k">3D needs WebGL, which is turned off here.</p>';
  const c = sel && find(sel), into = c && c.type === 'scene3d';
  const objCard = (k, n) => `<button class="c3d" data-three="${k}" title="${into ? 'Add to the selected 3D scene' : 'Add a 3D scene with this object at the playhead'}"><span class="c3t" data-t3="${k}"></span><b>${esc(n)}</b></button>`;
  let h = `<p class="k hint">${into ? `Click to add objects to <b>${esc(String(clipName(c)).slice(0, 26))}</b>.` : 'Click to add a 3D scene at the playhead.'} Real 3D with lights, reflections and shadows that fall on your video. Drag on the preview to look around the scene.</p>`;
  h += `<p class="lgh">Ready-made scenes</p><div class="vgrid">${P3.map(([n, d], i) => !match(n + ' ' + d) ? '' : `<button class="c3d" data-three-preset="${i}" title="${esc(d)}"><span class="c3t" data-t3p="${i}"></span><b>${esc(n)}</b></button>`).join('')}</div>`;
  if (myModels == null) { myModels = []; DT.three.listModels().then(l => { myModels = l; if (libTab === 'three') renderLib(); }); }
  const mm = myModels.filter(m => match(m.name + ' model'));
  h += `<p class="lgh">Your 3D models<span>${myModels.length || ''}</span></p><div class="vgrid"><button class="c3d" data-act="imp3d" title="Or drop model files onto the preview or the timeline"><span class="c3t imp"><svg class="i"><use href="#upload"/></svg><small>GLB, GLTF, FBX, OBJ, DAE, USDZ, 3MF, PLY, STL or a .zip</small></span><b>Import 3D model</b></button>${mm.map(m => `<div class="c3d mdl"><button class="c3hit" data-three-model="${esc(m.id)}" title="${into ? 'Add to the selected 3D scene' : 'Add at the playhead'}"><span class="c3t" data-t3m="${esc(m.id)}"></span><b>${esc(m.name)}</b></button><button class="ib mdel" data-three-moddel="${esc(m.id)}" title="Remove from this computer" aria-label="Remove ${esc(m.name)}"><svg class="i"><use href="#x"/></svg></button></div>`).join('')}</div><p class="k hint">Drop model files or a .zip from a model site onto the preview or the timeline to bring them in. Animated models (walks, dances) play with the timeline.</p>`;
  h += `<p class="lgh">Text and cards</p><div class="vgrid">${objCard('text3d', '3D text')}${objCard('photo', 'Photo card')}</div>`;
  h += `<p class="lgh">Objects</p><div class="vgrid">${DT.three.KINDS.filter(([k, n]) => !['text3d', 'photo', 'model'].includes(k) && match(n + ' ' + k)).map(([k, n]) => objCard(k, n)).join('')}</div>`;
  return h;
}
function presetScene(i) {
  const sc = DT.three.newScene(), p = P3[i][2]();
  for (const k in p) sc[k] = typeof p[k] === 'object' && !Array.isArray(p[k]) && sc[k] ? Object.assign(sc[k], p[k]) : p[k];
  return sc;
}
// lazy thumbnails for the 3D cards
function threeThumbs() {
  if (!DT.three || !DT.three.ok) return;
  const list = [...$$('#libpane [data-t3]:not(.done), #libpane [data-t3p]:not(.done), #libpane [data-t3m]:not(.done)')];
  const step = () => {
    const t0 = performance.now();
    while (list.length && performance.now() - t0 < 30) {
      const el = list.shift(); if (!el.isConnected) continue; let url = '';
      if (el.dataset.t3p != null) { const key = 'p' + el.dataset.t3p; url = threeThumbs.cache[key] || ''; if (!url) { const sc = presetScene(+el.dataset.t3p); const out = document.createElement('canvas'); if (DT.three.draw({id:'pthumb', scene:sc}, 1.2, 5, out, 240, 150, null, () => renderLib())) { url = out.toDataURL(); threeThumbs.cache[key] = url; } DT.three.forget('pthumb'); } }
      else if (el.dataset.t3m) url = DT.three.thumb('model', {model:el.dataset.t3m, color:'#ffffff', mat:'plastic'});
      else url = DT.three.thumb(el.dataset.t3);
      if (url) { el.style.backgroundImage = `url(${url})`; el.classList.add('done'); }
    }
    if (list.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
threeThumbs.cache = {};
function add3d(kind, preset, extra) {
  const cur = sel && find(sel);
  pushHist();
  if (cur && cur.type === 'scene3d' && preset == null) {
    const o = DT.three.newObject(kind, extra); const n = cur.scene.objects.length; if (n) { o.x = ((n % 3) - 1) * 2.2; o.z = -Math.floor(n / 3) * 1.5; }
    cur.scene.objects.push(o); cur.scene.sel = o.id; itab = 'three'; commit(); toast(o.name + ' added to the scene.'); return o;
  }
  const c = newClip('scene3d', null, 5); c.start = Math.max(0, T);
  if (preset != null) { c.scene = presetScene(preset); c.name = P3[preset][0]; }
  else { const o = DT.three.newObject(kind, extra); c.scene.objects.push(o); }
  c.scene.sel = c.scene.objects[0] ? c.scene.objects[0].id : '';
  const t = overTrack(c.start, 5); t.clips.push(c); placeOrLift(c, t);
  sel = c.id; itab = 'three'; commit(); toast('3D scene added. Drag on the preview to look around, Shift-drag to move the object, scroll to zoom.');
  return c;
}
function threeInsp(c) {
  const sc = c.scene, objs = sc.objects; let o = objs.find(x => x.id === sc.sel) || objs[0]; const i = o ? objs.indexOf(o) : -1;
  const K = k => `scene.objects.${i}.${k}`;
  let h = sec('Objects', `<div class="o3list">${objs.map(x => `<div class="o3row${x === o ? ' on' : ''}"><button class="o3n" data-o3sel="${x.id}"><svg class="i"><use href="#cube"/></svg>${esc(x.kind === 'text3d' ? x.text : x.name)}</button><button class="ib" data-o3dup="${x.id}" title="Duplicate" aria-label="Duplicate ${esc(x.name)}"><svg class="i"><use href="#copy"/></svg></button><button class="ib" data-o3del="${x.id}" title="Delete" aria-label="Delete ${esc(x.name)}"><svg class="i"><use href="#trash"/></svg></button></div>`).join('') || '<p class="k">No objects yet.</p>'}</div><div class="frow"><label class="ffield"><span>Add object</span><select class="sel2" data-o3add><option value="">Choose…</option>${DT.three.KINDS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label><button class="btn sm" data-act="imp3d" style="align-self:end"><svg class="i"><use href="#upload"/></svg>Import model</button></div>`);
  if (o) {
    let obj = `<label class="ffield"><span>Name</span><input class="inp" data-k="${K('name')}" value="${esc(o.name)}"></label>`;
    if (o.kind === 'text3d') obj += `<label class="ffield"><span>3D text</span><input class="inp" data-k="${K('text')}" value="${esc(o.text)}" maxlength="80"></label><div class="frow">${selF(K('font'), 'Font', DT.three.fonts().map(([n, k]) => [k, n]), o.font)}${chkF(K('bevel'), 'Rounded edges', o.bevel)}</div>` + slider(c, K('depth'), 'Depth', .02, 2, .01, .35);
    if (o.kind === 'photo') { const imgs = P.media.filter(m => m.kind === 'image'); obj += imgs.length ? selF(K('media'), 'Picture', [['', 'None']].concat(imgs.map(m => [m.id, m.name])), o.media) : '<p class="k">Import a photo in Media to put it on this card.</p>'; }
    if (o.kind === 'model') { const inf = DT.three.modelInfo(o.model); obj += chkF(K('tint'), 'Paint the model with the color below', o.tint);
      if (inf && inf.anims.length) obj += `<div class="frow">${selF(K('anim'), 'Animation', [[-1, 'Still']].concat(inf.anims), o.anim ?? 0)}${chkF(K('aloop'), 'Loop', o.aloop ?? 1)}</div>` + slider(c, K('aspeed'), 'Animation speed', 0, 3, .01, 1, '×') + slider(c, K('aoff'), 'Start at', 0, 10, .01, 0, 's');
      if (inf) obj += `<p class="k" style="margin:4px 0 0">${inf.tris.toLocaleString()} triangles${inf.anims.length ? ', ' + inf.anims.length + ' animation' + (inf.anims.length > 1 ? 's' : '') : ''}.</p>`; }
    h += sec(o.kind === 'text3d' ? '3D text' : 'Object', obj);
    h += sec('Position, rotation and size', slider(c, K('x'), 'Left and right', -12, 12, .01, 0) + slider(c, K('y'), 'Up and down', -8, 8, .01, 0) + slider(c, K('z'), 'Near and far', -20, 8, .01, 0) + slider(c, K('rx'), 'Tilt', -180, 180, .5, 0, '°') + slider(c, K('ry'), 'Turn', -180, 180, .5, 0, '°') + slider(c, K('rz'), 'Roll', -180, 180, .5, 0, '°') + slider(c, K('s'), 'Size', .05, 10, .01, 1) + slider(c, K('sx'), 'Stretch wide', .05, 5, .01, 1) + slider(c, K('sy'), 'Stretch tall', .05, 5, .01, 1) + slider(c, K('sz'), 'Stretch deep', .05, 5, .01, 1));
    h += sec('Material', `<div class="frow"><label class="ffield"><span>Look</span><select class="sel2" data-o3mat>${DT.three.MATS.map(([k, n]) => `<option value="${k}"${k === o.mat ? ' selected' : ''}>${n}</option>`).join('')}</select></label>${colF(K('color'), 'Color', o.color)}</div>` + slider(c, K('metal'), 'Metal', 0, 1, .01, 0) + slider(c, K('rough'), 'Roughness', 0, 1, .01, .4) + `<div class="frow">${colF(K('glowColor'), 'Glow color', o.glowColor || o.color)}<span></span></div>` + slider(c, K('glow'), 'Glow', 0, 6, .05, 0) + slider(c, K('opacity'), 'Opacity', 0, 1, .01, 1) + `<div class="frow">${chkF(K('wire'), 'Wireframe', o.wire)}${chkF(K('flat'), 'Faceted', o.flat)}</div>${chkF(K('cast'), 'Casts a shadow', o.cast)}`);
    const nk = Object.values(o.kf || {}).reduce((a, x) => a + (x ? x.length : 0), 0);
    h += sec('Motion', slider(c, K('spin.x'), 'Spin, tilt', -720, 720, 1, 0, '°/s') + slider(c, K('spin.y'), 'Spin, turn', -720, 720, 1, 0, '°/s') + slider(c, K('spin.z'), 'Spin, roll', -720, 720, 1, 0, '°/s') + slider(c, K('float'), 'Float', 0, 3, .01, 0) + `<div class="qs" style="margin-top:6px"><button class="btn sm" data-act="key3o"><svg class="i"><use href="#diamond"/></svg>Keyframe here</button>${nk ? `<button class="btn sm" data-act="clr3o">Clear ${nk} keys</button>` : ''}</div><p class="k" style="margin:6px 0 0">Keyframe here saves the object's position, rotation and size at the playhead. Move the playhead, change it, keyframe again, and it animates between them.</p>`);
  }
  const cam = sc.camera, nck = Object.values(cam.kf || {}).reduce((a, x) => a + (x ? x.length : 0), 0);
  h += sec('Camera', `<div class="orbpad" data-orb title="Drag to look around the scene"><i style="left:${50 + (((cam.az % 360) + 540) % 360 - 180) / 3.6}%;top:${50 - cam.el / 1.8}%"></i><span>Drag to orbit</span></div>` + slider(c, 'scene.camera.dist', 'Distance', .8, 60, .05, 7) + slider(c, 'scene.camera.az', 'Orbit', -360, 360, .5, 0, '°') + slider(c, 'scene.camera.el', 'Height', -85, 85, .5, 8, '°') + slider(c, 'scene.camera.fov', 'Lens (field of view)', 10, 110, .5, 40, '°') + slider(c, 'scene.camera.tx', 'Look at, left and right', -10, 10, .01, 0) + slider(c, 'scene.camera.ty', 'Look at, up and down', -10, 10, .01, 0) + slider(c, 'scene.camera.orbit', 'Auto orbit', -180, 180, .5, 0, '°/s') + slider(c, 'scene.camera.dolly', 'Push in', -4, 4, .01, 0, '/s') + slider(c, 'scene.camera.shake', 'Handheld shake', 0, 10, .05, 0) + `<div class="qs" style="margin-top:6px"><button class="btn sm" data-act="key3c"><svg class="i"><use href="#diamond"/></svg>Keyframe camera</button>${nck ? `<button class="btn sm" data-act="clr3c">Clear ${nck} keys</button>` : ''}</div>`);
  h += sec('Lights', `<div class="frow">${colF('scene.light.color', 'Main light', sc.light.color)}${chkF('scene.light.shadows', 'Shadows', sc.light.shadows)}</div>` + slider(c, 'scene.light.int', 'Brightness', 0, 8, .05, 2.4) + slider(c, 'scene.light.az', 'Comes from', -180, 180, 1, -35, '°') + slider(c, 'scene.light.el', 'Height', 2, 89, 1, 50, '°') + slider(c, 'scene.light.soft', 'Shadow softness', 0, 20, .1, 4) + `<div class="frow">${colF('scene.rim.color', 'Rim light', sc.rim.color)}<span></span></div>` + slider(c, 'scene.rim.int', 'Rim brightness', 0, 8, .05, 1.4) + slider(c, 'scene.rim.az', 'Rim comes from', -180, 180, 1, 150, '°') + `<div class="frow">${colF('scene.amb.color', 'Sky light', sc.amb.color)}${colF('scene.amb.ground', 'Bounce light', sc.amb.ground)}</div>` + slider(c, 'scene.amb.int', 'Fill', 0, 3, .01, .45) + `<div class="frow">${chkF('scene.env', 'Reflections', sc.env)}<span></span></div>` + slider(c, 'scene.envInt', 'Reflection strength', 0, 3, .01, .9) + slider(c, 'scene.exposure', 'Exposure', .2, 3, .01, 1));
  h += sec('Scene', `<div class="frow">${chkF('scene.ground.on', 'Shadow on the video below', sc.ground.on)}<span></span></div>` + slider(c, 'scene.ground.y', 'Floor height', -6, 2, .01, -1.3) + slider(c, 'scene.ground.opacity', 'Shadow strength', 0, 1, .01, .45) + `<div class="frow">${chkF('scene.bgOn', 'Solid background', !!sc.bg)}${sc.bg ? colF('scene.bg', 'Background', sc.bg) : '<span></span>'}</div><div class="frow">${colF('scene.fogColor', 'Fog color', sc.fogColor || '#000000')}<span></span></div>` + slider(c, 'scene.fog', 'Fog', 0, 2, .01, 0) + '<p class="k" style="margin:6px 0 0">With no background the 3D floats over the clips below, and its shadow lands on them.</p>');
  return h;
}
function threeAct(a, c) {
  if (!c || c.type !== 'scene3d') return false;
  const sc = c.scene, o = sc.objects.find(x => x.id === sc.sel) || sc.objects[0], local = clamp(T - c.start, 0, clen(c));
  if (a === 'key3o' && o) { pushHist(); o.kf ||= {}; const v = DT.three.objAt(o, local); DT.three.OBJK.forEach(k => DT.three.setKey(o.kf, k, local, v[k])); commit(); toast('Keyframe saved at ' + fmt(T) + '.'); return true; }
  if (a === 'clr3o' && o) { pushHist(); o.kf = {}; commit(); return true; }
  if (a === 'key3c') { pushHist(); const cm = sc.camera; cm.kf ||= {}; const v = DT.three.camAt(cm, local); DT.three.CAMK.forEach(k => DT.three.setKey(cm.kf, k, local, v[k])); commit(); toast('Camera keyframe saved at ' + fmt(T) + '.'); return true; }
  if (a === 'clr3c') { pushHist(); sc.camera.kf = {}; commit(); return true; }
  return false;
}
// when an object has keyframes, editing its sliders updates the key at the playhead
function threeKeyEdit(c, k, v) {
  const m = /^scene\.objects\.(\d+)\.(x|y|z|rx|ry|rz|s)$/.exec(k) || /^scene\.camera\.(dist|az|el|fov|tx|ty|tz)$/.exec(k); if (!m) return false;
  const local = clamp(T - c.start, 0, clen(c));
  const tgt = m.length === 3 ? c.scene.objects[+m[1]] : c.scene.camera, key = m.length === 3 ? m[2] : m[1];
  if (!tgt || !tgt.kf || !tgt.kf[key] || !tgt.kf[key].length) return false;
  DT.three.setKey(tgt.kf, key, local, v); return true;
}
// look around the 3D scene right on the preview: drag orbits, Shift-drag moves the object, Alt-drag pans, wheel zooms
function threeNav() {
  const box = $('#canbox');
  box.addEventListener('pointerdown', e => {
    const c = sel && find(sel); if (!c || c.type !== 'scene3d' || itab !== 'three' || e.button !== 0 || e.target.dataset.hd) return;
    e.preventDefault(); e.stopPropagation();
    const sc = c.scene, cam = sc.camera, o = sc.objects.find(x => x.id === sc.sel) || sc.objects[0], x0 = e.clientX, y0 = e.clientY;
    const s0 = {az:cam.az, el:cam.el, tx:cam.tx, ty:cam.ty, ox:o ? o.x : 0, oy:o ? o.y : 0}, mode = e.shiftKey && o ? 'move' : e.altKey ? 'pan' : 'orbit', per = cam.dist / Math.max(200, box.clientHeight) * 1.6;
    pushHist();
    const mv = m => {
      const dx = m.clientX - x0, dy = m.clientY - y0;
      if (mode === 'orbit') { cam.az = Math.round((s0.az - dx * .4) * 10) / 10; cam.el = clamp(Math.round((s0.el + dy * .3) * 10) / 10, -85, 85); }
      else if (mode === 'pan') { const a = cam.az * Math.PI / 180; cam.tx = num(s0.tx - dx * per * Math.cos(a)); cam.ty = num(s0.ty + dy * per); }
      else { const a = cam.az * Math.PI / 180; o.x = num(s0.ox + dx * per * Math.cos(a)); o.y = num(s0.oy - dy * per); }
      requestDraw(); softInsp();
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); markDirty(); renderInsp(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }, true);
  box.addEventListener('wheel', e => {
    const c = sel && find(sel); if (!c || c.type !== 'scene3d' || itab !== 'three') return;
    e.preventDefault(); const cam = c.scene.camera; cam.dist = clamp(num(cam.dist * (e.deltaY > 0 ? 1.08 : .926)), .8, 60); requestDraw(); softInsp(); markDirty();
  }, {passive:false});
}

/* ---------- history, saving ---------- */
const snapState = () => JSON.stringify({tracks:P.tracks, markers:P.markers, w:P.w, h:P.h, bgc:P.bgc, fps:P.fps, main:P.main});
function pushHist() { hist.push(snapState()); if (hist.length > 150) hist.shift(); fut.length = 0; }
function restore(s) { Object.assign(P, JSON.parse(s)); if (sel && !find(sel)) sel = null; R && R.reset(); setupCanvas(); commit(); }
function undo() { if (!hist.length) { toast('Nothing to undo.'); return; } fut.push(snapState()); restore(hist.pop()); }
function redo() { if (!fut.length) { toast('Nothing to redo.'); return; } hist.push(snapState()); restore(fut.pop()); }
function setSaved(k) { const e = $('#savedTag'); if (!e) return; e.className = 'saved' + (k === 'busy' ? ' busy' : k === 'bad' ? ' bad' : ''); e.textContent = k === 'busy' ? 'Saving' : k === 'bad' ? 'Not saved' : 'Saved'; }
function markDirty() { if (!P) return; P.updated = Date.now(); setSaved('busy'); clearTimeout(saveTimer); saveTimer = setTimeout(saveProject, 700); }
async function saveProject() {
  if (!P) return; clearTimeout(saveTimer); P.dur = dur();
  try {
    const first = P.tracks.flatMap(t => t.clips).filter(c => c.type === 'video' || c.type === 'image').sort((x, y) => x.start - y.start).map(c => media.get(c.media)).find(m => m && m.thumb);
    if (first) P.thumb = first.thumb;
  } catch (e) {}
  try { await DT.idb.put('projects', JSON.parse(JSON.stringify(P))); setSaved('ok'); } catch (e) { setSaved('bad'); }
}
function commit() { renderTimeline(); renderInsp(); requestDraw(); markDirty(); if (geOn) renderGE(); }

/* ---------- edit operations ---------- */
function applyAuto(c) {
  const a = P.auto; if (!a || !VIS(c)) return;
  (a.fx || []).forEach(([id, p]) => { if (fxDef(id)) c.fx.push({id, p:Object.assign(U.fxDefaults(id), p), kf:{}}); });
  if (a.look) c.look = a.look;
  if (a.tin) c.tin = {type:a.tin, d:.3}; if (a.tout && a.tout !== 'none') c.tout = {type:a.tout, d:.3};
}
function insertMedia(mid, mode) {
  const m = media.get(mid); if (!m) return; pushHist(); const len = m.kind === 'image' ? 3 : m.dur, c = newClip(m.kind, mid, len); c.start = T;
  if (mode === 'insert') { const t = mainTrack(), cut = t.clips.find(x => T > x.start + .02 && T < cend(x) - .02); if (cut) splitAt(cut, T); t.clips.forEach(x => { if (x.start >= T - 1e-3) x.start += len; }); t.clips.push(c); }
  else { const t = overTrack(T, len); t.clips.push(c); placeOrLift(c, t); }
  sel = c.id; itab = null; commit(); toast(mode === 'insert' ? 'Inserted at the playhead. Later clips moved right.' : 'Added on a layer above, at the playhead.');
}
function addClip(mid, trackId, at, quiet) {
  const m = media.get(mid); if (!m) return;
  if (!quiet) pushHist();
  const len = m.kind === 'image' ? 3 : m.dur, c = newClip(m.kind, mid, len);
  let t = trackId ? tr(trackId) : null;
  if (m.kind === 'audio') { if (at == null) at = audioClipsExist() ? T : 0; if (!t) t = audioTrack(at, len); }
  else { if (!t) t = mainTrack(); if (at == null) at = (t === mainTrack() && !trackId) ? endOf(t) : T; }
  c.start = Math.max(0, at); t.clips.push(c); t = placeOrLift(c, t);
  if (t.id === P.main) applyAuto(c);
  sel = c.id; itab = null;
  if (!quiet) commit(); else { renderTimeline(); renderInsp(); requestDraw(); }
}
const audioClipsExist = () => allClips().some(c => c.type === 'audio');
function used(key) { st.recent = [key, ...st.recent.filter(x => x !== key)].slice(0, 16); DT.saveSettings(); }
function addText(i, at, trackId) {
  const pr = D.TEXTS[i]; pushHist(); const c = newClip('text', null, 3); c.text = tmk(D.TEXT_DEFAULT, pr.t); c.start = Math.max(0, at ?? T);
  let t = trackId ? tr(trackId) : overTrack(c.start, 3); t.clips.push(c); placeOrLift(c, t);
  sel = c.id; itab = 'text'; used('text:' + i); commit(); toast('Text added. Type your words in the panel on the right, or double-click it on the preview.');
}
function addShape(i, at, trackId) {
  const pr = D.SHAPES[i]; pushHist(); const c = newClip('shape', null, 4); c.shape = Object.assign({}, D.SHAPE_DEFAULT, pr.s); c.start = Math.max(0, at ?? T);
  const full = ['fill','gradient','radial','stripes'].includes(pr.s.kind);
  let t = trackId ? tr(trackId) : full ? insertTrack(idx(mainTrack()) + 1, 46) : overTrack(c.start, 4); t.clips.push(c); placeOrLift(c, t);
  sel = c.id; itab = 'shape'; used('shape:' + i); commit(); toast(pr.n + ' added.');
}
function addEffectLayer(fxList, look, at, trackId, name) {
  pushHist(); const start = Math.max(0, at ?? T), len = Math.max(2, Math.min(5, (dur() - start) || 5)), c = newClip('effect', null, len); c.start = start; c.name = name || '';
  (fxList || []).forEach(([id, p]) => { if (fxDef(id)) c.fx.push({id, p:Object.assign(U.fxDefaults(id), p || {}), kf:{}}); });
  if (look) c.look = look;
  let t = trackId ? tr(trackId) : overTrack(start, len); t.clips.push(c); placeOrLift(c, t);
  sel = c.id; itab = 'fx'; commit();
  const beat = c.fx.some(f => +f.p.drive === 1);
  toast('Effect layer added. It changes every layer under it. Drag its edges to set when it plays.' + (beat && !P.markers.length ? ' Detect beats so it hits on the music.' : ''), 5000);
}
function selVisual() { const c = sel && find(sel); return c && VIS(c) ? c : null; }
function needSel(types) { const c = sel && find(sel); if (!c) { toast('Select a clip on the timeline first.'); return null; } if (types && !types.includes(c.type)) { toast('Select a ' + types.join(', ') + ' clip for this.'); return null; } if (locked(c)) { toast('That track is locked.'); return null; } return c; }
function addFx(id, params, quiet, target) {
  const def = fxDef(id); const c = target || needSel(['video','image','text','shape','effect']); if (!c) return false;
  if (!quiet) pushHist();
  const p = Object.assign(U.fxDefaults(id), params || {});
  const ex = c.fx.find(f => f.id === id); if (ex) { ex.p = p; ex.off = false; } else c.fx.push({id, p, kf:{}});
  used('fx:' + id);
  if (!quiet && def.alpha && (c.type === 'video' || c.type === 'image') && !(c.mask && c.mask.type === 13)) { sel = c.id; itab = 'fx'; commit(); toast(def.n + ' shows around see-through parts: titles, stickers, shapes, PNGs and cut-out people. To use it on this clip, open Transform, Mask, and pick Person first.', 9000); }
  else if (!quiet) { sel = c.id; itab = 'fx'; commit(); toast(def.n + ' added to the clip.' + (+p.drive === 1 && !P.markers.length ? ' It hits on a 120 BPM pulse until you detect the beats of your song.' : '') + (def.pro && !isPro() ? ' Pro effect: free to try, Pro to export.' : '')); }
  return true;
}
function applyPreset(i, target) {
  const s = D.PRESETS[i]; const c = target || needSel(['video','image','text','shape','effect']); if (!c) return;
  pushHist(); s.fx.forEach(([id, p]) => addFx(id, p, true, c)); used('preset:' + i); sel = c.id; itab = 'fx'; commit();
  toast(s.n + ' added.' + (s.fx.some(x => +x[1].drive === 1) && !P.markers.length ? ' It hits on beats: detect beats on your song first.' : ''));
}
const prevClip = c => { const t = trackOf(c); return t ? t.clips.find(x => x !== c && x.type !== 'audio' && x.type !== 'effect' && Math.abs(cend(x) - c.start) < .05) : null; };
const nextClip = c => { const t = trackOf(c); return t ? t.clips.find(x => x !== c && x.type !== 'audio' && x.type !== 'effect' && Math.abs(x.start - cend(c)) < .05) : null; };
/* put a transition on a cut: on the clip itself if a clip ends where it starts, else on the clip right after it */
function setXT(id, target) {
  const def = xtDef(id); if (!def) return;
  let c = target || (sel && find(sel));
  if (!c || c.type === 'audio' || c.type === 'effect') { const m = mainTrack(), cuts = m.clips.filter(x => prevClip(x)); c = cuts.sort((x, y) => Math.abs(x.start - T) - Math.abs(y.start - T))[0]; }
  if (!c) { toast('Put two clips next to each other first: a transition plays where one clip ends and the next one starts.', 5000); return; }
  let b = prevClip(c) ? c : nextClip(c);
  if (!b) { toast('This clip has no clip right before or after it on its track. Move two clips together, then add the transition.', 5000); return; }
  pushHist(); b.tx = {type:id, d:(b.tx && b.tx.d) || .5}; used('xt:' + id); sel = b.id; itab = 'anim'; commit();
  toast(def.n + ' added between ' + clipName(prevClip(b)) + ' and the next clip.' + (def.pro && !isPro() ? ' Pro transition: free to try, Pro to export.' : ''));
}
function setTrans(id, where, target) {
  const def = trDef(id); const c = target || needSel(['video','image','text','shape','effect']); if (!c) return;
  pushHist(); if (where !== 'out') c.tin = {type:id, d:c.tin.d || .4}; if (where !== 'in') c.tout = {type:id, d:c.tout.d || .4};
  used('tr:' + id); sel = c.id; itab = 'anim'; commit(); toast(def.n + (where === 'both' ? ' set at the start and end.' : where === 'in' ? ' set at the start.' : ' set at the end.') + (def.pro && !isPro() ? ' Pro transition: free to try, Pro to export.' : ''));
}
function setLook(id, target) {
  const c = target || needSel(['video','image','effect']); if (!c) return;
  pushHist(); c.look = id; c.lookAmt = c.lookAmt ?? 1; used('look:' + id); sel = c.id; itab = 'color'; commit();
}
function splitAt(c, t) {
  if (t <= c.start + .02 || t >= cend(c) - .02) return null;
  const local = t - c.start, cut = srcAt(c, local), c2 = JSON.parse(JSON.stringify(c)); c2.id = uid();
  if (c.curve) { const len = clen(c); c2.speed = Math.max(.01, (c.out - cut) / (len - local)); c.speed = Math.max(.01, (cut - c.in) / local); c.out = cut; c2.in = cut; c.curve = null; c2.curve = null; }
  else if (c.type === 'video' || c.type === 'audio') { c.out = cut; c2.in = cut; } else { c.out = c.in + local * c.speed; c2.in = c.out; }
  c2.start = t;
  for (const k in c.kf) { const ks = c.kf[k]; c.kf[k] = ks.filter(x => x.t <= local); c2.kf[k] = ks.filter(x => x.t >= local).map(x => Object.assign({}, x, {t:x.t - local})); }
  c2.fx.forEach(f => { for (const k in (f.kf || {})) f.kf[k] = f.kf[k].filter(x => x.t >= local).map(x => Object.assign({}, x, {t:x.t - local})); });
  c.fx.forEach(f => { for (const k in (f.kf || {})) f.kf[k] = f.kf[k].filter(x => x.t <= local); });
  c.tout = {type:'none', d:.4}; c2.tin = {type:'none', d:.4}; delete c2.tx;
  const t2 = trackOf(c); t2.clips.splice(t2.clips.indexOf(c) + 1, 0, c2);
  return c2;
}
function clipAtPlayhead() { let c = sel && find(sel); if (c && T > c.start && T < cend(c)) return c; const m = mainTrack(); return m.clips.concat(...P.tracks.filter(t => t !== m).map(t => t.clips)).find(x => T > x.start && T < cend(x)); }
function split() {
  const c = clipAtPlayhead(); if (!c) { toast('Move the playhead over a clip to split it.'); return; }
  if (locked(c)) { toast('That track is locked.'); return; }
  pushHist(); const c2 = splitAt(c, T); if (!c2) { hist.pop(); toast('Too close to the clip edge to split.'); return; }
  sel = c2.id; commit();
}
function del(rip) {
  if (msel.size) { const ids = new Set([...msel, sel].filter(Boolean)), list = allClips().filter(c => ids.has(c.id) && !locked(c)); if (!list.length) return; pushHist();
    list.sort((a, b) => b.start - a.start).forEach(c => { const t = trackOf(c), len = clen(c), end = cend(c); t.clips.splice(t.clips.indexOf(c), 1); if (rip || ripple || t.id === P.main) t.clips.forEach(o => { if (o.start >= end - 1e-3) o.start -= len; }); });
    msel.clear(); sel = null; commit(); toast(list.length + ' clips deleted.'); return; }
  const c = sel && find(sel); if (!c) return; if (locked(c)) { toast('That track is locked.'); return; }
  pushHist(); const t = trackOf(c), len = clen(c), end = cend(c);
  t.clips.splice(t.clips.indexOf(c), 1);
  if (rip || ripple || t.id === P.main) t.clips.forEach(o => { if (o.start >= end - 1e-3) o.start -= len; });
  sel = null; commit();
}
function rippleTrim(head) {
  const pick = sel && find(sel), t = pick ? trackOf(pick) : mainTrack(), c = t.clips.find(x => T > x.start + .02 && T < cend(x) - .02); if (!c) { toast('Put the playhead inside a clip.'); return; } if (locked(c)) return;
  pushHist(); const sp = c.speed, rip = t.id === P.main || ripple;
  if (head) { const cut = T - c.start, st0 = c.start, oldEnd = cend(c); c.in += cut * sp; if (rip) { t.clips.forEach(o => { if (o !== c && o.start >= oldEnd - 1e-3) o.start -= cut; }); c.start = st0; } else c.start = T; }
  else { const cut = cend(c) - T, end = cend(c); c.out = c.in + (T - c.start) * sp; if (rip) t.clips.forEach(o => { if (o !== c && o.start >= end - 1e-3) o.start -= cut; }); }
  commit(); toast(head ? 'Trimmed the start to the playhead' + (rip ? ' and closed the gap.' : '.') : 'Trimmed the end to the playhead' + (rip ? ' and closed the gap.' : '.'));
}
function dup() { const c = sel && find(sel); if (!c) return; pushHist(); const c2 = JSON.parse(JSON.stringify(c)); c2.id = uid(); c2.start = cend(c); const t = trackOf(c); t.clips.push(c2); resolveOverlap(c2); sel = c2.id; commit(); }
function paste() {
  if (!clipboard) return; pushHist(); const c2 = JSON.parse(clipboard); c2.id = uid(); c2.start = T;
  const cur = sel && find(sel); let t = cur ? trackOf(cur) : (VIS(c2) ? overTrack(T, clen(c2)) : audioTrack(T, clen(c2)));
  t.clips.push(c2); placeOrLift(c2, t); sel = c2.id; commit();
}
function toggleMarker() { const i = P.markers.findIndex(m => Math.abs(m.t - T) < 4 / pxs); pushHist(); if (i >= 0) P.markers.splice(i, 1); else { P.markers.push({t:T, k:'user'}); P.markers.sort((a, b) => a.t - b.t); } commit(); }
async function freeze() {
  const inside = x => x.type === 'video' && T >= x.start - 1e-3 && T < cend(x) - .02;
  let c = sel && find(sel); if (!c || !inside(c)) c = allClips().find(inside);
  if (!c) { toast('Put the playhead over a video clip to freeze a frame.'); return; }
  if (locked(c)) { toast('That track is locked.'); return; }
  const e = elFor(c); syncMedia(T, false);
  await new Promise(r => { if (e.el.readyState >= 2 && !e.el.seeking) r(); else { e.el.addEventListener('seeked', r, {once:true}); setTimeout(r, 1500); } });
  const v = e.el; if (!v.videoWidth) { toast('The frame is not ready yet. Try again.'); return; }
  const cnv = document.createElement('canvas'); cnv.width = v.videoWidth; cnv.height = v.videoHeight; cnv.getContext('2d').drawImage(v, 0, 0);
  const blob = await new Promise(r => cnv.toBlob(r, 'image/png')); if (!blob) return;
  const m = await registerMedia(blob, 'Freeze ' + fmt(T, false) + '.png', 'image', null, true);
  pushHist(); const t = trackOf(c), c2 = splitAt(c, T), fr = newClip('image', m.id, 2);
  ['x','y','scale','rot','opacity','fit','blend','look','lookAmt','radius','bw','bc'].forEach(k => fr[k] = JSON.parse(JSON.stringify(c[k])));
  fr.color = JSON.parse(JSON.stringify(c.color)); fr.crop = JSON.parse(JSON.stringify(c.crop)); fr.fx = JSON.parse(JSON.stringify(c.fx)); fr.start = T;
  t.clips.forEach(o => { if (o !== fr && o.start >= T - 1e-3) o.start += 2; });
  t.clips.push(fr);
  sel = fr.id; commit(); toast('Frame frozen for 2 seconds. Drag its edge to change the length.');
}
function detachAudio() {
  const c = sel && find(sel); if (!c || c.type !== 'video') { toast('Select a video clip first.'); return; }
  const m = media.get(c.media); if (m && m.env && !m.hasAudio) { toast('This clip has no sound.'); return; }
  pushHist(); const a = newClip('audio', c.media, c.out); Object.assign(a, {in:c.in, out:c.out, speed:c.speed, curve:c.curve ? c.curve.slice() : null, start:c.start, volume:c.volume});
  const t = audioTrack(a.start, clen(a)); t.clips.push(a);
  c.detached = true; sel = a.id; commit(); toast('Audio moved to ' + t.name + '. The video clip is now silent.');
}
function select(id) {
  if (sel === id) { renderInsp(); return; }
  sel = id; kfSel = null; itab = null; geSel.clear(); geActive = null;
  $$('#tracks .clip').forEach(el => el.classList.toggle('sel', el.dataset.clip === id)); renderInsp(); updateXf();
  if (geOn) { const c = geClip(); if (c) { const f = geProps(c).find(p => p.ks().length); geActive = f ? f.id : null; } renderGE(); }
}

/* ---------- beats, autocut, scenes, loudness ---------- */
let lastBpm = 120;
function beatsFromClip(c, mode = 'strong') {
  const m = media.get(c.media);
  if (!m || !m.env) { toast(m && m.kind !== 'image' ? 'Still reading the audio. Try again in a moment.' : 'Select a song or a video with sound.'); return null; }
  // strong: kick-drum hits from the low band, spaced out. every: all onsets across low, mid and high bands
  const strong = mode !== 'every', bd = m.bands, n = m.env.length, on = new Float32Array(n);
  const srcs = bd ? (strong ? [[bd[1], 1]] : [[bd[1], 1], [bd[2], .8], [bd[3], .7], [bd[0], .5]]) : [[m.env, 1]];
  for (const [arr, w] of srcs) for (let i = 1; i < n; i++) on[i] += Math.max(0, (arr[i] || 0) - (arr[i - 1] || 0)) * w;
  const W = strong ? 40 : 18, pre = new Float32Array(n + 1); let sum = 0; for (let i = 0; i < n; i++) { sum += on[i]; pre[i + 1] = sum; }
  const a0 = Math.floor(c.in * 100), a1 = Math.min(n - 1, Math.ceil(c.out * 100)); let max = 0; for (let i = a0; i < a1; i++) max = Math.max(max, on[i]);
  const k1 = strong ? 2.1 : 1.35, k2 = strong ? .2 : .05, gap = strong ? 28 : 9;
  const out = []; let last = -999;
  for (let i = Math.max(1, a0); i < a1; i++) { const lo = Math.max(0, i - W), hi = Math.min(n, i + W), mean = (pre[hi] - pre[lo]) / (hi - lo); if (on[i] > mean * k1 + max * k2 && on[i] >= on[i - 1] && on[i] >= (on[i + 1] || 0) && i - last >= gap) { out.push(i / 100); last = i; } }
  let best = 0, lag = 50; for (let L2 = 30; L2 <= 100; L2++) { let s2 = 0; for (let i = a0; i + L2 < a1; i++) s2 += on[i] * on[i + L2]; if (s2 > best) { best = s2; lag = L2; } }
  return {beats:out, bpm:Math.round(6000 / lag)};
}
function detectBeats(mode = 'strong') {
  if (!DT.has('beatsync')) { DT.lockToast('beatsync'); return; }
  let c = sel && find(sel); if (!c || (c.type !== 'audio' && c.type !== 'video')) c = allClips().find(x => x.type === 'audio') || allClips().find(x => x.type === 'video');
  if (!c) { toast('Add a song first, then detect beats.'); return; }
  const r = beatsFromClip(c, mode); if (!r) return;
  pushHist(); P.markers = P.markers.filter(m => m.k !== 'beat' || m.t < c.start || m.t > cend(c));
  r.beats.forEach(s => P.markers.push({t:c.start + (s - c.in) / c.speed, k:'beat'})); P.markers.sort((a, b) => a.t - b.t); lastBpm = r.bpm; commit();
  toast(mode === 'every' ? `Found ${r.beats.length} hits in ${media.get(c.media).name}, including snares and hi-hats. About ${r.bpm} BPM.` : `Found ${r.beats.length} strong beats in ${media.get(c.media).name}, about ${r.bpm} BPM. Clips snap to them now.`);
}
function beatGrid(bpm, from) {
  bpm = clamp(+bpm || 120, 40, 240); from = from ?? T; const end = Math.max(dur(), from + 20); pushHist();
  P.markers = P.markers.filter(m => m.k !== 'beat' || m.t < from);
  for (let t = from; t <= end; t += 60 / bpm) P.markers.push({t, k:'beat'});
  P.markers.sort((a, b) => a.t - b.t); commit(); toast('Beat grid added at ' + bpm + ' BPM.');
}
function autocut1(level) {
  if (!DT.has('autocut1')) { DT.lockToast('autocut1'); return; }
  const c = needSel(['video','audio']); if (!c) return;
  const m = media.get(c.media); if (!m || !m.env) { toast('Still reading the audio. Try again in a moment.'); return; }
  const env = m.env, a0 = Math.floor(c.in * 100), a1 = Math.min(env.length, Math.ceil(c.out * 100)); let max = 0; for (let i = a0; i < a1; i++) max = Math.max(max, env[i]);
  if (!max) { toast('This clip has no sound to analyse.'); return; }
  const thr = max * level, sil = []; let runStart = -1;
  for (let i = a0; i <= a1; i++) { const q = i < a1 && env[i] < thr; if (q && runStart < 0) runStart = i; if (!q && runStart >= 0) { if (i - runStart >= 35) sil.push([runStart / 100 + .08, i / 100 - .08]); runStart = -1; } }
  if (!sil.length) { toast('No silent parts found. Try the stricter setting.'); return; }
  const keep = []; let cur = c.in; sil.forEach(([s, e]) => { if (s > cur + .05) keep.push([cur, s]); cur = Math.max(cur, e); }); if (c.out > cur + .05) keep.push([cur, c.out]);
  pushHist(); const t = trackOf(c), i0 = t.clips.indexOf(c), oldEnd = cend(c); t.clips.splice(i0, 1);
  let at = c.start; const parts = keep.map(([a, b]) => { const n = JSON.parse(JSON.stringify(c)); n.id = uid(); n.in = a; n.out = b; n.curve = null; n.kf = {}; n.start = at; at += (b - a) / n.speed; return n; });
  t.clips.splice(i0, 0, ...parts); const removed = oldEnd - at; t.clips.forEach(o => { if (!parts.includes(o) && o.start >= oldEnd - 1e-3) o.start -= removed; });
  sel = parts[0] ? parts[0].id : null; commit(); toast(`Removed ${sil.length} silent ${sil.length === 1 ? 'part' : 'parts'}, ${removed.toFixed(1)} seconds shorter.`);
}
function autocut2() {
  if (!DT.has('autocut2')) { DT.lockToast('autocut2'); return; }
  const c = needSel(['video','image','audio']); if (!c) return;
  const pts = P.markers.filter(m => m.t > c.start + .05 && m.t < cend(c) - .05).map(m => m.t);
  if (!pts.length) { toast('No beat markers inside this clip. Detect beats on your song first.'); return; }
  pushHist(); let cur = c, n = 0; pts.forEach(t => { const c2 = splitAt(cur, t); if (c2) { cur = c2; n++; } });
  commit(); toast(`Cut into ${n + 1} pieces on the beat.`);
}
async function sceneDetect() {
  if (!DT.has('scenedetect')) { DT.lockToast('scenedetect'); return; }
  const c = needSel(['video']); if (!c) return; const m = media.get(c.media);
  toast('Looking for camera cuts…', 20000);
  const v = document.createElement('video'); v.muted = true; v.src = m.url; await new Promise(r => { v.onloadeddata = r; setTimeout(r, 4000); });
  const g = document.createElement('canvas'); g.width = 48; g.height = 27; const x = g.getContext('2d', {willReadFrequently:true});
  const step = .1, cuts = []; let prev = null;
  for (let s = c.in; s < c.out; s += step) {
    v.currentTime = s; await new Promise(r => { const tm = setTimeout(r, 800); v.onseeked = () => { clearTimeout(tm); r(); }; });
    x.drawImage(v, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data, h = new Float32Array(48);
    for (let i = 0; i < d.length; i += 4) { h[(d[i] >> 4)] += 1; h[16 + (d[i + 1] >> 4)] += 1; h[32 + (d[i + 2] >> 4)] += 1; }
    if (prev) { let diff = 0; for (let i = 0; i < 48; i++) diff += Math.abs(h[i] - prev[i]); diff /= 48 * 27 * 3 * 2; if (diff > .32 && (!cuts.length || s - cuts[cuts.length - 1] > .5)) cuts.push(s); }
    prev = h;
  }
  v.removeAttribute('src'); v.load();
  if (!cuts.length) { toast('No camera cuts found in this clip.'); return; }
  pushHist(); let cur = c, n = 0; cuts.forEach(s => { const t = cur.start + (s - cur.in) / cur.speed; const c2 = splitAt(cur, t); if (c2) { cur = c2; n++; } });
  commit(); toast(`Found ${cuts.length} camera cuts. Split into ${n + 1} clips.`);
}
function loudnessMatch() {
  if (!DT.has('loudness')) { DT.lockToast('loudness'); return; }
  const list = allClips().filter(c => (c.type === 'audio' || (c.type === 'video' && !c.detached)) && media.get(c.media) && media.get(c.media).env);
  if (!list.length) { toast('No clips with sound yet.'); return; }
  pushHist(); let n = 0;
  list.forEach(c => { const env = media.get(c.media).env, a = Math.floor(c.in * 100), b = Math.min(env.length, Math.ceil(c.out * 100)); let s = 0, k = 0; for (let i = a; i < b; i++) { if (env[i] > .005) { s += env[i] * env[i]; k++; } } if (!k) return; const rms = Math.sqrt(s / k); c.volume = num(clamp(.12 / rms, .1, 2)); n++; });
  commit(); toast(`Matched the loudness of ${n} clips.`);
}

/* ---------- timeline ---------- */
function rulerHTML(d) {
  const steps = [.1,.25,.5,1,2,5,10,15,30,60,120], s2 = steps.find(s => s * pxs >= 80) || 120, sub = s2 >= 1 ? s2 / 4 : s2 / 5; let h = '';
  for (let t = 0; t <= d + 1e-6; t += sub) { const big = Math.abs(t / s2 - Math.round(t / s2)) < 1e-6; h += `<i class="tk${big ? ' big' : ''}" style="left:${t * pxs}px">${big ? `<span>${s2 < 1 ? t.toFixed(s2 < .5 ? 2 : 1) + 's' : fmt(t, false)}</span>` : ''}</i>`; }
  P.markers.forEach(m => { h += `<i class="${m.k === 'beat' ? 'bm' : 'um'}" style="left:${m.t * pxs}px"></i>`; });
  if (P.range && P.range.out > P.range.in) h += `<i class="rng" style="left:${P.range.in * pxs}px;width:${(P.range.out - P.range.in) * pxs}px" title="In ${fmt(P.range.in)} to Out ${fmt(P.range.out)}"></i>`;
  return h;
}
function clipName(c) {
  const m = media.get(c.media);
  if (c.type === 'text') return c.text.s || 'Text';
  if (c.type === 'shape') return (D.SHAPE_PATHS[c.shape.kind] || [])[0] || (D.SHAPES.find(s => s.s.kind === c.shape.kind) || {n:'Shape'}).n;
  if (c.type === 'compound') return c.name || 'Compound clip';
  if (c.type === 'scene3d') return c.name || (c.scene && c.scene.objects[0] ? '3D: ' + c.scene.objects.map(o => o.kind === 'text3d' ? o.text : o.name).slice(0, 3).join(', ') : '3D scene');
  if (c.type === 'effect') return c.name || (c.fx.length ? c.fx.map(f => (fxDef(f.id) || {n:f.id}).n).join(' + ') : c.look !== 'none' ? U.lookDef(c.look).n : 'Effect layer');
  return m ? m.name : 'Missing media';
}
const ICONS = {video:'film', image:'image', audio:'note', text:'type', shape:'shape', effect:'spark'};
function clipHTML(c) {
  const m = media.get(c.media), len = clen(c), w = Math.max(6, len * pxs);
  const b = [];
  if (c.curve) b.push('curve'); else if (c.speed !== 1) b.push(+c.speed.toFixed(2) + 'x');
  if (c.type !== 'effect' && c.fx.length) b.push(c.fx.length + ' fx'); if (c.look && c.look !== 'none' && c.type !== 'effect') b.push('look'); if (c.detached) b.push('muted');
  if ([...c.fx.map(f => fxDef(f.id)), trDef(c.tin.type), trDef(c.tout.type), c.tx && xtDef(c.tx.type)].some(d => d && d.pro)) b.push('Pro');
  const tin = c.tin.type !== 'none' ? Math.min(c.tin.d, len / 2) * pxs : 0, tout = c.tout.type !== 'none' ? Math.min(c.tout.d, len / 2) * pxs : 0;
  const bgs = (c.type === 'image' && m && m.thumb) ? `background-image:url(${m.thumb});` : '';
  const kts = [...new Set(Object.values(c.kf).flat().concat(c.fx.flatMap(f => Object.values(f.kf || {}).flat())).map(k => +k.t.toFixed(3)))];
  return `<div class="clip ${c.type}${sel === c.id || msel.has(c.id) ? ' sel' : ''}" data-clip="${c.id}" style="left:${c.start * pxs}px;width:${w}px;${bgs}">${c.type === 'video' ? `<canvas class="fs" data-fs="${c.id}"></canvas>` : ''}${c.type === 'audio' || c.type === 'video' ? `<canvas class="wf" data-wf="${c.id}"></canvas>` : ''}${tin ? `<span class="tin" style="width:${tin}px"></span>` : ''}${tout ? `<span class="tout" style="width:${tout}px"></span>` : ''}<span class="cl"><svg class="i"><use href="#${ICONS[c.type]}"/></svg>${esc(String(clipName(c)).replace(/\n/g, ' '))}</span><span class="badges">${b.map(x => `<i${x === 'Pro' ? ' class="pro"' : ''}>${x}</i>`).join('')}</span>${kts.map(t => `<b class="kd" style="left:${t * pxs}px"></b>`).join('')}<span class="h l" data-h="l"></span><span class="h r" data-h="r"></span></div>`;
}
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('[data-txc]'); if (!b) return; e.stopPropagation(); e.preventDefault(); sel = b.dataset.txc; itab = 'anim'; commit(); setTimeout(() => { const s2 = [...document.querySelectorAll('#insp .isec')].find(x => /Transition from/.test(x.textContent)); if (s2) s2.scrollIntoView({block:'nearest'}); }, 30); }, true);
function renderTimeline() {
  if (!P) return;
  const d = Math.max(dur() + 15, 30);
  $('#tlinner').style.width = d * pxs + 'px';
  $('#tlheads').innerHTML = P.tracks.map(t => `<div class="th${t.id === P.main ? ' main' : ''}" data-tid="${t.id}" style="height:${t.h}px"><span class="tn" title="Double-click to rename">${esc(tname(t))}</span>${t.id === P.main ? '<i class="mainb" title="Main track: new videos line up here">Main</i>' : ''}<span class="tbtns"><button class="ib" data-tlock="${t.id}" title="${t.lock ? 'Unlock' : 'Lock'} track" aria-pressed="${t.lock}"><svg class="i"><use href="#lock"/></svg></button><button class="ib" data-thide="${t.id}" title="${t.hide ? 'Show' : 'Hide'} track" aria-pressed="${t.hide}"><svg class="i"><use href="#eye"/></svg></button><button class="ib" data-tmute="${t.id}" title="${t.mute ? 'Unmute' : 'Mute'} track" aria-pressed="${t.mute}"><svg class="i"><use href="#${t.mute ? 'mute' : 'vol'}"/></svg></button></span><i class="tres" data-tres="${t.id}" title="Drag to resize"></i></div>`).join('') + '<div class="th add"><button class="tb" id="bAddTrack2"><svg class="i"><use href="#plus"/></svg><span>Add track</span></button></div>';
  $('#truler').innerHTML = rulerHTML(d);
  $('#tracks').innerHTML = P.tracks.map(t => `<div class="trk${t.hide ? ' hid' : ''}${t.lock ? ' lk' : ''}${t.id === P.main ? ' main' : ''}" data-track="${t.id}" style="height:${t.h}px">${t.clips.map(clipHTML).join('')}${txPairs(t.clips).map(q => `<button class="txb${q.def.pro ? ' pro' : ''}" data-txc="${q.b.id}" style="left:${q.t0 * pxs}px;width:${Math.max(16, q.d * pxs)}px" title="${esc(q.def.n)}, ${num(q.d)} s. Click to change." aria-label="Transition: ${esc(q.def.n)}"><svg class="i"><use href="#trans"/></svg></button>`).join('')}</div>`).join('') + '<div class="trk newtrk" data-newtrack="1"><span>Drop here to make a new track</span></div>';
  drawStrips(); drawWaves(); updateTime(); cleanupEls();
  $('#bUndo').disabled = !hist.length; $('#bRedo').disabled = !fut.length;
}
function drawWaves() {
  $$('#tracks canvas.wf').forEach(cnv => {
    const c = find(cnv.dataset.wf), m = c && media.get(c.media); if (!m || !m.env || (c.type === 'video' && !m.hasAudio)) return;
    const w = cnv.clientWidth, h = cnv.clientHeight; if (!w || !h) return;
    cnv.width = Math.min(8000, w); cnv.height = h; const g = cnv.getContext('2d'), sx = cnv.width / w;
    let max = 0; for (const v of m.env) max = Math.max(max, v); if (!max) return;
    g.fillStyle = c.type === 'video' ? 'rgba(255,255,255,.65)' : (getComputedStyle(document.documentElement).getPropertyValue('--s').trim() || '#9ad7ff');
    const top = c.type === 'video' ? h * .66 : 16, hh = h - top - 2;
    for (let x = 0; x < cnv.width; x += 2) { const s = srcAt(c, (x / sx) / pxs), v = (m.env[Math.floor(s * 100)] || 0) / max, bh = Math.max(1, v * hh); g.fillRect(x, top + (hh - bh) / 2, 1.5, bh); }
  });
}
const xToT = x => (x - $('#tlinner').getBoundingClientRect().left) / pxs;
let snapLine = null;
function snapPoints(c) { if (!snapOn) return []; const p = [0, T]; P.markers.forEach(m => p.push(m.t)); allClips().forEach(o => { if (o !== c) p.push(o.start, cend(o)); }); return p; }
function snapT(t, pts) { const lim = 8 / pxs; let best = null, bd = lim; for (const p of pts) { const d = Math.abs(p - t); if (d < bd) { bd = d; best = p; } } return best; }
function showSnap(t) { if (t == null) { if (snapLine) snapLine.remove(); snapLine = null; return; } if (!snapLine) { snapLine = document.createElement('div'); snapLine.className = 'snapline'; $('#tlinner').appendChild(snapLine); } snapLine.style.left = t * pxs + 'px'; }
function startDrag(e, c, h) {
  if (locked(c)) { toast('That track is locked.'); return; }
  e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, orig = {start:c.start, in:c.in, out:c.out}, t0 = trackOf(c), pts = snapPoints(c), sp = c.speed;
  const others = t0.clips.filter(o => o !== c);
  const prevEnd = others.filter(o => cend(o) <= orig.start + 1e-3).reduce((m, o) => Math.max(m, cend(o)), 0);
  const nextStart = others.filter(o => o.start >= cend(c) - 1e-3).reduce((m, o) => Math.min(m, o.start), Infinity);
  const lim = c.type === 'video' || c.type === 'audio', mmax = lim ? (media.get(c.media) || {dur:c.out}).dur : Infinity;
  let moved = false, frame = 0, lastEv = null, toNew = false; pushHist();
  const group = !h && msel.size > 1 && msel.has(c.id) ? allClips().filter(o => msel.has(o.id) && !locked(o)).map(o => ({o, s:o.start})) : null, slip = !h && !group && e.altKey && lim;
  const el = () => $(`#tracks [data-clip="${c.id}"]`);
  const apply = () => {
    frame = 0; const ev = lastEv, dxs = (ev.clientX - x0) / pxs; let snapped = null;
    if (group) { const mn = Math.min(...group.map(g => g.s)); let dd = Math.max(-mn, dxs); const s1 = snapT(c.start - (c.start - orig.start) + dd, pts); if (s1 != null) { dd = s1 - orig.start; snapped = s1; } group.forEach(g => { g.o.start = Math.max(0, g.s + dd); const d2 = $(`#tracks [data-clip="${g.o.id}"]`); if (d2) d2.style.left = g.o.start * pxs + 'px'; }); showSnap(snapped); requestDraw(); $('#tlHint').textContent = `Moving ${group.length} clips, ${dd >= 0 ? '+' : ''}${dd.toFixed(2)} s`; return; }
    if (slip) { const len = clen(c); c.in = clamp(orig.in - dxs * sp, 0, Math.max(0, mmax - len * sp)); c.out = c.in + len * sp; const d2 = el(); if (d2) { const fs = d2.querySelector('canvas.fs'); if (fs) drawStrip(fs); } requestDraw(); $('#tlHint').textContent = `Slip: source starts at ${fmt(c.in)}`; return; }
    if (h === 'l') {
      let ns = orig.start + dxs; const s = snapT(ns, pts); if (s != null) { ns = s; snapped = s; }
      ns = Math.max(ns, prevEnd, 0); let ni = orig.in + (ns - orig.start) * sp;
      if (lim && ni < 0) { ni = 0; ns = orig.start - orig.in / sp; }
      if (ni > orig.out - .05 * sp) { ni = orig.out - .05 * sp; ns = orig.start + (ni - orig.in) / sp; }
      c.start = ns; c.in = ni;
    } else if (h === 'r') {
      let ne = orig.start + (orig.out - orig.in) / sp + dxs; const s = snapT(ne, pts); if (s != null) { ne = s; snapped = s; }
      ne = Math.min(ne, nextStart); c.out = clamp(orig.in + (ne - orig.start) * sp, orig.in + .05 * sp, mmax);
    } else {
      let ns = Math.max(0, orig.start + dxs); const len = clen(c), s1 = snapT(ns, pts), s2 = snapT(ns + len, pts);
      if (s1 != null && (s2 == null || Math.abs(s1 - ns) <= Math.abs(s2 - len - ns))) { ns = s1; snapped = s1; } else if (s2 != null) { ns = s2 - len; snapped = s2; }
      c.start = Math.max(0, ns);
      const hit = document.elementFromPoint(ev.clientX, ev.clientY), te = hit && hit.closest('.trk');
      toNew = !!(te && te.dataset.newtrack); $$('#tracks .newtrk').forEach(x => x.classList.toggle('drop', toNew));
      if (te && te.dataset.track) { const nt = tr(te.dataset.track), ot = trackOf(c); if (nt && nt !== ot && !nt.lock) { ot.clips.splice(ot.clips.indexOf(c), 1); nt.clips.push(c); renderTimeline(); } }
    }
    const d = el(); if (d) { d.style.left = c.start * pxs + 'px'; d.style.width = Math.max(6, clen(c) * pxs) + 'px'; if (h && c.type === 'video') { const fs = d.querySelector('canvas.fs'); if (fs) drawStrip(fs); } }
    showSnap(snapped); if (T >= c.start && T < cend(c)) requestDraw();
    $('#tlHint').textContent = h ? `${h === 'l' ? 'Start' : 'End'} ${fmt(h === 'l' ? c.start : cend(c))}, length ${fmt(clen(c))}` : `Start ${fmt(c.start)}${toNew ? ', release for a new track' : ''}`;
  };
  const mv = ev => { if (!moved && Math.abs(ev.clientX - x0) < 3 && Math.abs(ev.clientY - y0) < 3) return; moved = true; lastEv = ev; if (!frame) frame = requestAnimationFrame(apply); };
  const up = () => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); showSnap(null); if (frame) { cancelAnimationFrame(frame); apply(); }
    $('#tlHint').textContent = hintText;
    if (!moved) { hist.pop(); return; }
    if (group) { group.forEach(g => resolveOverlap(g.o)); commit(); return; }
    if (slip) { commit(); return; }
    if (!h) {
      const t = trackOf(c);
      if (toNew) { t.clips.splice(t.clips.indexOf(c), 1); const n = insertTrack(c.type === 'audio' ? P.tracks.length : 0, t.h); n.clips.push(c); toast(c.type === 'audio' ? 'New track added at the bottom.' : 'New track added at the top, so it sits over everything.'); }
      else placeOrLift(c, t);
    }
    commit();
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
const hintText = 'Drag clips between tracks, drop effects on empty space for an effect layer. Ctrl K finds anything.';
function trackMenu(x, y, t) {
  const m = $('#ctx'), i = idx(t);
  m.innerHTML = [['rename','Rename track'],['above','Add track above'],['below','Add track below'],['main','Make this the main track'],['up','Move up'],['down','Move down'],['sep'],['deltrack','Delete track']].map(([k, n]) => k === 'sep' ? '<hr>' : `<button data-tk="${k}"${(k === 'up' && !i) || (k === 'down' && i === P.tracks.length - 1) || (k === 'main' && t.id === P.main) ? ' disabled' : ''}><span>${n}</span><kbd></kbd></button>`).join('');
  m.hidden = false; const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
  m.onclick = ev => {
    const b = ev.target.closest('[data-tk]'); if (!b) return; m.hidden = true; m.onclick = null; const k = b.dataset.tk;
    if (k === 'rename') { renameTrack(t); return; }
    pushHist();
    if (k === 'above') insertTrack(i); if (k === 'below') insertTrack(i + 1); if (k === 'main') P.main = t.id;
    if (k === 'up' && i > 0) { P.tracks.splice(i, 1); P.tracks.splice(i - 1, 0, t); }
    if (k === 'down' && i < P.tracks.length - 1) { P.tracks.splice(i, 1); P.tracks.splice(i + 1, 0, t); }
    if (k === 'deltrack') { if (P.tracks.length < 2) { hist.pop(); toast('A project needs at least one track.'); return; } P.tracks.splice(i, 1); if (P.main === t.id) P.main = P.tracks[Math.min(i, P.tracks.length - 1)].id; if (sel && !find(sel)) sel = null; }
    commit();
  };
}
function renameTrack(t) {
  const el = $(`#tlheads [data-tid="${t.id}"] .tn`); if (!el) return;
  el.innerHTML = `<input class="tnin" value="${esc(tname(t))}" aria-label="Track name">`; const inp = el.querySelector('input'); inp.focus(); inp.select();
  const done = ok => { if (ok && inp.value.trim()) { pushHist(); t.name = inp.value.trim().slice(0, 30); markDirty(); } renderTimeline(); };
  inp.onkeydown = ev => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); ev.stopPropagation(); };
  inp.onblur = () => done(true);
}


/* ---------- compound clips: many clips become one, so effects, masks and moves apply to all of them ---------- */
function makeCompound() {
  const ids = new Set([sel, ...msel].filter(Boolean)); const list = allClips().filter(c => ids.has(c.id) && c.type !== 'audio');
  if (!list.length) { toast('Select one or more clips first. Shift-click adds clips to the selection.'); return; }
  if (list.some(c => locked(c))) { toast('One of those clips is on a locked track.'); return; }
  pushHist();
  const s0 = Math.min(...list.map(c => c.start)), e1 = Math.max(...list.map(c => cend(c)));
  const byTrack = new Map(); list.forEach(c => { const t = trackOf(c); if (!byTrack.has(t)) byTrack.set(t, []); byTrack.get(t).push(c); });
  const order = [...byTrack.keys()].sort((a, b) => idx(a) - idx(b)), top = order[0];
  const tracks = order.map((t, i) => ({id:'s' + uid(), name:t.name || 'Track ' + (i + 1), h:t.h, mute:t.mute, hide:0, lock:0, clips:byTrack.get(t).map(c => Object.assign(c, {start:c.start - s0}))}));
  order.forEach(t => { t.clips = t.clips.filter(c => !ids.has(c.id)); });
  const cc = newClip('compound', null, e1 - s0); cc.start = s0; cc.comp = {tracks}; cc.name = 'Compound ' + (allClips().filter(x => x.type === 'compound').length + 1);
  top.clips.push(cc); top.clips.sort((a, b) => a.start - b.start);
  sel = cc.id; msel.clear(); itab = 'fx'; commit();
  toast(`${list.length} clip${list.length > 1 ? 's are' : ' is'} now one compound clip. Effects, masks and moves apply to all of it. Right-click, Break apart to edit inside.`);
}
function breakCompound() {
  const c = sel && find(sel); if (!c || c.type !== 'compound') { toast('Select a compound clip first.'); return; }
  pushHist(); const home = trackOf(c), base = idx(home); home.clips = home.clips.filter(x => x !== c);
  const off = c.start - (c.in || 0), end = cend(c);
  c.comp.tracks.forEach((st, i) => {
    let t = i === 0 ? home : (P.tracks[base + i] && !P.tracks[base + i].lock ? P.tracks[base + i] : insertTrack(base + i, st.h || 46));
    st.clips.forEach(x => { x.start += off; if (x.start < end && cend(x) > c.start) { t.clips.push(x); } });
    t.clips.sort((a, b) => a.start - b.start);
  });
  sel = null; msel.clear(); commit(); toast('Compound clip broken apart.');
}
// media inside compound clips plays in step with the main timeline
function* mediaEntries(Tt) {
  for (const t of P.tracks) for (const c of t.clips) {
    if (c.type === 'compound' && c.comp) { const on = Tt >= c.start && Tt < cend(c), Tn = on ? (Tt - c.start) * (c.speed || 1) + (c.in || 0) : -1e9; for (const st of c.comp.tracks) for (const x of st.clips) yield [x, {clips:st.clips, mute:t.mute || st.mute, hide:t.hide || st.hide}, Tn]; }
    else yield [c, t, Tt];
  }
}


/* ---------- parenting ---------- */
function setLink(c, pid) {
  const local = clamp(T - c.start, 0, clen(c)), Wc = R.world(c, local);
  pushHist(); delete c.link;
  const pc = pid ? find(pid) : null;
  // keep the clip where it is on screen: turn its place into one measured from the new parent
  let x = Wc.x, y = Wc.y, sc = Wc.s, r = Wc.r;
  if (pc) { const W = R.world(pc, clamp(T - pc.start, 0, clen(pc))), a = -W.r * Math.PI / 180, dx = (x - W.x) / (W.s || 1), dy = (y - W.y) / (W.s || 1); x = dx * Math.cos(a) - dy * Math.sin(a); y = dx * Math.sin(a) + dy * Math.cos(a); sc /= (W.s || 1); r -= W.r; c.link = pc.id; }
  const shift = (k, v) => { const now = val(c, k, local), d = v - now; if (c.kf && c.kf[k] && c.kf[k].length) c.kf[k].forEach(q => { q.v = k === 'scale' ? q.v * (now ? v / now : 1) : q.v + d; }); else c[k] = k === 'scale' ? num(v) : Math.round(v * 100) / 100; };
  shift('x', x); shift('y', y); shift('scale', sc); shift('rot', r);
  commit(); toast(pc ? clipName(c) + ' now follows ' + clipName(pc) + '.' : 'The clip no longer follows another clip.');
}

/* ---------- motion tracking: follow a point in a video, then pin any clip to it ---------- */
let trackPick = null, tracking = null;
function startTrack() {
  const c = sel && find(sel); if (!c || c.type !== 'video') { toast('Select a video clip first.'); return; }
  if (T < c.start || T >= cend(c)) seek(c.start + .01);
  trackPick = c.id; $('#canbox').classList.add('picking'); toast('Click the thing to follow in the preview: a face, a logo, a car. Tracking starts from the playhead.');
}
async function runTrack(c, u0, v0) {
  const m = media.get(c.media); if (!m) return;
  const len = clen(c), fps = 15, L0 = clamp(T - c.start, 0, len), W = 320, H = Math.max(8, Math.round(W * (m.h || 9) / (m.w || 16)));
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = m.url;
  await new Promise(r => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 6000); });
  const cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H; const g = cv2.getContext('2d', {willReadFrequently:true});
  const gray = () => { g.drawImage(v, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return o; };
  const seekTo = t => new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; v.addEventListener('seeked', fin, {once:true}); setTimeout(fin, 1500); v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - .01, t)); });
  const R0 = 10, SR = 22; let x = u0 * W, y = v0 * H, tpl = null; const pts = [];
  tracking = {id:c.id, p:0}; renderInsp(); const id = c.id;
  for (let L = L0, i = 0; L <= len + 1e-6; L += 1 / fps, i++) {
    if (!tracking || tracking.id !== id) break;
    await seekTo(srcAt(c, L)); const f = gray();
    if (!tpl) { tpl = new Float32Array((2 * R0 + 1) ** 2); }
    if (i > 0) { // best match near the last place
      let best = 1e18, bx = x, by = y;
      for (let dy = -SR; dy <= SR; dy += 1) for (let dx = -SR; dx <= SR; dx += 1) {
        const cx = Math.round(x + dx), cy = Math.round(y + dy); if (cx - R0 < 0 || cy - R0 < 0 || cx + R0 >= W || cy + R0 >= H) continue;
        let sad = 0, k = 0; for (let yy = -R0; yy <= R0; yy += 2) { const row = (cy + yy) * W; for (let xx = -R0; xx <= R0; xx += 2) { sad += Math.abs(f[row + cx + xx] - tpl[(yy + R0) * (2 * R0 + 1) + xx + R0]); } if (sad >= best) break; }
        if (sad < best) { best = sad; bx = cx; by = cy; }
      }
      x = bx; y = by;
    }
    // refresh the template slowly so it keeps up with turns and light changes
    const cx = clamp(Math.round(x), R0, W - R0 - 1), cy = clamp(Math.round(y), R0, H - R0 - 1);
    for (let yy = -R0; yy <= R0; yy++) for (let xx = -R0; xx <= R0; xx++) { const j = (yy + R0) * (2 * R0 + 1) + xx + R0, val2 = f[(cy + yy) * W + cx + xx]; tpl[j] = i === 0 ? val2 : tpl[j] * .7 + val2 * .3; }
    pts.push([+(L).toFixed(3), +(x / W).toFixed(4), +(y / H).toFixed(4)]);
    if (i % 3 === 0) { tracking.p = (L - L0) / Math.max(.01, len - L0); const b = document.querySelector('[data-act="trackStop"]'); if (b) b.textContent = 'Stop (' + Math.round(tracking.p * 100) + '%)'; }
  }
  v.removeAttribute('src'); v.load();
  const cc = find(id); tracking = null;
  if (!cc) return;
  pushHist(); cc.track = {pts}; commit(); if (sel === id) renderInsp();
  toast(`Tracked ${pts.length} frames. Now pick a clip to pin to it, in this clip's Transform tab.`);
}
function trackPos(c, p) { // a tracked point, in project coordinates, as the clip shows it now
  const b = R.box(c, c.start + p[0]), a = b.r * Math.PI / 180, lx = (p[1] - .5) * b.w, ly = (p[2] - .5) * b.h;
  return [b.cx + lx * Math.cos(a) - ly * Math.sin(a), b.cy + lx * Math.sin(a) + ly * Math.cos(a)];
}
function pinToTrack(c, tid) {
  const tg = find(tid); if (!tg || !c.track || !c.track.pts.length) return;
  pushHist(); const pts = c.track.pts, p0 = trackPos(c, pts[0]), T0 = c.start + pts[0][0], bx = val(tg, 'x', clamp(T0 - tg.start, 0, clen(tg))), by = val(tg, 'y', clamp(T0 - tg.start, 0, clen(tg)));
  tg.kf ||= {}; const kx = [], ky = [];
  pts.forEach(p => { const Tm = c.start + p[0], lt = Tm - tg.start; if (lt < 0 || lt > clen(tg)) return; const q = trackPos(c, p); kx.push({t:+lt.toFixed(3), v:Math.round(bx + q[0] - p0[0])}); ky.push({t:+lt.toFixed(3), v:Math.round(by + q[1] - p0[1])}); });
  if (!kx.length) { toast('That clip is not on screen while the video plays. Move it over the tracked part first.'); return; }
  tg.kf.x = kx; tg.kf.y = ky; delete tg.link; commit();
  toast(`${clipName(tg)} now follows the tracked point, ${kx.length} keyframes.`);
}
/* ---------- context menu ---------- */
function ctxMenu(x, y, c) {
  const items = [['split','Split at playhead','S'],['dup','Duplicate','Ctrl D'],['copy','Copy','Ctrl C'],['paste','Paste','Ctrl V']];
  if (c.type === 'video') items.push(['freeze','Freeze frame','F'], ['detach','Detach audio',''], ['scenes','Split at camera cuts','']);
  if (c.type !== 'audio') items.push(['resetxf','Reset position and size',''], ['clearfx','Remove all effects','']);
  const nsel = new Set([c.id, ...msel]).size;
  items.push(['compound', nsel > 1 ? `Make compound clip (${nsel} clips)` : 'Make compound clip', 'Ctrl G']);
  if (c.type === 'compound') items.push(['uncompound', 'Break apart', 'Ctrl Shift G']);
  items.push(['newtrack','Move to a new track',''], ['sep'], ['del','Delete','Del'], ['ripdel','Delete and close gap','Shift Del']);
  const m = $('#ctx'); m.onclick = null;
  m.innerHTML = items.map(([k, n, s]) => k === 'sep' ? '<hr>' : `<button data-cx="${k}"><span>${n}</span><kbd>${s || ''}</kbd></button>`).join('');
  m.hidden = false; const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
}
function ctxRun(k) {
  $('#ctx').hidden = true; const c = sel && find(sel);
  ({split, dup, paste, freeze, detach:detachAudio, scenes:sceneDetect, del:() => del(false), ripdel:() => del(true),
    copy:() => { if (c) { clipboard = JSON.stringify(c); toast('Clip copied.'); } },
    newtrack:() => { if (!c) return; pushHist(); const t = trackOf(c); t.clips.splice(t.clips.indexOf(c), 1); const n = insertTrack(idx(t), t.h); n.clips.push(c); commit(); },
    resetxf:() => { if (!c) return; pushHist(); Object.assign(c, {x:0, y:0, scale:1, rot:0, opacity:1}); ANIM.forEach(p => delete c.kf[p]); commit(); },
    clearfx:() => { if (!c) return; pushHist(); c.fx = []; commit(); }, compound:() => makeCompound(), uncompound:() => breakCompound()})[k]();
}

/* ---------- on-canvas transform ---------- */
function fitCanvas() {
  const h = $('#canholder'), aw = h.clientWidth - 28, ah = h.clientHeight - 28; if (aw <= 0 || ah <= 0 || !P) return;
  const s = Math.min(aw / P.w, ah / P.h), w = Math.round(P.w * s), hh = Math.round(P.h * s);
  cv.style.width = w + 'px'; cv.style.height = hh + 'px'; $('#canbox').style.width = w + 'px'; $('#canbox').style.height = hh + 'px';
  drawSafe(); updateXf();
}
function drawSafe() {
  const s = $('#safezone'); s.hidden = !showSafe; if (!showSafe || !P) return;
  const v = P.h > P.w;
  s.innerHTML = v ? '<i style="left:0;right:0;top:0;height:9%"><span>Top bar</span></i><i style="right:0;width:15%;top:42%;bottom:20%"><span>Buttons</span></i><i style="left:0;right:0;bottom:0;height:20%"><span>Caption and sound</span></i>' : '<b style="left:5%;right:5%;top:5%;bottom:5%"></b><b style="left:10%;right:10%;top:10%;bottom:10%"></b>';
}
function updateXf() {
  const x = $('#xf'), c = sel && find(sel);
  if (!P || !R || playing || !c || c.type === 'audio' || c.type === 'effect' || T < c.start || T >= cend(c) || trackOf(c).hide) { x.hidden = true; return; }
  const b = R.box(c, T), s = cv.clientWidth / P.w; if (!s) { x.hidden = true; return; }
  x.hidden = false; x.style.width = b.w * s + 'px'; x.style.height = b.h * s + 'px'; x.style.left = (b.cx * s - b.w * s / 2) + 'px'; x.style.top = (b.cy * s - b.h * s / 2) + 'px'; x.style.transform = `rotate(${b.r}deg)`;
}
function setAnim(c, k, v) { if (c.kf[k] && c.kf[k].length) upsertKey(c.kf, k, v, clamp(T - c.start, 0, clen(c))); else c[k] = v; }
function xfDrag(e) {
  if (trackPick) { e.preventDefault(); e.stopPropagation(); canvasPick(e); return; }
  const c = sel && find(sel); if (!c || locked(c)) return; e.preventDefault(); e.stopPropagation();
  const hd = e.target.dataset.hd || 'move', r = cv.getBoundingClientRect(), s = r.width / P.w, local = clamp(T - c.start, 0, clen(c));
  const b = R.box(c, T), cxp = r.left + b.cx * s, cyp = r.top + b.cy * s;
  const ox = val(c, 'x', local), oy = val(c, 'y', local), os = val(c, 'scale', local), orr = val(c, 'rot', local);
  const d0 = Math.hypot(e.clientX - cxp, e.clientY - cyp) || 1, a0 = Math.atan2(e.clientY - cyp, e.clientX - cxp);
  pushHist(); let raf2 = 0, ev2 = null;
  const apply = () => {
    raf2 = 0; const ev = ev2;
    if (hd === 'move' && c.link && find(c.link)) {
      const pc = find(c.link), W = R.world(pc, clamp(T - pc.start, 0, clen(pc))), a = -W.r * Math.PI / 180, dx = (ev.clientX - e.clientX) / s / (W.s || 1), dy = (ev.clientY - e.clientY) / s / (W.s || 1);
      setAnim(c, 'x', Math.round(ox + dx * Math.cos(a) - dy * Math.sin(a))); setAnim(c, 'y', Math.round(oy + dx * Math.sin(a) + dy * Math.cos(a)));
    } else if (hd === 'move') {
      let nx = ox + (ev.clientX - e.clientX) / s, ny = oy + (ev.clientY - e.clientY) / s;
      const bx = b.cx - ox, by = b.cy - oy, tol = 10 / s; let gvx = false, ghy = false;
      if (Math.abs(bx + nx - P.w / 2) < tol) { nx = P.w / 2 - bx; gvx = true; }
      if (Math.abs(by + ny - P.h / 2) < tol) { ny = P.h / 2 - by; ghy = true; }
      if (!ev.altKey) { // edges snap to the frame edges
        const hw = b.w / 2, hh = b.h / 2, cxn = bx + nx, cyn = by + ny;
        if (!gvx) { if (Math.abs(cxn - hw) < tol) nx = hw - bx; else if (Math.abs(cxn + hw - P.w) < tol) nx = P.w - hw - bx; }
        if (!ghy) { if (Math.abs(cyn - hh) < tol) ny = hh - by; else if (Math.abs(cyn + hh - P.h) < tol) ny = P.h - hh - by; }
      }
      $('#gv').hidden = !gvx; $('#gh').hidden = !ghy;
      setAnim(c, 'x', Math.round(nx)); setAnim(c, 'y', Math.round(ny));
    } else if (hd === 'rot') {
      let a = orr + (Math.atan2(ev.clientY - cyp, ev.clientX - cxp) - a0) * 180 / Math.PI; if (ev.shiftKey) a = Math.round(a / 15) * 15; setAnim(c, 'rot', num(a));
    } else {
      const d = Math.hypot(ev.clientX - cxp, ev.clientY - cyp); let ns = clamp(os * d / d0, .02, 20), snapped = false;
      if (!ev.altKey && Math.abs(b.r % 180) < .5) { // snap to fit the frame, fill the frame or 100%
        const w0 = b.w / os, h0 = b.h / os, fit = Math.min(P.w / w0, P.h / h0), fill = Math.max(P.w / w0, P.h / h0);
        for (const t of [fill, fit, 1]) if (Math.abs(ns - t) / t < .035) { ns = t; snapped = t !== 1; break; }
      }
      setAnim(c, 'scale', num(ns));
      if (snapped) { const bx = b.cx - ox, by = b.cy - oy; if (Math.abs(bx + ox - P.w / 2) < P.w * .08 && Math.abs(by + oy - P.h / 2) < P.h * .08) { setAnim(c, 'x', Math.round(P.w / 2 - bx)); setAnim(c, 'y', Math.round(P.h / 2 - by)); $('#gv').hidden = $('#gh').hidden = false; } }
      else $('#gv').hidden = $('#gh').hidden = true;
    }
    requestDraw(); softInsp();
  };
  const mv = ev => { ev2 = ev; if (!raf2) raf2 = requestAnimationFrame(apply); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); $('#gv').hidden = $('#gh').hidden = true; markDirty(); renderInsp(); renderTimeline(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
function canvasPick(e) {
  if (!P || playing || !R) return; const r = cv.getBoundingClientRect(), s = r.width / P.w, px = (e.clientX - r.left) / s, py = (e.clientY - r.top) / s;
  if (trackPick) { const c = find(trackPick); trackPick = null; $('#canbox').classList.remove('picking'); if (c) { const b = R.box(c, T), an = -b.r * Math.PI / 180, dx = px - b.cx, dy = py - b.cy, lx = dx * Math.cos(an) - dy * Math.sin(an), ly = dx * Math.sin(an) + dy * Math.cos(an); const u = lx / b.w + .5, v = ly / b.h + .5; if (u < 0 || u > 1 || v < 0 || v > 1) { toast('That point is outside the clip. Choose Track motion and click on the video.'); return; } runTrack(c, u, v); } return; }
  for (const t of P.tracks) { if (t.hide) continue; for (let i = t.clips.length - 1; i >= 0; i--) {
    const c = t.clips[i]; if (!VIS(c) || c.type === 'effect' || T < c.start || T >= cend(c)) continue;
    const b = R.box(c, T), an = -b.r * Math.PI / 180, dx = px - b.cx, dy = py - b.cy, lx = dx * Math.cos(an) - dy * Math.sin(an), ly = dx * Math.sin(an) + dy * Math.cos(an);
    if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) { select(c.id); renderTimeline(); xfDrag(Object.assign({}, e, {preventDefault(){}, stopPropagation(){}, target:{dataset:{hd:'move'}}, clientX:e.clientX, clientY:e.clientY})); return; }
  } }
  select(null); renderTimeline();
}

/* ---------- inspector ---------- */
function tabsFor(c) {
  const T2 = {video:[['main','Video','film'],['fx','Effects','spark'],['anim','Animation','ramp'],['speed','Speed','graph'],['color','Color','palette'],['audio','Audio','vol']],
    image:[['main','Photo','image'],['fx','Effects','spark'],['anim','Animation','ramp'],['color','Color','palette']],
    text:[['text','Text','type'],['main','Transform','zoom'],['fx','Effects','spark'],['anim','Animation','ramp']],
    shape:[['shape','Shape','shape'],['main','Transform','zoom'],['fx','Effects','spark'],['anim','Animation','ramp']],
    compound:[['fx','Effects','spark'],['main','Transform','zoom'],['color','Color','palette'],['anim','Animation','ramp']],
    scene3d:[['three','3D','cube'],['main','Transform','zoom'],['fx','Effects','spark'],['anim','Animation','ramp']],
    effect:[['fx','Effects','spark'],['color','Color','palette'],['main','Layer','layers'],['anim','Animation','ramp']],
    audio:[['audio','Audio','vol'],['speed','Speed','graph']]};
  return T2[c.type] || T2.video;
}
const getPath = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
function setPath(o, p, v) { const ks = p.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = v; }
function slider(c, key, label, min, max, step, def, unit) {
  const local = clamp(T - c.start, 0, clen(c)), isA = ANIM.includes(key), v = isA ? val(c, key, local) : (getPath(c, key) ?? def);
  const ks = isA && c.kf[key], onK = ks && ks.some(k => Math.abs(k.t - local) < .02);
  return `<div class="prop"><div class="pr"><label for="p-${key}">${label}</label><input type="number" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${num(v)}" aria-label="${label}">${unit ? `<span class="u">${unit}</span>` : '<span class="u"></span>'}${isA ? `<button class="kfb${onK ? ' on' : ks && ks.length ? ' has' : ''}" data-kf="${key}" title="${onK ? 'Remove keyframe' : 'Add keyframe at the playhead'}" aria-label="Keyframe ${label}"><svg class="i"><use href="#diamond"/></svg></button>` : '<span></span>'}</div><input type="range" id="p-${key}" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${v}"></div>`;
}
const selF = (key, label, opts, v, attr) => `<label class="ffield"><span>${label}</span><select class="sel2" ${attr || `data-k="${key}"`}>${opts.map(([k, n, dis]) => k === '_grp' ? (n ? `<optgroup label="${n}">` : '</optgroup>') : `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}${dis ? ' disabled' : ''}>${n}</option>`).join('')}</select></label>`;
const colF = (key, label, v, attr) => `<label class="cpick"><input type="color" ${attr || `data-k="${key}"`} value="${/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#ffffff'}" aria-label="${label}">${label}</label>`;
const chkF = (key, label, v, attr) => `<label class="chk"><input type="checkbox" ${attr || `data-k="${key}"`}${v ? ' checked' : ''}>${label}</label>`;
const sec = (title, body, act) => `<section class="isec"><h4>${title}${act ? `<button class="lnk" data-act="${act[0]}">${act[1]}</button>` : ''}</h4>${body}</section>`;
const proTag = d => d && d.pro ? '<i class="protag">Pro</i>' : '';
const BLENDS = [['source-over','Normal'],['screen','Screen'],['lighter','Add'],['multiply','Multiply'],['overlay','Overlay'],['soft-light','Soft light'],['hard-light','Hard light'],['darken','Darken'],['lighten','Lighten'],['difference','Difference'],['exclusion','Exclusion'],['color-dodge','Color dodge'],['color-burn','Color burn']];
function fxParamUI(c, f, i) {
  const d = fxDef(f.id), local = clamp(T - c.start, 0, clen(c));
  return d.p.map(q => {
    if (q.k === 'rate' && !+f.p.drive) return '';
    const a = `data-fx="${i}" data-fk="${q.k}"`;
    if (q.t === 'toggle') return chkF('', q.n, +f.p[q.k], a);
    if (q.t === 'color') return colF('', q.n, f.p[q.k], a);
    if (q.t === 'sel') return selF('', q.n, q.o, f.p[q.k], a);
    const ks = f.kf && f.kf[q.k], v = pv(f, q.k, local) ?? q.d, onK = ks && ks.some(k => Math.abs(k.t - local) < .02);
    return `<div class="prop"><div class="pr"><label>${q.n}</label><input type="number" ${a} min="${q.min}" max="${q.max}" step="${q.step}" value="${num(v)}" aria-label="${q.n}"><span class="u"></span><button class="kfb${onK ? ' on' : ks && ks.length ? ' has' : ''}" data-fxkf="${i}:${q.k}" title="${onK ? 'Remove keyframe' : 'Add keyframe at the playhead'}" aria-label="Keyframe ${q.n}"><svg class="i"><use href="#diamond"/></svg></button></div><input type="range" ${a} min="${q.min}" max="${q.max}" step="${q.step}" value="${v}" aria-label="${q.n}"></div>`;
  }).join('');
}
const MASKS = [[0,'None','M4 4l16 16'],[13,'Person','M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM6 21c0-4 2.7-7 6-7s6 3 6 7'],[1,'Rectangle','M4 6h16v12H4z'],[7,'Rounded','M8 6h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4z'],[2,'Circle','M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z'],[3,'Split','M3 12h18M3 12l3-3M3 12l3 3'],[12,'Linear','M4 8h16M4 12h16M4 16h16'],[8,'Mirror','M3 8h18M3 16h18'],[4,'Star','M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z'],[5,'Heart','M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],[6,'Diamond','M12 3l8 9-8 9-8-9z'],[9,'Hexagon','M7.5 4h9l4.5 8-4.5 8h-9L3 12z'],[10,'Triangle','M12 4l9 16H3z'],[11,'Flower','M12 3c2 3 5 2 6 4s-1 4 0 5 2 4 0 5-4 0-6 4c-2-4-5-3-6-4s1-4 0-5-2-4 0-5 4-1 6-4z']];
function maskUI(c) {
  const m = c.mask || {type:0}, ty = m.type || 0;
  let h = `<div class="mgrid">${MASKS.filter(x => x[0] !== 13 || c.type === 'video' || c.type === 'image').map(([v, n, d]) => `<button class="mshape${ty === v ? ' on' : ''}" data-mask="${v}" title="${n}" aria-pressed="${ty === v}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg><span>${n}</span></button>`).join('')}</div>`;
  if (!ty) return h;
  if (ty === 13) {
    const sg = DT.seg && DT.seg.get(c.media), running = DT.seg && DT.seg.busy(c.media);
    h += `<div class="tool"><b>Auto person cutout</b><p class="k">${sg ? 'Person found. Turn on Invert to remove the person and keep the background.' : running ? 'Looking for the person in every frame. You can keep editing.' : 'Finds the person on this computer, frame by frame. Nothing is uploaded.'}</p>${sg ? '<button class="lnk" data-act="segRedo">Find again</button>' : `<button class="btn sm pri" data-act="segRun"${running ? ' disabled' : ''}>${running ? 'Working…' : 'Find the person'}</button>`}</div>`;
    return h + slider(c, 'mask.expand', 'Edge', -.35, .35, .01, 0) + slider(c, 'mask.feather', 'Feather', 0, .3, .005, .02) + chkF('mask.inv', 'Invert', m.inv);
  }
  const sized = ![3, 12].includes(ty);
  return h + slider(c, 'mask.cx', 'Center X', 0, 1, .005, .5) + slider(c, 'mask.cy', 'Center Y', 0, 1, .005, .5) + (sized ? slider(c, 'mask.w', 'Width', 0, 2, .005, .6) + slider(c, 'mask.h', 'Height', 0, 2, .005, .6) : ty === 12 ? slider(c, 'mask.h', 'Position', 0, 2, .005, 1) : '') + (ty === 7 ? slider(c, 'mask.round', 'Roundness', 0, 1, .01, .3) : '') + slider(c, 'mask.rot', 'Rotation', -180, 180, .5, 0, '°') + slider(c, 'mask.feather', 'Feather', 0, .5, .005, .03) + chkF('mask.inv', 'Invert', m.inv);
}
async function segRun(again) {
  const c = sel && find(sel); if (!c || (c.type !== 'video' && c.type !== 'image')) { toast('Select a video or photo first.'); return; }
  const m = media.get(c.media); if (!m) return;
  if (again) DT.seg.forget(m.id);
  const id = c.id; toast('Finding the person. This runs on your computer and can take a minute for long videos.');
  setTimeout(renderInsp, 10);
  try {
    await DT.seg.analyse(m, p => { const b = document.querySelector('[data-act="segRun"]'); if (b) b.textContent = 'Working… ' + Math.round(p * 100) + '%'; });
    toast('Person found. The background is cut out.'); R.reset(); requestDraw(); if (sel === id) renderInsp();
  } catch (e) { toast('The cutout tool could not start here. Try the rectangle or circle mask instead.'); renderInsp(); }
}
function renderInsp() {
  const box = $('#insp'); if (!P) return;
  const c = sel && find(sel);
  if (!c) {
    box.innerHTML = `<div class="ihead"><h3>Project</h3><p class="sub">Select a clip on the timeline or the preview to edit it.</p></div>` +
      sec('Settings', `<label class="ffield"><span>Name</span><input class="inp" data-proj="name" value="${esc(P.name)}"></label><div class="frow"><label class="ffield"><span>Frame rate</span><select class="sel2" data-proj="fps">${[24,25,30,60].map(f => `<option${P.fps === f ? ' selected' : ''}>${f}</option>`).join('')}</select></label>${colF('', 'Background', P.bgc, 'data-proj="bgc"')}</div><p class="k">${P.w} × ${P.h}, ${fmt(dur())} long, ${allClips().length} clips on ${P.tracks.length} tracks, ${P.markers.length} markers.</p>`) +
      sec('Quick start', `<div class="qs"><button class="btn sm" data-act="import"><svg class="i"><use href="#upload"/></svg>Import media</button><button class="btn sm" data-lt="text"><svg class="i"><use href="#type"/></svg>Add text</button><button class="btn sm" data-act="beats"><svg class="i"><use href="#note"/></svg>Detect beats</button><button class="btn sm" data-act="fxlayer"><svg class="i"><use href="#layers"/></svg>Effect layer</button></div>`) +
      sec('Shortcuts', `<ul class="keys2"><li><kbd>Ctrl K</kbd>Find any tool</li><li><kbd>Space</kbd>Play and pause</li><li><kbd>S</kbd>Split</li><li><kbd>F</kbd>Freeze frame</li><li><kbd>Del</kbd>Delete, <kbd>Shift Del</kbd> close gap</li><li><kbd>Ctrl D</kbd>Duplicate</li><li><kbd>Ctrl G</kbd>Make compound clip</li><li><kbd>M</kbd>Marker</li><li><kbd>← →</kbd>Step a frame</li><li><kbd>↑ ↓</kbd>Previous or next cut</li><li><kbd>J K L</kbd>Back, stop, play</li><li><kbd>I O</kbd>In and Out range</li><li><kbd>Q W</kbd>Trim start or end to playhead</li><li><kbd>Shift click</kbd>Select more clips</li><li><kbd>Alt drag</kbd>Slip the footage inside a clip</li><li><kbd>Shift F3</kbd>Graph Editor, <kbd>F9</kbd> Easy Ease</li><li><kbd>Ctrl Z</kbd>Undo</li></ul>`);
    return;
  }
  const tabs = tabsFor(c); if (!itab || !tabs.find(x => x[0] === itab)) itab = tabs[0][0];
  let h = `<div class="ihead"><h3>${esc(String(clipName(c)).replace(/\n/g, ' '))}</h3><p class="sub">${c.type === 'effect' ? 'Effect layer: changes every layer under it' : ({scene3d:'3D scene', video:'Video', image:'Photo', text:'Text', shape:'Shape', audio:'Audio', compound:'Compound clip'}[c.type] || c.type)}, ${fmt(clen(c))} long${c.type === 'video' || c.type === 'audio' ? `, from ${fmt(c.in)} of the file` : ''}</p></div>`;
  h += `<div class="itabs">${tabs.map(([k, n, ic]) => `<button data-itab="${k}" aria-pressed="${k === itab}"><svg class="i"><use href="#${ic}"/></svg>${n}</button>`).join('')}</div>`;
  const transOpts = [['none', 'None']].concat(...TR_CATS.map(cat => [['_grp', cat]].concat(D.TRANS.filter(t => t.id !== 'none' && t.c === cat).map(t => [t.id, t.n + (t.pro ? ' (Pro)' : '')]), [['_grp', '']])));
  if (itab === 'main') {
    if (c.type === 'effect') { h += sec('Layer', `<label class="ffield"><span>Name</span><input class="inp" data-k="name" value="${esc(c.name || '')}" placeholder="${esc(clipName(c))}"></label>` + slider(c, 'opacity', 'Strength', 0, 1, .01) + '<p class="k">Position, scale and rotation move everything under this layer.</p>' + slider(c, 'x', 'Position X', -P.w, P.w, 1) + slider(c, 'y', 'Position Y', -P.h, P.h, 1) + slider(c, 'scale', 'Scale', .05, 6, .01) + slider(c, 'rot', 'Rotation', -360, 360, .5, 0, '°'), ['resetBasic', 'Reset']); h += sec('Mask', '<p class="k">Limit the effect to part of the frame.</p>' + maskUI(c)); }
    else {
      { const others = allClips().filter(x => x.id !== c.id && x.type !== 'audio' && x.type !== 'effect' && x.link !== c.id); h += sec('Follow another clip', `<p class="k" style="margin:0 0 6px">Linked clips move, grow and turn with the clip they follow, like parenting in After Effects. Position is then measured from that clip.</p>` + selF('', 'Follows', [['', 'Nothing']].concat(others.map(x => [x.id, String(clipName(x)).replace(/\n/g, ' ').slice(0, 40)])), c.link || '', 'data-link="1"')); }
      h += sec('Position and size', slider(c, 'x', 'Position X', -P.w, P.w, 1) + slider(c, 'y', 'Position Y', -P.h, P.h, 1) + slider(c, 'scale', 'Scale', .02, 6, .01) + slider(c, 'rot', 'Rotation', -360, 360, .5, 0, '°') + slider(c, 'opacity', 'Opacity', 0, 1, .01), ['resetBasic', 'Reset']);
      if (c.type === 'video' || c.type === 'image') {
        h += sec('Crop', `<div class="qs" style="margin-bottom:6px"><button class="btn sm" data-act="fitFrame">Fit frame</button><button class="btn sm" data-act="fillFrame">Fill frame</button></div>` + slider(c, 'crop.l', 'Left', 0, .45, .005, 0) + slider(c, 'crop.r', 'Right', 0, .45, .005, 0) + slider(c, 'crop.t', 'Top', 0, .45, .005, 0) + slider(c, 'crop.b', 'Bottom', 0, .45, .005, 0), ['resetCrop', 'Reset']);
        h += sec('Corners and border', slider(c, 'radius', 'Corner radius', 0, 400, 1, 0) + slider(c, 'bw', 'Border', 0, 40, 1, 0) + colF('bc', 'Border color', c.bc));
      }
      if (c.type === 'video') { const others = allClips().filter(x => x.id !== c.id && x.type !== 'audio' && x.type !== 'effect'); h += sec('Motion tracking', tracking && tracking.id === c.id ? `<p class="k">Following the point, frame by frame.</p><button class="btn sm" data-act="trackStop">Stop</button>` : `<p class="k" style="margin:0 0 6px">${c.track ? 'Tracked ' + c.track.pts.length + ' frames. Pin a title, sticker or shape to it so it moves with the video.' : 'Follows a point in this video, a face, a logo or a car, so a title or sticker can stick to it.'}</p><div class="qs"><button class="btn sm${c.track ? '' : ' pri'}" data-act="track">${c.track ? 'Track again' : 'Track motion'}</button></div>` + (c.track && others.length ? selF('', 'Pin a clip to it', [['', 'Choose a clip']].concat(others.map(x => [x.id, String(clipName(x)).replace(/\n/g, ' ').slice(0, 40)])), '', 'data-pin="1"') : '')); }
      h += sec('Mask', maskUI(c));
      h += sec('Blending', `<div class="frow">${c.type === 'video' || c.type === 'image' ? selF('fit', 'Fit', [['cover','Fill frame'],['contain','Fit inside']], c.fit) : ''}${selF('blend', 'Blend mode', BLENDS, c.blend)}</div>`);
      h += sec('Pro compositing', `<div class="frow">${selF('matte', 'Track matte' + (isPro() ? '' : ' (Pro)'), [['none','None'],['alpha','Shape of the layer above'],['alphainv','Outside the layer above'],['luma','Bright parts above'],['lumainv','Dark parts above']], c.matte || 'none')}${selF('mb.on', 'Motion blur' + (isPro() ? '' : ' (Pro)'), [['0','Off'],['1','On']], String(c.mb && +c.mb.on ? 1 : 0))}</div>` + (c.mb && +c.mb.on ? slider(c, 'mb.sh', 'Shutter angle', 30, 720, 5, 180, '°') : '') + '<p class="k" style="margin:4px 0 0">Track matte: put text or a shape on the track above to show this clip only inside it, like video inside a title. Motion blur smears fast moves and keyframes like a real camera.</p>');
    }
  }
  if (itab === 'text') {
    const t = c.text;
    const fontSel = () => { const cur = t.font, grp = {}; D.FONTS.forEach(f => (grp[D.FONT_CAT[f] || 'Display'] ||= []).push(f)); const mine = DT.fonts ? DT.fonts.list() : [];
      return `<label class="ffield"><span>Font</span><select class="sel2 fontsel" data-k="text.font">${mine.length ? `<optgroup label="Your fonts">${mine.map(f => `<option value="${esc(f)}"${f === cur ? ' selected' : ''}>${esc(f)}</option>`).join('')}</optgroup>` : ''}${D.FONT_GROUPS.map(g => grp[g] ? `<optgroup label="${g}">${grp[g].map(f => `<option value="${esc(f)}" style="font-family:'${esc(f)}'"${f === cur ? ' selected' : ''}>${esc(f)}</option>`).join('')}</optgroup>` : '').join('')}${!D.FONTS.includes(cur) && !mine.includes(cur) ? `<option value="${esc(cur)}" selected>${esc(cur)} (missing)</option>` : ''}</select></label>`; };
    const g = t.grad || {}, sg = t.strokeGrad || {}, lt = t.light || {};
    h += sec('Words', `<label class="ffield"><textarea data-k="text.s" rows="3" aria-label="Text">${esc(t.s)}</textarea></label><div class="frow">${fontSel()}${selF('text.weight', 'Weight', [[300,'Light'],[400,'Regular'],[500,'Medium'],[600,'Semibold'],[700,'Bold'],[800,'Extra bold'],[900,'Black']], t.weight)}</div><div class="qs" style="margin:2px 0 8px"><button class="btn sm" data-act="upFont"><svg class="i"><use href="#upload"/></svg>Upload font</button><span class="k">TTF, OTF, WOFF or WOFF2</span></div>` + slider(c, 'text.size', 'Size', 10, 400, 1, 90) + `<div class="frow">${selF('text.align', 'Align', [['left','Left'],['center','Center'],['right','Right']], t.align)}<div>${chkF('text.upper', 'Uppercase', t.upper)}${chkF('text.italic', 'Italic', t.italic)}</div></div>` + slider(c, 'text.ls', 'Letter spacing', -10, 60, .5, 0) + slider(c, 'text.lh', 'Line height', .7, 2, .05, 1.1));
    h += sec('Fill', `<div class="frow">${colF('text.color', g.on ? 'Color 1' : 'Color', t.color)}${chkF('text.grad.on', 'Gradient', g.on)}</div>` + (g.on ? `<div class="frow">${colF('text.grad.c2', 'Color 2', g.c2)}${g.c3 ? colF('text.grad.c3', 'Color 3', g.c3) : `<button class="btn sm" data-act="gradC3">Add color 3</button>`}</div><div class="frow">${selF('text.grad.type', 'Type', [['linear','Linear'],['radial','Radial']], g.type || 'linear')}<span></span></div>` + (g.type === 'radial' ? '' : slider(c, 'text.grad.angle', 'Angle', 0, 360, 1, 90, '°') + `<div class="angq">${[[270,'↑'],[315,'↗'],[0,'→'],[45,'↘'],[90,'↓'],[135,'↙'],[180,'←'],[225,'↖']].map(([a, l]) => `<button class="ib" data-gang="${a}" title="${a}°" aria-pressed="${(g.angle ?? 90) == a}">${l}</button>`).join('')}</div>`) + slider(c, 'text.grad.spread', 'Spread', .2, 2, .01, 1) + slider(c, 'text.grad.shift', 'Position', -.5, .5, .01, 0) + (g.c3 ? slider(c, 'text.grad.mid', 'Middle color point', .05, .95, .01, .5) : '') : ''));
    h += sec('Outline', `<div class="frow">${colF('text.stroke', sg.on ? 'Color 1' : 'Color', t.stroke)}${chkF('text.strokeGrad.on', 'Gradient', sg.on)}</div>` + (sg.on ? `<div class="frow">${colF('text.strokeGrad.c2', 'Color 2', sg.c2)}<span></span></div>` + slider(c, 'text.strokeGrad.angle', 'Angle', 0, 360, 1, 90, '°') : '') + slider(c, 'text.sw', 'Width', 0, 30, .5, 0) + chkF('text.hollow', 'Outline only', t.hollow) + `<div class="frow">${colF('text.stroke2', 'Second outline', t.stroke2 || '#ffffff')}<span></span></div>` + slider(c, 'text.sw2', 'Second outline width', 0, 30, .5, 0));
    h += sec('Shadow', `<div class="frow">${colF('text.shColor', 'Color', t.shColor || '#000000')}<span></span></div>` + slider(c, 'text.shadow', 'Softness', 0, 80, 1, 0) + slider(c, 'text.shDist', 'Distance', 0, 120, 1, 8) + slider(c, 'text.shAngle', 'Angle', 0, 360, 1, 90, '°') + slider(c, 'text.shOpacity', 'Opacity', 0, 1, .01, .6));
    h += sec('Glow', `<div class="frow">${colF('text.glowColor', 'Color', t.glowColor)}${colF('text.glow2', 'Outer color', t.glow2 || t.glowColor)}</div>` + slider(c, 'text.glow', 'Size', 0, 120, 1, 0));
    h += sec('3D depth', `<div class="frow">${colF('text.exColor', 'Front color', t.exColor || '#3a1020')}${colF('text.exColor2', 'Back color', t.exColor2 || '#120408')}</div>` + slider(c, 'text.extrude', 'Depth', 0, 120, 1, 0) + slider(c, 'text.exAngle', 'Direction', 0, 360, 1, 45, '°'));
    h += sec('Lighting', `<div class="frow">${chkF('text.light.on', 'Light the text', lt.on)}${lt.on ? colF('text.light.color', 'Light color', lt.color || '#ffffff') : '<span></span>'}</div>` + (lt.on ? slider(c, 'text.light.angle', 'Light from', 0, 360, 1, 270, '°') + slider(c, 'text.light.amt', 'Strength', 0, 1, .01, .5) : ''));
    h += sec('Background box', `<div class="frow">${chkF('text.bgOn', 'Background box', !!t.bg)}${t.bg ? colF('text.bg', 'Box color', t.bg) : '<span></span>'}</div>` + (t.bg ? slider(c, 'text.bga', 'Box opacity', 0, 1, .01, .8) + slider(c, 'text.bgr', 'Box corners', 0, 1, .01, .2) : ''));
    h += sec('Text animation', `<div class="frow">${selF('text.anim', 'In', D.TEXT_ANIMS, t.anim)}${selF('text.animOut', 'Out', D.TEXT_OUTS, t.animOut)}</div><div class="frow">${selF('text.loop', 'While on screen', D.TEXT_LOOPS, t.loop || 'none')}<span></span></div>` + slider(c, 'text.loopSpeed', 'Loop speed', .2, 4, .05, 1) + slider(c, 'text.stagger', 'Letter delay', 0, .2, .005, .035, 's'));
  }
  if (itab === 'three' && c.type === 'scene3d') h += threeInsp(c);
  if (itab === 'shape') {
    const s = c.shape, full = ['frame','fill','gradient','radial','stripes'].includes(s.kind);
    h += sec('Shape', `<div class="frow">${selF('shape.kind', 'Type', [['_grp','Basic'],['rect','Box'],['circle','Circle'],['arrow','Arrow'],['star','Star'],['heart','Heart'],['bubble','Speech bubble'],['button','Button'],['progress','Progress bar'],['_grp','']].concat([['_grp','More shapes']], Object.entries(D.SHAPE_PATHS).map(([k, v]) => [k, v[0]]), [['_grp','']], [['_grp','Backgrounds'],['frame','Frame border'],['fill','Color background'],['gradient','Gradient background'],['radial','Radial background'],['stripes','Stripes background'],['_grp','']]), s.kind)}${colF('shape.color', 'Color', s.color)}</div>` + (full ? '' : slider(c, 'shape.w', 'Width', 4, 3000, 1, 400) + slider(c, 'shape.h', 'Height', 4, 3000, 1, 300)) + (['rect','button','progress'].includes(s.kind) ? slider(c, 'shape.radius', 'Corner radius', 0, 400, 1, 0) : '') + (['gradient','progress','radial','stripes'].includes(s.kind) ? colF('shape.color2', s.kind === 'progress' ? 'Track color' : s.kind === 'stripes' ? 'Background color' : 'Second color', s.color2) : '') + (!full && s.kind !== 'progress' ? chkF('shape.grad', 'Gradient fill', s.grad) + (s.grad ? `<div class="frow">${colF('shape.color2', 'Second color', s.color2 || '#000000')}<span></span></div>` + slider(c, 'shape.ga', 'Gradient angle', 0, 360, 1, 0, '°') : '') + chkF('shape.shadow', 'Drop shadow', s.shadow) : '') + (s.kind === 'stripes' ? slider(c, 'shape.sw', 'Stripe width', 20, 300, 1, 60) : '') + (!full && s.kind !== 'progress' ? `<div class="frow">${colF('shape.stroke', 'Outline color', s.stroke)}<span></span></div>` + slider(c, 'shape.sw', 'Outline', 0, 40, 1, 0) : '') + (s.kind === 'frame' ? slider(c, 'shape.sw', 'Border width', 2, 200, 1, 24) : '') + (!full && s.kind !== 'progress' ? `<label class="ffield"><span>Label</span><input class="inp" data-k="shape.text" value="${esc(s.text)}"></label>${colF('shape.tcolor', 'Label color', s.tcolor)}` : ''));
  }
  if (itab === 'anim') {
    if (c.type !== 'effect' && c.type !== 'audio') { const pc = prevClip(c), xo = [['none', 'None']].concat(D.XTRANS.map(t => [t.id, t.n + (t.pro ? ' (Pro)' : '')]));
      h += sec('Transition from the clip before', pc ? `<p class="k" style="margin:0 0 6px">Blends the end of ${esc(clipName(pc))} into the start of this clip.</p><div class="frow">${selF('tx.type', 'Type', xo, (c.tx && c.tx.type) || 'none')}</div>` + (c.tx && xtDef(c.tx.type) ? slider(c, 'tx.d', 'Length', .1, 3, .05, .5, 's') : '') + '<button class="lnk" data-lt="trans">Browse transitions with previews</button>'
        : '<p class="k" style="margin:0">Put this clip right after another clip on the same track, with no gap, to blend the two with a transition.</p>'); }
    h += sec('Intro and outro animation', `<p class="k" style="margin:0 0 6px">Animates this clip alone as it starts or ends.</p><div class="frow">${selF('tin.type', 'In', transOpts, c.tin.type)}${selF('tout.type', 'Out', transOpts, c.tout.type)}</div>` + slider(c, 'tin.d', 'In length', .05, 2, .05, .4, 's') + slider(c, 'tout.d', 'Out length', .05, 2, .05, .4, 's'));
    h += `<div class="isec"><button class="btn sm" data-act="graph" style="width:100%"><svg class="i"><use href="#graph"/></svg>Open Graph Editor</button><p class="k" style="margin:6px 0 4px">Shape keyframe curves and speed like After Effects. Shift+F3, F9 for Easy Ease.</p></div>`;
    if (c.type !== 'effect') { c.ex = c.ex || {};
      h += sec('Expressions', '<p class="k">Automatic motion on top of keyframes, like After Effects expressions.</p>' + ANIM.map(k => { const x = c.ex[k] || {t:'none'}, on = x.t && x.t !== 'none';
        return `<div class="exr"><label>${GEN[k]}</label><select class="sel2" data-ex="${k}" aria-label="${GEN[k]} expression">${D.EXPRS.map(([v, n]) => `<option value="${v}"${x.t === v ? ' selected' : ''}>${n}</option>`).join('')}</select>${on ? `<div class="exp"><label>Amount<input type="number" class="exn" data-exa="${k}" value="${num(x.a)}" step="${k === 'scale' || k === 'opacity' || x.t === 'bounce' ? .01 : 1}"></label>${['wiggle','bounce'].includes(x.t) ? `<label>Speed<input type="number" class="exn" data-exf="${k}" value="${num(x.f)}" step=".1"></label>` : ''}${x.t === 'music' ? `<label>Follows<select class="sel2 exn" data-exb="${k}">${D.BANDS.map(([v, n]) => `<option value="${v}"${+x.b === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}</div>` : ''}</div>`; }).join(''));
    }
    if (c.type !== 'effect') h += sec('Motion presets', `<div class="chips">${[['popin','Pop in'],['slowzoom','Slow zoom'],['slidein','Slide in'],['spinin','Spin in'],['dropin','Drop in'],['dropout','Drop out'],['clearkf','Clear keyframes']].map(([k, n]) => `<button data-mp="${k}">${n}</button>`).join('')}</div>`);
    const props = ANIM.filter(k => c.kf[k] && c.kf[k].length);
    let kb = props.length ? '' : '<p class="k">No keyframes yet. Click a diamond next to any setting, move the playhead, then change the value. Effect settings have diamonds too.</p>';
    props.forEach(k => { kb += `<p class="kfh">${{x:'Position X', y:'Position Y', scale:'Scale', rot:'Rotation', opacity:'Opacity'}[k]}</p><div class="kflist">` + c.kf[k].map((q, i) => `<div class="kr${kfSel && kfSel.p === k && kfSel.i === i ? ' on' : ''}"><button class="kfb on" data-kfgo="${k}:${i}" title="Go to keyframe" aria-label="Go to keyframe"><svg class="i"><use href="#diamond"/></svg></button><span>${fmt(q.t)}, ${num(q.v)}</span>${i < c.kf[k].length - 1 ? `<button class="btn xs" data-kfsel="${k}:${i}">Curve</button>` : '<span></span>'}<button class="ib" data-kfdel="${k}:${i}" title="Delete keyframe" aria-label="Delete keyframe"><svg class="i"><use href="#x"/></svg></button></div>`).join('') + '</div>'; });
    if (kfSel && c.kf[kfSel.p] && c.kf[kfSel.p][kfSel.i]) { const e = c.kf[kfSel.p][kfSel.i].e || [0,0,1,1]; kb += `<p class="kfh">Easing graph</p><canvas class="graph" id="egraph" aria-label="Easing graph"></canvas><div class="chips">${D.EASES.map(x => `<button data-ease="${x.id}" aria-pressed="${x.e.join() === e.join()}">${x.n}</button>`).join('')}</div>`; }
    h += sec('Keyframes', kb);
  }
  if (itab === 'speed') {
    h += sec('Speed', slider(c, 'speed', 'Speed', .1, 8, .05, 1, 'x') + '<p class="k">Changing speed changes the clip length.</p>');
    if (c.type === 'video' || c.type === 'image') h += sec('Velocity on the beat', `<p class="k">Speeds the clip up into every beat and slows it between beats, keeping its length. ${P.markers.some(m => m.k === 'beat') ? '' : 'Detect beats first.'}</p><button class="btn sm" data-act="beatramp" style="width:100%"><svg class="i"><use href="#ramp"/></svg>Ramp to the beat</button>`);
    h += sec('Speed curve', (DT.has('velocity') ? '' : `<p class="lockline"><svg class="i"><use href="#lock"/></svg>${esc(DT.lockMsg('velocity'))}</p>`) + `<div class="chips">${D.CURVES.map(x => `<button data-curve="${x.id}" aria-pressed="${(c.curve ? c.curve.join() : '1,1,1,1,1,1') === x.v.join()}">${x.n}</button>`).join('')}</div>` + (c.curve ? '<canvas class="graph" id="sgraph" aria-label="Speed graph"></canvas><p class="k">Drag the points: up is faster, down is slower. The clip keeps its length.</p>' : ''));
  }
  if (itab === 'fx') {
    let fb = c.fx.length ? '' : `<p class="k">${c.type === 'effect' ? 'This layer has no effects yet.' : 'No effects on this clip yet.'} Pick one in the Effects library, or drag it here.</p>`;
    c.fx.forEach((f, i) => {
      const d = fxDef(f.id); if (!d) return;
      fb += `<div class="fxbox${f.open === false ? ' shut' : ''}"><div class="fh"><input type="checkbox" data-fxon="${i}"${f.off ? '' : ' checked'} aria-label="Turn ${d.n} on or off"><button class="fname" data-fxtoggle="${i}"><svg class="i chev"><use href="#up"/></svg>${d.n}${proTag(d)}</button><button class="ib" data-fxreset="${i}" title="Reset settings" aria-label="Reset ${d.n}"><svg class="i"><use href="#undo"/></svg></button><button class="ib" data-fxup="${i}" title="Move up" aria-label="Move up"${i ? '' : ' disabled'}><svg class="i"><use href="#up"/></svg></button><button class="ib" data-fxdel="${i}" title="Remove effect" aria-label="Remove ${d.n}"><svg class="i"><use href="#x"/></svg></button></div><div class="fbody">${fxParamUI(c, f, i)}</div></div>`;
    });
    h += sec(c.type === 'effect' ? 'Effects on this layer' : 'Effects on this clip', fb + `<div class="row"><button class="btn sm" data-lt="effects"><svg class="i"><use href="#spark"/></svg>Browse effects</button></div>`);
  }
  if (itab === 'color') {
    h += sec('Look', `<div class="lgrid sm">${D.LOOKS.map(l => `<button class="lcard${c.look === l.id ? ' on' : ''}" data-look="${l.id}"><i style="${lookPreview(l)}"></i><span>${l.n}</span></button>`).join('')}</div>` + (c.look && c.look !== 'none' ? slider(c, 'lookAmt', 'Look strength', 0, 1, .01, 1) : ''));
    h += sec('Adjust', slider(c, 'color.brightness', 'Brightness', 0, 200, 1, 100) + slider(c, 'color.contrast', 'Contrast', 0, 200, 1, 100) + slider(c, 'color.saturate', 'Saturation', 0, 300, 1, 100) + slider(c, 'color.temp', 'Temperature', -100, 100, 1, 0) + slider(c, 'color.hue', 'Hue', -180, 180, 1, 0, '°') + slider(c, 'color.fade', 'Fade', 0, 100, 1, 0) + slider(c, 'color.sepia', 'Sepia', 0, 100, 1, 0) + slider(c, 'color.grayscale', 'Black and white', 0, 100, 1, 0) + slider(c, 'color.invert', 'Invert', 0, 100, 1, 0) + slider(c, 'color.blur', 'Soften', 0, 40, .5, 0), ['resetColor', 'Reset']);
  }
  if (itab === 'color' && (c.type === 'video' || c.type === 'image')) {
    const others = allClips().filter(x => x !== c && (x.type === 'video' || x.type === 'image'));
    h += sec('Shot match', others.length ? `<p class="k">Copies the color and contrast of another clip, like DaVinci Resolve.</p><div class="inrow"><select class="sel2" id="smRef" aria-label="Clip to match">${others.map(x => `<option value="${x.id}">${esc(clipName(x).split('\n')[0])} at ${fmt(x.start)}</option>`).join('')}</select><button class="btn sm" data-act="shotmatch">Match</button></div>` : '<p class="k">Add another video or photo to match this clip to it.</p>');
  }
  if (itab === 'audio') {
    const m = media.get(c.media);
    h += sec('Volume', (c.type === 'video' && m && m.env && !m.hasAudio ? '<p class="k">This clip has no sound.</p>' : '') + (c.detached ? '<p class="k">Audio is detached to its own track.</p>' : '') + slider(c, 'volume', 'Volume', 0, 2, .01, 1) + slider(c, 'afi', 'Fade in', 0, 5, .1, 0, 's') + slider(c, 'afo', 'Fade out', 0, 5, .1, 0, 's'));
    h += sec('Tools', `<div class="qs"><button class="btn sm" data-act="beats"><svg class="i"><use href="#note"/></svg>Strong beats</button><button class="btn sm" data-act="beatsAll"><svg class="i"><use href="#note"/></svg>Every hit</button><button class="btn sm" data-act="ac1"><svg class="i"><use href="#scissors"/></svg>Remove silence</button>${c.type === 'video' ? '<button class="btn sm" data-act="detach"><svg class="i"><use href="#detach"/></svg>Detach audio</button>' : ''}<button class="btn sm" data-act="loud"><svg class="i"><use href="#vol"/></svg>Match loudness</button></div>`);
  }
  box.innerHTML = h;
  if ($('#egraph')) drawEase(); if ($('#sgraph')) drawSpeed();
}
function softInsp() {
  const c = sel && find(sel); if (!c) return; const local = clamp(T - c.start, 0, clen(c));
  ANIM.forEach(k => {
    const v = val(c, k, local); $$(`#insp [data-k="${k}"]`).forEach(i => { if (document.activeElement !== i) i.value = i.type === 'number' ? num(v) : v; });
    const b = $(`#insp [data-kf="${k}"]`); if (b) { const ks = c.kf[k], onK = ks && ks.some(q => Math.abs(q.t - local) < .02); b.className = 'kfb' + (onK ? ' on' : ks && ks.length ? ' has' : ''); }
  });
  c.fx.forEach((f, i) => { for (const k in (f.kf || {})) { if (!f.kf[k].length) continue; const v = pv(f, k, local); $$(`#insp [data-fx="${i}"][data-fk="${k}"]`).forEach(inp => { if (document.activeElement !== inp) inp.value = inp.type === 'number' ? num(v) : v; }); const b = $(`#insp [data-fxkf="${i}:${k}"]`); if (b) { const onK = f.kf[k].some(q => Math.abs(q.t - local) < .02); b.className = 'kfb' + (onK ? ' on' : ' has'); } } });
  if ($('#sgraph')) drawSpeed();
}
function lookPreview(l) {
  const g = l.g, f = [`brightness(${g[0]})`, `contrast(${g[1]})`, `saturate(${g[2]})`, g[3] ? `sepia(${g[3]})` : '', g[4] ? `grayscale(${g[4]})` : '', g[5] ? `hue-rotate(${g[5]}deg)` : ''].join(' ');
  const base = 'linear-gradient(160deg,#f2b67a 0%,#d9734e 35%,#5a8fb5 70%,#1f3b52 100%)', hx = l.tint ? l.tint[0] + Math.round(l.tint[2] * 255).toString(16).padStart(2, '0') : '';
  return `background:${l.tint ? `linear-gradient(${hx},${hx}),` : ''}${base};filter:${f};`;
}
function upsertKey(kf, k, v, local) {
  kf[k] = kf[k] || []; const ex = kf[k].find(q => Math.abs(q.t - local) < .02);
  if (ex) ex.v = v; else { kf[k].push({t:local, v, e:[.25,.1,.25,1]}); kf[k].sort((a, b) => a.t - b.t); }
}
let armed = true;
function onInspInput(e) {
  const t = e.target, c = sel && find(sel);
  if (t.dataset.proj) { if (armed) { pushHist(); armed = false; } const k = t.dataset.proj; P[k] = k === 'fps' ? +t.value : t.value; if (k === 'name') $('#pname').value = P.name; requestDraw(); markDirty(); return; }
  if (!c) return;
  if (t.dataset.ex || t.dataset.exa || t.dataset.exf || t.dataset.exb) {
    const k = t.dataset.ex || t.dataset.exa || t.dataset.exf || t.dataset.exb; c.ex = c.ex || {}; if (armed) { pushHist(); armed = false; }
    if (t.dataset.ex) { if (e.type !== 'change') return; if (t.value === 'none') delete c.ex[k]; else c.ex[k] = {t:t.value, a:exDefault(k, t.value), f:t.value === 'bounce' ? 3 : 2, b:1}; renderInsp(); }
    else if (t.dataset.exa) { if (c.ex[k]) c.ex[k].a = +t.value; } else if (t.dataset.exf) { if (c.ex[k]) c.ex[k].f = +t.value; } else if (c.ex[k]) c.ex[k].b = +t.value;
    requestDraw(); markDirty(); if (geOn) drawGE(); return;
  }
  if (t.dataset.fx != null) {
    if (armed) { pushHist(); armed = false; }
    const f = c.fx[+t.dataset.fx]; if (!f) return; const q = fxDef(f.id).p.find(x => x.k === t.dataset.fk);
    const v = t.type === 'checkbox' ? (t.checked ? 1 : 0) : q && q.t === 'color' ? t.value : +t.value;
    if (typeof v === 'number' && !isFinite(v)) return;
    const local = clamp(T - c.start, 0, clen(c));
    if (f.kf && f.kf[t.dataset.fk] && f.kf[t.dataset.fk].length && typeof v === 'number') upsertKey(f.kf, t.dataset.fk, v, local); else f.p[t.dataset.fk] = v;
    $$(`#insp [data-fx="${t.dataset.fx}"][data-fk="${t.dataset.fk}"]`).forEach(i => { if (i !== t && (i.type === 'range' || i.type === 'number')) i.value = i.type === 'number' ? num(v) : v; });
    if (t.dataset.fk === 'drive' && e.type === 'change') renderInsp();
    requestDraw(); markDirty(); return;
  }
  if (t.dataset.fxon != null) { pushHist(); c.fx[+t.dataset.fxon].off = !t.checked; requestDraw(); markDirty(); return; }
  const k = t.dataset.k; if (!k) return;
  if (armed) { pushHist(); armed = false; }
  let v;
  if (t.type === 'checkbox') v = t.checked ? 1 : 0;
  else if (t.type === 'range' || t.type === 'number') { v = +t.value; if (!isFinite(v)) return; }
  else if (k === 'text.weight' || k === 'mask.type') v = +t.value;
  else v = t.value;
  if (k === 'text.bgOn') { c.text.bg = v ? (c.text.bg || '#000000') : ''; renderInsp(); requestDraw(); markDirty(); return; }
  if (k === 'scene.bgOn') { c.scene.bg = v ? (c.scene.bg || '#101018') : ''; renderInsp(); requestDraw(); markDirty(); return; }
  if (c.type === 'scene3d' && threeKeyEdit(c, k, v)) { requestDraw(); markDirty(); return; }
  if (k === 'name') { c.name = v; markDirty(); return; }
  if (ANIM.includes(k) && c.kf[k] && c.kf[k].length) upsertKey(c.kf, k, v, clamp(T - c.start, 0, clen(c)));
  else if (k === 'speed') { const oldEnd = cend(c), t2 = trackOf(c); c.speed = clamp(v, .1, 8); const delta = cend(c) - oldEnd; t2.clips.forEach(o => { if (o !== c && o.start >= oldEnd - 1e-3) o.start += delta; }); }
  else setPath(c, k, v);
  $$(`#insp [data-k="${k}"]`).forEach(i => { if (i !== t && (i.type === 'range' || i.type === 'number')) i.value = i.type === 'number' ? num(v) : v; });
  requestDraw(); updateXf(); markDirty();
}
function onInspChange(e) {
  if (e.target.dataset.pin) { const c = find(sel); if (c && e.target.value) pinToTrack(c, e.target.value); return; }
  if (e.target.dataset.link) { const c = find(sel); if (c) setLink(c, e.target.value || null); return; }
  if (e.target.dataset.o3add != null) { const kind = e.target.value; e.target.value = ''; if (kind === 'model') { importModels(); } else if (kind) add3d(kind); return; }
  if (e.target.dataset.o3mat != null) { const c = find(sel); if (c && c.scene) { const o = c.scene.objects.find(x => x.id === c.scene.sel) || c.scene.objects[0]; if (o) { pushHist(); const m = DT.three.MATP[e.target.value] || {}; o.mat = e.target.value; o.metal = m.metal ?? o.metal; o.rough = m.rough ?? o.rough; if (m.color) o.color = m.color; o.glow = m.glow || 0; if (m.glow) o.glowColor = o.color; commit(); } } return; }
  { const k0 = e.target.dataset.k; if (k0 && k0.startsWith('scene.') && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || /\.(name|text)$/.test(k0))) setTimeout(() => { renderInsp(); renderTimeline(); }, 0); }
  if (e.target.dataset.ex) { onInspInput(e); armed = true; return; }
  const k = e.target.dataset.k;
  if (k === 'speed' || k === 'text.s' || k === 'shape.kind' || k === 'name' || (k && (k.startsWith('tin') || k.startsWith('tout') || k.startsWith('tx') || k === 'matte' || k === 'mb.on'))) renderTimeline();
  if (k === 'text.grad.on' || k === 'text.strokeGrad.on' || k === 'text.light.on' || k === 'text.grad.type' || k === 'shape.kind' || k === 'shape.grad' || k === 'text.bgOn' || k === 'mask.type' || k === 'tin.type' || k === 'tout.type' || k === 'tx.type' || k === 'mb.on' || k === 'matte') renderInsp();
  if (e.target.dataset.fk === 'drive') { onInspInput(e); }
  armed = true;
}
function motionPreset(id) {
  const c = sel && find(sel); if (!c) return;
  pushHist(); const len = clen(c), S = (k, arr) => { c.kf[k] = arr.map(([t, v, e]) => ({t:Math.min(t, len), v, e:e || [.25,.1,.25,1]})); };
  const ov = D.EASES.find(x => x.id === 'back').e, sn = D.EASES.find(x => x.id === 'snap').e;
  if (id === 'popin') { S('scale', [[0, c.scale * .5, ov], [.35, c.scale]]); S('opacity', [[0, 0], [.2, 1]]); }
  if (id === 'slowzoom') S('scale', [[0, c.scale, [.42,0,.58,1]], [len, c.scale * 1.15]]);
  if (id === 'slidein') S('x', [[0, -P.w, sn], [.45, c.x]]);
  if (id === 'spinin') { S('rot', [[0, -180, sn], [.5, 0]]); S('scale', [[0, 0, sn], [.5, c.scale]]); }
  if (id === 'dropin') S('y', [[0, -P.h, ov], [.5, c.y]]);
  if (id === 'dropout') S('y', [[Math.max(0, len - .5), c.y, [.42,0,1,1]], [len, P.h]]);
  if (id === 'clearkf') { c.kf = {}; c.fx.forEach(f => f.kf = {}); }
  commit(); toast(id === 'clearkf' ? 'Keyframes cleared.' : 'Motion added. See its keyframes below.');
}

/* ---------- graphs ---------- */
function prepCanvas(g) { const r = g.getBoundingClientRect(), dpr = devicePixelRatio || 1; g.width = r.width * dpr; g.height = r.height * dpr; const x = g.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return [x, r.width, r.height]; }
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function easeKey() { const c = sel && find(sel); return c && kfSel && c.kf[kfSel.p] && c.kf[kfSel.p][kfSel.i]; }
function drawEase() {
  const g = $('#egraph'), k = easeKey(); if (!g || !k) return; const [x, W, H] = prepCanvas(g), pad = 18, e = k.e || [0,0,1,1];
  const X = u => pad + u * (W - 2 * pad), Y = v => H - pad - (v + .5) / 2 * (H - 2 * pad);
  x.strokeStyle = css('--ln'); x.lineWidth = 1; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(1), Y(0)); x.moveTo(X(0), Y(1)); x.lineTo(X(1), Y(1)); x.stroke();
  x.strokeStyle = css('--mu'); x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(e[0]), Y(e[1])); x.moveTo(X(1), Y(1)); x.lineTo(X(e[2]), Y(e[3])); x.stroke();
  x.strokeStyle = css('--p'); x.lineWidth = 2.5; x.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60, v = U.bez(e, u); i ? x.lineTo(X(u), Y(v)) : x.moveTo(X(u), Y(v)); } x.stroke();
  x.fillStyle = css('--s'); [[e[0], e[1]], [e[2], e[3]]].forEach(([u, v]) => { x.beginPath(); x.arc(X(u), Y(v), 6, 0, 7); x.fill(); });
  g.onpointerdown = ev => {
    const r = g.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, d1 = Math.hypot(px - X(e[0]), py - Y(e[1])), d2 = Math.hypot(px - X(e[2]), py - Y(e[3])), which = d1 < d2 ? 0 : 2;
    if (Math.min(d1, d2) > 24) return; pushHist(); g.setPointerCapture(ev.pointerId);
    const mv = m => { const u = clamp((m.clientX - r.left - pad) / (W - 2 * pad), 0, 1), v = clamp((H - pad - (m.clientY - r.top)) / (H - 2 * pad) * 2 - .5, -.5, 1.5); k.e = k.e.slice(); k.e[which] = num(u); k.e[which + 1] = num(v); drawEase(); requestDraw(); };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); markDirty(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
  };
}
function drawSpeed() {
  const g = $('#sgraph'), c = sel && find(sel); if (!g || !c || !c.curve) return; const [x, W, H] = prepCanvas(g), pad = 18, MAX = 4;
  const X = u => pad + u * (W - 2 * pad), Y = v => H - pad - v / MAX * (H - 2 * pad);
  x.strokeStyle = css('--ln'); x.lineWidth = 1; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X(0), Y(1)); x.lineTo(X(1), Y(1)); x.stroke(); x.setLineDash([]);
  x.fillStyle = css('--mu'); x.font = '11px Inter, sans-serif'; x.fillText('1x', 2, Y(1) + 4);
  x.strokeStyle = css('--p'); x.lineWidth = 2.5; x.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80, v = U.curveVal(c.curve, u); i ? x.lineTo(X(u), Y(v)) : x.moveTo(X(u), Y(v)); } x.stroke();
  const NC = c.curve.length - 1; if (NC <= 12) { x.fillStyle = css('--s'); c.curve.forEach((v, i) => { x.beginPath(); x.arc(X(i / NC), Y(v), 6, 0, 7); x.fill(); }); }
  const tl = (T - c.start) / clen(c); if (tl >= 0 && tl <= 1) { x.strokeStyle = css('--ink'); x.beginPath(); x.moveTo(X(tl), pad); x.lineTo(X(tl), H - pad); x.stroke(); }
  g.onpointerdown = ev => {
    const r = g.getBoundingClientRect(), n = c.curve.length - 1, i = clamp(Math.round((ev.clientX - r.left - pad) / (W - 2 * pad) * n), 0, n), base = c.curve.slice(), rad = n > 12 ? Math.max(1, n / 30) : 0;
    pushHist(); g.setPointerCapture(ev.pointerId);
    const mv = m => { const v = clamp((H - pad - (m.clientY - r.top)) / (H - 2 * pad) * MAX, .1, MAX); c.curve = base.map((b, j) => { if (!rad) return j === i ? num(v) : b; const w = Math.exp(-(((j - i) / rad) ** 2)); return num(b + (v - base[i]) * w); }); drawSpeed(); requestDraw(); };
    mv(ev); const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); markDirty(); renderTimeline(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
  };
}

/* ---------- library with live previews ---------- */
const sample = document.createElement('canvas'); sample.width = 640; sample.height = 400;
{
  const g = sample.getContext('2d'), W = 640, H = 400;
  let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1d1240'); gr.addColorStop(.45, '#b2436f'); gr.addColorStop(.7, '#ffb38a'); gr.addColorStop(1, '#2a1530'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffe2a8'; g.beginPath(); g.arc(W * .64, H * .52, 62, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 40; i++) { const r = U.rng(i + 3); g.fillRect(r() * W, r() * H * .35, 2, 2); }
  g.fillStyle = '#4e1f48'; g.beginPath(); g.moveTo(0, H * .7); for (let x = 0; x <= W; x += 40) g.lineTo(x, H * (.58 + .07 * Math.sin(x * .02))); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.fillStyle = '#170a1f'; let x = 0; const r2 = U.rng(9); while (x < W) { const w = 26 + r2() * 40, h = 50 + r2() * 120; g.fillRect(x, H * .78 - h, w, h + H); g.fillStyle = 'rgba(255,214,140,.85)'; for (let yy = H * .78 - h + 8; yy < H * .76; yy += 14) for (let xx = x + 5; xx < x + w - 6; xx += 10) if (r2() > .55) g.fillRect(xx, yy, 4, 6); g.fillStyle = '#170a1f'; x += w + 4; }
  g.fillStyle = '#0e0510'; g.fillRect(0, H * .86, W, H); g.fillStyle = '#ff8fa3'; for (let i = 0; i < 8; i++) g.fillRect(i * 90 + 10, H * .92, 50, 5);
}
const thumbMedia = new Map([['sample', {id:'sample', kind:'image', img:sample, w:640, h:400}]]);
/* Real photo plates (Poly Haven, CC0) behind every preview card */
const PLATES = ['canal','bridge','street','sunrise','atrium','night','tunnel','city','promenade','dawn','highway','forest'];
let platesLoaded = 0;
PLATES.forEach(n => { const im = new Image(); im.decoding = 'async'; im.onload = () => { thumbMedia.set('pl:' + n, {id:'pl:' + n, kind:'image', img:im, w:im.naturalWidth || 640, h:im.naturalHeight || 400}); if (++platesLoaded === PLATES.length) { if (P && !$('#ed').hidden) queueThumbs(); tplThumbs(true); } }; im.src = 'img/' + n + '.jpg'; });
{ const g = document.createElement('canvas'); g.width = 640; g.height = 400; const x = g.getContext('2d'); x.fillStyle = '#00ff00'; x.fillRect(0, 0, 640, 400);
  const gr = x.createLinearGradient(220, 90, 420, 310); gr.addColorStop(0, '#fff1c4'); gr.addColorStop(.45, '#d9a441'); gr.addColorStop(1, '#7a4f12'); x.fillStyle = gr; x.beginPath(); x.arc(320, 200, 112, 0, 7); x.fill();
  x.fillStyle = '#1a1206'; x.font = '900 120px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DT', 320, 206);
  thumbMedia.set('greenscreen', {id:'greenscreen', kind:'image', img:g, w:640, h:400}); }
const PCAT = {Luxury:'atrium', Motion:'canal', '3D':'tunnel', Blur:'sunrise', Color:'street', Stylize:'atrium', Light:'night', Distort:'bridge', Glitch:'city', Film:'promenade', Time:'highway', Keying:'canal', Generate:'forest'};
const PFX = {blurzoom:'highway', speedlines:'tunnel', manga:'street', noir:'street', cyberpunk:'night', daytonight:'city', crossprocess:'canal', shockwave:'promenade', droste:'atrium', blockglitch:'city', circlemask:'forest', rgbshake:'night', pinch:'atrium', scanpulse:'city', motiontile:'bridge', edgefade:'sunrise', thermal:'city', nightvision:'city', xray:'atrium', infrared:'forest', dehaze:'dawn', matrix:'city', fog:'forest', smoke:'forest', fire:'night', hearts:'promenade', confetti:'promenade', disco:'night', lensdirt:'sunrise', hologram:'city', splitscreen:'canal', popart:'street', watercolor:'canal', relight:'atrium', filmlook:'promenade', colormatch:'street', glow:'night', deepglow:'night', neon:'city', anamorphic:'night', starglow:'night', glare:'night', halation:'night', bokeh:'night', champagne:'night', promist:'night', stars:'night', lightning:'night', rays:'sunrise', flare:'sunrise', lightleak:'promenade', goldust:'night', reflect:'promenade', glint:'atrium', gold:'atrium', chrome:'atrium', bevel:'atrium', beam:'tunnel', radiowaves:'canal', velvet:'canal', tealorange:'street', colorama:'canal', changecolor:'street', leavecolor:'street', meshgrad:'dawn', gradient:'dawn', sparkle:'night', snow:'forest', rain:'city', pixelstretch:'canal', tiltshift:'canal', focus:'canal', kaleido:'atrium', mirror:'tunnel', polar:'canal'};
const PGRP = {Luxury:'atrium', Shake:'canal', Hits:'highway', Looks:'street'};
const TPLP = ['city','night','canal','sunrise','street','atrium','promenade','highway','bridge','dawn'];
const pl = n => thumbMedia.has('pl:' + n) ? 'pl:' + n : 'sample';
const plateFor = (kind, key) => kind === 'xt' ? pl('city') : kind === 'fx' ? pl(PFX[key] || PCAT[(fxDef(key) || {}).cat] || 'canal') : kind === 'preset' ? pl(PGRP[(D.PRESETS[key] || {}).g] || 'canal') : kind === 'look' ? pl('canal') : kind === 'tr' ? pl('canal') : pl('promenade');
const TP = {w:320, h:200, bgc:'#000000', markers:Array.from({length:80}, (_, i) => ({t:i * .5, k:'beat'})), tracks:[{id:'t', clips:[], hide:false}, {id:'v', clips:[], hide:false}]};
let TR = null; const getTR = () => TR || (TR = DT.makeRenderer({P:() => TP, media:thumbMedia, els:new Map()}));
function thumbClips(kind, key) {
  const base = Object.assign(newClip('image', plateFor(kind, key), 3), {id:'th'});
  if (kind === 'fx' && (key === 'chroma' || key === 'lumakey')) { const top = Object.assign(newClip('image', key === 'chroma' ? 'greenscreen' : pl('night'), 3), {id:'tk'}); top.fx = [{id:key, p:Object.assign(U.fxDefaults(key), key === 'lumakey' ? {thr:.28, soft:.12} : {}), kf:{}}]; return [base, top]; }
  if (kind === 'fx') { const d = fxDef(key); base.fx = [{id:key, p:Object.assign(U.fxDefaults(key), +U.fxDefaults(key).drive === 1 ? {drive:2, rate:8} : {}), kf:{}}]; if (['outline','shadow','longshadow'].includes(key)) { const t = Object.assign(newClip('text', null, 3), {id:'tt', scale:.3}); t.text = tmk(D.TEXT_DEFAULT, {s:'DeTrim', font:'Anton', size:200, weight:400, anim:'none', animOut:'none'}); t.fx = base.fx; base.fx = []; base.color = {brightness:60}; return [base, t]; } return [base, null]; }
  if (kind === 'fxv') { const v = D.FXV[key]; base.fx = [{id:v.base, p:Object.assign(U.fxDefaults(v.base), v.p, +v.p.drive === 1 || +v.p.drive === 8 ? {drive:2, rate:8} : {}), kf:{}}]; return [base, null]; }
  if (kind === 'preset') { base.fx = D.PRESETS[key].fx.map(([id, p]) => ({id, p:Object.assign(U.fxDefaults(id), p, +p.drive === 1 ? {drive:2} : {}), kf:{}})); return [base, null]; }
  if (kind === 'tr') { const b = Object.assign(newClip('image', pl('sunrise'), 3), {id:'tb2', start:.4}); b.tin = {type:key, d:.8}; return [base, b]; }
  if (kind === 'xt') { base.out = 1.5; const b = Object.assign(newClip('image', pl('sunrise'), 1.5), {id:'tb3', start:1.5}); b.tx = {type:key, d:1}; return [base, b, true]; }
  if (kind === 'look') { base.look = key; return [base, null]; }
  if (kind === 'text') { const t = Object.assign(newClip('text', null, 3), {id:'tt', scale:.3}); t.text = tmk(D.TEXT_DEFAULT, D.TEXTS[key].t); base.color = {brightness:55}; return [base, t]; }
  if (kind === 'shape') { const full = ['fill','gradient','frame','radial','stripes'].includes(D.SHAPES[key].s.kind), s = Object.assign(newClip('shape', null, 3), {id:'ts', scale:full ? 1 : .32}); s.shape = Object.assign({}, D.SHAPE_DEFAULT, D.SHAPES[key].s); if (full) { s.shape.sw = (s.shape.sw || 20) * .3; } base.color = {brightness:70}; return [base, s]; }
  return [base, null];
}
function drawThumb(cnv, kind, key, t) {
  const R2 = getTR(); if (!R2) return;
  const [a, b, same] = thumbClips(kind, key); if (same) { TP.tracks[1].clips = [a, b]; TP.tracks[0].clips = []; } else { TP.tracks[1].clips = [a]; TP.tracks[0].clips = b ? [b] : []; }
  if (cnv.width !== 256) { cnv.width = 256; cnv.height = 160; }
  try { R2.render(cnv, cnv.getContext('2d'), t); } catch (e) {}
}
const LTABS = [['media','Media','folder'],['text','Text','type'],['shapes','Shapes','shape'],['three','3D','cube'],['effects','Effects','spark'],['trans','Transitions','trans'],['looks','Filters','palette'],['audio','Audio','note'],['plug','Plugins','plug'],['web','Browser','globe'],['ai','AI','spark']];
const TR_CATS = ['Basic','Moves','3D','Wipes','Glitch','Light','Distort','Ultra'];
const CHIPS = {effects:['All','Presets','Styles','Favorites','Recent','Pro'].concat(D.FX_CATS), media:['All','Video','Audio','Photos'], text:['All'].concat(D.TEXT_GROUPS, ['Animated']), trans:['All','Basic','Moves','3D','Wipes','Glitch','Light','Distort','Ultra','Intro and outro','Pro']};
const TRCAT = id => /wipe|iris|barn|clock|blinds|luma/.test(id) ? 'Wipes' : /glitch|rgb|pixel|burn|shake|twirl|ripple/.test(id) ? 'Glitch' : /slide|whip|spin|flip|drop|bounce|zoom|squeeze|tvoff/.test(id) ? 'Moves' : 'Basic';
function card(kind, key, name, desc, pro) {
  const fav = kind === 'fx' && st.favs.includes(key);
  return `<div class="vcard" data-vk="${kind}" data-vv="${key}" draggable="true" tabindex="0" role="button" aria-label="${esc(name)}" title="${esc(desc || name)}"><canvas class="vth" data-tk="${kind}" data-tv="${key}"></canvas>${pro ? '<i class="protag on">Pro</i>' : ''}${kind === 'fx' ? `<button class="fav${fav ? ' on' : ''}" data-fav="${key}" title="${fav ? 'Remove from favorites' : 'Add to favorites'}" aria-label="Favorite"><svg class="i"><use href="#star"/></svg></button>` : ''}<span class="vn">${esc(name)}</span></div>`;
}
function renderLib() {
  if (!P) return;
  $('#libtabs').innerHTML = LTABS.map(([k, n, ic]) => `<button data-ltab="${k}" aria-pressed="${k === libTab}" title="${n}"><svg class="i"><use href="#${ic}"/></svg><span>${n}</span></button>`).join('');
  $('.libmain').classList.toggle('aimode', libTab === 'ai');
  if (libTab === 'ai') { $('#libchips').hidden = true; $('#libpane').innerHTML = aiPane(); aiBind(); return; }
  if (libTab === 'web') { $('#libchips').hidden = true; $('#libpane').innerHTML = DT.browse ? DT.browse.pane() : ''; if (DT.browse) DT.browse.bind(); return; }
  const chips = CHIPS[libTab] || []; if (!chips.includes(libChip)) libChip = 'All';
  $('#libchips').innerHTML = chips.map(c => `<button data-chip="${c}" aria-pressed="${c === libChip}">${c}</button>`).join('');
  $('#libchips').hidden = !chips.length;
  const q = $('#libq').value.trim().toLowerCase(), match = s => !q || s.toLowerCase().includes(q);
  $('#libq').placeholder = {three:'Search 3D objects and scenes', media:'Search your media', text:'Search text styles', shapes:'Search shapes', effects:'Search ' + (D.FX.length + D.FXV.length) + ' effects', trans:'Search ' + (D.TRANS.length + D.XTRANS.length - 1) + ' transitions', looks:'Search filters', audio:'Search audio tools', plug:'Search plugins'}[libTab];
  let h = '';
  if (libTab === 'media') {
    h += `<div class="dz" data-act="import"><svg class="i"><use href="#upload"/></svg><b>Import media</b><span class="k">Videos, songs and photos, or drop them anywhere</span></div>`;
    const list = P.media.map(x => media.get(x.id)).filter(Boolean).filter(m => (libChip === 'All' || (libChip === 'Video' && m.kind === 'video') || (libChip === 'Audio' && m.kind === 'audio') || (libChip === 'Photos' && m.kind === 'image')) && match(m.name));
    const missing = P.media.filter(x => !media.get(x.id));
    if (missing.length) h += `<p class="k" style="margin-bottom:10px">Not in this browser: ${missing.map(x => esc(x.name)).join(', ')}. Import again.</p>`;
    h += list.length ? `<div class="mgrid">${list.map(m => `<div class="mcard${m.ana ? ' ready' : ''}" draggable="true" data-dragm="${m.id}" title="${esc(m.name)}"><span class="mt" data-scrub="${m.kind === 'video' ? m.id : ''}" style="${m.thumb ? `background-image:url(${m.thumb})` : ''}">${m.kind === 'audio' ? '<svg class="i"><use href="#note"/></svg>' : ''}</span>${m.kind !== 'image' ? `<span class="dur">${fmt(m.dur, false)}</span>` : ''}<span class="mact"><button data-addm="${m.id}" title="Add at the end" aria-label="Add ${esc(m.name)} at the end"><svg class="i"><use href="#plus"/></svg></button>${m.kind !== 'audio' ? `<button data-insm="${m.id}" title="Insert at the playhead, later clips move right" aria-label="Insert ${esc(m.name)} at the playhead"><svg class="i"><use href="#expand"/></svg></button><button data-overm="${m.id}" title="Put on a layer above, at the playhead" aria-label="Layer ${esc(m.name)} on top"><svg class="i"><use href="#layers"/></svg></button>` : ''}</span><span class="mi"><span>${esc(m.name)}</span>${m.kind === 'video' ? `<i class="ana${m.ana ? ' ok' : ''}" title="${m.ana ? 'Analysed for Auto edit' : 'Analysing…'}"></i>` : ''}</span></div>`).join('')}</div>` : `<p class="empty">${q ? 'No media matches.' : 'Nothing imported yet.'}</p>`;
  }
  if (libTab === 'text') { const L2 = D.TEXTS.map((t, i) => [t, i]).filter(([t]) => (libChip === 'All' || t.g === libChip || (libChip === 'Animated' && (t.t.loop && t.t.loop !== 'none' || ['rise','bounce','wave','type','glitch','flicker','spinin','scatter','scramble','charpop','drop','elastic','wordpop','cascade','zoomchar'].includes(t.t.anim)))) && match(t.n + ' ' + t.t.s + ' ' + (t.g || '') + ' ' + (t.t.font || ''))); h += `<p class="k hint">${D.TEXTS.length} text styles. Click to add at the playhead, or drag onto any track. Every style can be changed: font, gradient, outline, shadow, glow, 3D depth, lighting and animation.</p><div class="vgrid">${L2.map(([t, i]) => card('text', i, t.n, t.t.s)).join('')}</div>`; }
  if (libTab === 'three') h += threePane(match);
  if (libTab === 'shapes') h += `<p class="k hint">Click to add at the playhead, or drag onto any track.</p><div class="vgrid">${D.SHAPES.map((s, i) => [s, i]).filter(([s]) => match(s.n)).map(([s, i]) => card('shape', i, s.n, '')).join('')}</div>`;
  if (libTab === 'effects') {
    const target = selVisual();
    h += `<p class="k hint">${target ? `Click to add to <b>${esc(String(clipName(target)).slice(0, 28))}</b>. ` : 'Click to add an effect layer at the playhead. '}Drag onto a clip for that clip only, or onto empty track space for an effect layer.</p>`;
    if (libChip === 'Presets') {
      D.PRESET_GROUPS.forEach(g => { const L2 = D.PRESETS.map((p, i) => [p, i]).filter(([p]) => p.g === g && match(p.n + ' ' + p.d)); if (L2.length) h += `<p class="lgh">${g}</p><div class="vgrid">${L2.map(([p, i]) => card('preset', i, p.n, p.d, p.fx.some(([id]) => (fxDef(id) || {}).pro))).join('')}</div>`; });
    } else {
      if (libChip === 'Styles' || (q && libChip === 'All')) { const V2 = D.FXV.map((v, i) => [v, i]).filter(([v]) => match(v.n + ' ' + v.cat)); if (V2.length) { h += `<p class="k hint">${libChip === 'Styles' ? V2.length + ' ready-made styles of the effects: beat hits, colors and pulses.' : 'Styles'}</p>`; if (libChip === 'Styles' && !q) D.FX_CATS.forEach(cat => { const g = V2.filter(([v]) => v.cat === cat); if (g.length) h += `<p class="lgh">${cat}<span>${g.length}</span></p><div class="vgrid">${g.map(([v, i]) => card('fxv', i, v.n, v.d, v.pro)).join('')}</div>`; }); else h += `<div class="vgrid">${V2.slice(0, 120).map(([v, i]) => card('fxv', i, v.n, v.d, v.pro)).join('')}</div>`; } if (libChip === 'Styles') { $('#libpane').innerHTML = h; $('#libpane').scrollTop = 0; queueThumbs(); return; } if (V2.length) h += '<p class="k hint">Effects</p>'; }
      let list = D.FX.filter(f => match(f.n + ' ' + f.d + ' ' + f.cat));
      if (libChip === 'Favorites') list = list.filter(f => st.favs.includes(f.id));
      else if (libChip === 'Recent') list = st.recent.filter(k => k.startsWith('fx:')).map(k => fxDef(k.slice(3))).filter(f => f && list.includes(f));
      else if (libChip === 'Pro') list = list.filter(f => f.pro);
      else if (libChip !== 'All') list = list.filter(f => f.cat === libChip);
      if (!list.length) h += `<p class="empty">${libChip === 'Favorites' ? 'Tap the star on an effect to keep it here.' : libChip === 'Recent' ? 'Effects you use show up here.' : 'No effects match.'}</p>`;
      else if (libChip === 'All' && !q) D.FX_CATS.forEach(cat => { const L2 = list.filter(f => f.cat === cat); if (L2.length) h += `<p class="lgh">${cat}<span>${L2.length}</span></p><div class="vgrid">${L2.map(f => card('fx', f.id, f.n, f.d, f.pro)).join('')}</div>`; });
      else h += `<div class="vgrid">${list.map(f => card('fx', f.id, f.n, f.d, f.pro)).join('')}</div>`;
    }
  }
  if (libTab === 'trans') {
    const X = D.XTRANS.filter(t => match(t.n) && (libChip === 'All' || (libChip === 'Pro' ? t.pro : libChip === 'Intro and outro' ? false : t.c === libChip)));
    const L2 = D.TRANS.filter(t => t.id !== 'none' && match(t.n + ' ' + t.c) && (libChip === 'All' || libChip === 'Intro and outro' || (libChip === 'Pro' && t.pro) || t.c === libChip));
    if (X.length) h += `<p class="k hint">Between clips: click to blend the selected clip with the clip before it, or drop a card on a cut.</p><div class="vgrid">${X.map(t => card('xt', t.id, t.n, t.n + ': plays across the cut between two clips', t.pro)).join('')}</div>`;
    if (L2.length) { h += `<h4 class="lh">Intro and outro animations</h4><p class="k hint">${L2.length} animations for one clip on its own as it starts. Right-click a card for the end or both.</p>`; if (libChip === 'All' && !q) TR_CATS.forEach(cat => { const g = L2.filter(t => t.c === cat); if (g.length) h += `<p class="lgh">${cat}<span>${g.length}</span></p><div class="vgrid">${g.map(t => card('tr', t.id, t.n, '', t.pro)).join('')}</div>`; }); else h += `<div class="vgrid">${L2.map(t => card('tr', t.id, t.n, '', t.pro)).join('')}</div>`; }
  }
  if (libTab === 'looks') { const L = D.LOOKS.filter(l => l.id !== 'none' && match(l.n + ' ' + l.cat)); h += `<p class="k hint">${L.length} filters. Click to grade the selected clip, or with nothing selected, add a filter layer that grades everything below.</p>` + D.LOOK_CATS.map(cat => { const g = L.filter(l => l.cat === cat); return g.length ? `<h4 class="lgh">${cat}</h4><div class="vgrid">${g.map(l => card('look', l.id, l.n, '')).join('')}</div>` : ''; }).join(''); }
  if (libTab === 'audio') {
    h += `<div class="tool"><b>Detect beats</b><p class="k">Drops yellow markers on the beat. Strong beats finds the big kick hits, good for cuts. Every hit also catches snares and hi-hats, good for fast flashes and shakes.</p><div class="qs"><button class="btn sm pri" data-act="beats"><svg class="i"><use href="#note"/></svg>Strong beats</button><button class="btn sm" data-act="beatsAll"><svg class="i"><use href="#note"/></svg>Every hit</button></div></div>
      <div class="tool"><b>Steady beat grid</b><p class="k">Markers at a fixed tempo, from the playhead on.</p><div class="inrow"><label class="mini"><input type="number" id="bpmIn" min="40" max="240" value="${lastBpm}" aria-label="Beats per minute"><span>BPM</span></label><button class="btn sm" data-act="grid">Add grid</button></div><button class="lnk" data-act="clearMarks">Clear all markers</button></div>
      <div class="tool"><b>AutoCut 1.0</b><p class="k">Removes silent parts from the selected clip.</p><div class="inrow"><select class="sel2" id="acLvl" aria-label="How strict"><option value=".05">Gentle</option><option value=".1" selected>Normal</option><option value=".18">Strict</option></select><button class="btn sm" data-act="ac1">Remove silence</button></div></div>
      <div class="tool"><b>AutoCut 2.0</b><p class="k">Cuts the selected clip at every beat marker inside it.</p><button class="btn sm" data-act="ac2"><svg class="i"><use href="#scissors"/></svg>Cut on beats</button></div>
      <div class="tool"><b>Loudness Match</b><p class="k">Evens out the volume of every clip.</p><button class="btn sm" data-act="loud"><svg class="i"><use href="#vol"/></svg>Match loudness</button></div>
      <h4 class="lh">Sound effects</h4><p class="k hint">${DT.sfx.LIST.length} sounds made in DeTrim, free to use anywhere. Play to hear one, click its name to add it at the playhead.</p>${DT.sfx.GROUPS.map(g => { const L = DT.sfx.LIST.filter(x => x.g === g && match(x.n + ' ' + g)); return L.length ? `<p class="lgh">${g}<span>${L.length}</span></p><div class="sfxg">${L.map(x => `<div class="sfx"><button class="sfxp" data-sfxp="${x.id}" aria-label="Play ${x.n}"><svg class="i"><use href="#play"/></svg></button><button class="sfxn" data-sfxa="${x.id}" title="${x.n}"><span>${x.n}</span><small>${x.len < 1 ? x.len.toFixed(1) : Math.round(x.len)}s</small></button></div>`).join('')}</div>` : ''; }).join('')}
      <div class="tool"><b>Make your own beat</b><p class="k">Build a beat in the Music studio and send it straight into this project.</p><button class="btn sm" data-act="music"><svg class="i"><use href="#note"/></svg>Open Music studio</button></div>`;
  }
  if (libTab === 'plug') {
    const inst = D.PLUGINS.filter(p => p.built && DT.has(p.id) && match(p.n + ' ' + p.d));
    h += `<p class="k hint">Plugins add tools. Effects are built in.</p><div class="cards">${inst.map(p => `<div class="card"><span class="ic"><svg class="i"><use href="#${p.ic}"/></svg></span><span><b>${p.n}</b><small>${p.d}</small></span>${p.id === 'scenedetect' ? '<button class="btn xs" data-act="scenes">Run</button>' : p.id === 'loudness' ? '<button class="btn xs" data-act="loud">Run</button>' : '<span></span>'}</div>`).join('')}</div><div class="row"><button class="btn sm" data-act="getplugins"><svg class="i"><use href="#plug"/></svg>Get more plugins</button></div>`;
  }
  $('#libpane').innerHTML = h; $('#libpane').scrollTop = 0;
  queueThumbs(); if (libTab === 'three') threeThumbs();
}
let thumbQ = [], thumbRaf = 0;
function queueThumbs() {
  thumbQ = $$('#libpane canvas.vth'); cancelAnimationFrame(thumbRaf);
  const step = () => { const t0 = performance.now(); while (thumbQ.length && performance.now() - t0 < 12) { const c = thumbQ.shift(); const k = c.dataset.tk, v = ['fx','look','tr','xt'].includes(k) ? c.dataset.tv : +c.dataset.tv; drawThumb(c, k, v, k === 'xt' ? 1.35 : k === 'tr' ? (/flash|white|dark/.test(v) ? 1.05 : .8) : k === 'text' || k === 'shape' ? 1.2 : 1.1); } if (thumbQ.length) thumbRaf = requestAnimationFrame(step); };
  thumbRaf = requestAnimationFrame(step);
}
let hoverRaf = 0, hoverCard = null;
function animateCard(cardEl) {
  cancelAnimationFrame(hoverRaf); if (!cardEl) return;
  const c = cardEl.querySelector('canvas.vth'); if (!c) return; const k = c.dataset.tk, key = ['fx','look','tr','xt'].includes(k) ? c.dataset.tv : +c.dataset.tv, t0 = performance.now();
  const step = now => { const t = (now - t0) / 1000; drawThumb(c, k, key, k === 'xt' ? .6 + (t % 1.8) : k === 'tr' ? t % 2 : k === 'text' || k === 'shape' ? t % 2.5 : .2 + t); hoverRaf = requestAnimationFrame(step); };
  hoverRaf = requestAnimationFrame(step);
}
function useCard(kind, key, where, target, asLayer, at, trackId) {
  let vp = null; if (kind === 'fxv') { const v = D.FXV[+key]; if (!v) return; kind = 'fx'; key = v.base; vp = v.p; }
  if (!target && !asLayer && msel.size > 1 && ['fx', 'preset', 'look', 'tr', 'xt'].includes(kind)) { const list = allClips().filter(c => msel.has(c.id) && c.type !== 'audio'); pushHist(); list.forEach(c => { if (kind === 'fx') addFx(key, vp, true, c); else if (kind === 'preset') D.PRESETS[+key].fx.forEach(([id, p]) => addFx(id, p, true, c)); else if (kind === 'look' && c.type !== 'text' && c.type !== 'shape') { c.look = key; c.lookAmt = 1; } else if (kind === 'tr') c[where === 'out' ? 'tout' : 'tin'] = {type:key, d:.4}; else if (kind === 'xt' && prevClip(c)) c.tx = {type:key, d:.5}; }); commit(); toast('Applied to ' + list.length + ' clips.'); return; }
  const tgt = target || (asLayer ? null : selVisual());
  if (kind === 'fx') { if (tgt && !asLayer) addFx(key, vp, false, tgt); else addEffectLayer([[key, vp || {}]], null, at, trackId); }
  else if (kind === 'preset') { if (tgt && !asLayer) applyPreset(+key, tgt); else addEffectLayer(D.PRESETS[+key].fx, null, at, trackId, D.PRESETS[+key].n); }
  else if (kind === 'tr') setTrans(key, where || 'in', target);
  else if (kind === 'xt') setXT(key, target);
  else if (kind === 'look') { if (tgt && !asLayer && tgt.type !== 'text' && tgt.type !== 'shape') setLook(key, tgt); else addEffectLayer([], key, at, trackId, U.lookDef(key).n); }
  else if (kind === 'text') addText(+key, at, trackId);
  else if (kind === 'shape') addShape(+key, at, trackId);
}

/* ---------- command palette ---------- */
function commands() {
  const a = [
    ['Split at playhead', 'cut', split, 'S'], ['Delete clip', 'remove', () => del(false), 'Del'], ['Delete and close gap', 'ripple', () => del(true), 'Shift Del'], ['Duplicate clip', 'copy', dup, 'Ctrl D'],
    ['Freeze frame', 'still hold', freeze, 'F'], ['Detach audio', 'separate sound', detachAudio, ''], ['Add marker', 'beat', toggleMarker, 'M'], ['Detect strong beats', 'music sync bpm kick', () => detectBeats('strong'), ''], ['Detect every hit', 'beats snare hihat', () => detectBeats('every'), ''],
    ['Remove silence (AutoCut 1.0)', 'autocut silence', () => autocut1(.1), ''], ['Cut on beats (AutoCut 2.0)', 'autocut beat', autocut2, ''], ['Split at camera cuts (Scene Detect)', 'scene cuts', sceneDetect, ''], ['Match loudness', 'volume normalize', loudnessMatch, ''],
    ['Add empty effect layer', 'adjustment layer effect', () => addEffectLayer([], null), ''], ['Add track', 'new track layer', () => { pushHist(); insertTrack(0); commit(); }, ''],
    ['Import media', 'add files video photo song', () => $('#mediaIn').click(), ''], ['Export video', 'render save mp4', exportDlg, ''], ['Undo', '', undo, 'Ctrl Z'], ['Redo', '', redo, 'Ctrl Y'],
    ['Toggle snapping', 'magnet', () => $('#bSnap').click(), ''], ['Toggle ripple', '', () => $('#bRipple').click(), ''], ['Show safe zones', 'tiktok guides', () => $('#tSafe').click(), ''], ['Zoom timeline to fit', 'fit', fitTimeline, ''],
    ['Open Music studio', 'beat fl', () => DT.mu.open(), ''], ['Open plugin store', 'plugins', () => { $('#edBack').click(); DT.go('plugins'); }, ''], ['Back to launcher', 'home', () => $('#edBack').click(), '']
  ].map(([n, k, f, s]) => ({n, k, f, s, g:'Action'}));
  D.FX.forEach(f => a.push({n:f.n, k:f.cat + ' effect ' + f.d, f:() => useCard('fx', f.id), s:'', g:f.cat, pro:f.pro}));
  D.PRESETS.forEach((s, i) => a.push({n:s.n, k:'preset ' + s.g + ' ' + s.d, f:() => useCard('preset', i), s:'', g:'Preset'}));
  D.TRANS.filter(t => t.id !== 'none').forEach(t => { a.push({n:t.n + ' in', k:'transition start', f:() => setTrans(t.id, 'in'), s:'', g:'Transition', pro:t.pro}); a.push({n:t.n + ' out', k:'transition end', f:() => setTrans(t.id, 'out'), s:'', g:'Transition', pro:t.pro}); });
  D.LOOKS.forEach(l => a.push({n:l.n, k:'look filter color grade', f:() => useCard('look', l.id), s:'', g:'Filter'}));
  D.TEXTS.forEach((t, i) => a.push({n:t.n, k:'text title ' + t.t.s, f:() => addText(i), s:'', g:'Text'}));
  D.SHAPES.forEach((s, i) => a.push({n:s.n, k:'shape sticker', f:() => addShape(i), s:'', g:'Shape'}));
  return a;
}
let palItems = [], palIdx = 0;
function openPal() { stopPlay(); $('#pal').hidden = false; $('#palq').value = ''; palFilter(); $('#palq').focus(); }
function closePal() { $('#pal').hidden = true; }
function palFilter() {
  const q = $('#palq').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean), all = commands();
  palItems = (words.length ? all.map(c => { const n = c.n.toLowerCase(), hay = n + ' ' + c.k.toLowerCase() + ' ' + c.g.toLowerCase(); if (!words.every(w => hay.includes(w))) return null; return [c, (n.startsWith(q) ? 3 : 0) + (n.includes(q) ? 2 : 0) + (c.g === 'Action' ? 1 : 0)]; }).filter(Boolean).sort((a, b) => b[1] - a[1]).map(x => x[0]) : all.filter(c => c.g === 'Action')).slice(0, 60);
  palIdx = 0; drawPal();
}
function drawPal() {
  $('#pallist').innerHTML = palItems.length ? palItems.map((c, i) => `<button class="pi${i === palIdx ? ' on' : ''}" data-pi="${i}"><span class="pg">${c.g}</span><span class="pn">${esc(c.n)}${c.pro ? ' <i class="protag">Pro</i>' : ''}</span><kbd>${c.s}</kbd></button>`).join('') : '<p class="empty" style="padding:16px">Nothing found. Try “shake”, “glow”, “split” or “title”.</p>';
  const on = $('#pallist .pi.on'); if (on) on.scrollIntoView({block:'nearest'});
}
function runPal(i) { const c = palItems[i]; closePal(); if (c) setTimeout(() => c.f(), 0); }

/* ---------- export ---------- */
function proItemsUsed() { const s = new Set(); allClips().forEach(c => { c.fx.forEach(f => { const d = fxDef(f.id); if (d && d.pro && !f.off) s.add(d.n); }); [c.tin, c.tout].forEach(x => { const d = x && trDef(x.type); if (d && d.pro) s.add(d.n); }); const xd = c.tx && xtDef(c.tx.type); if (xd && xd.pro) s.add(xd.n); if (c.matte && c.matte !== 'none') s.add('Track matte'); if (c.mb && +c.mb.on) s.add('Motion blur'); }); return [...s]; }
const isUltra = () => DT.st.plan === 'ultra';
async function exportDlg() {
  if (!P || !R) return; stopPlay(); const d = dur(); if (d <= 0) { toast('Add a clip first.'); return; }
  const ultra = isUltra(), proUsed = isPro() ? [] : proItemsUsed(), maxS = R.G.maxSize ? R.G.maxSize() : 8192, short = Math.min(P.w, P.h), long = Math.max(P.w, P.h);
  const res = [[720,'720p'],[1080,'1080p HD'],[1440,'1440p 2K'],[2160,'2160p 4K'],[4320,'4320p 8K' + (ultra ? '' : ', Ultra')]];
  const fps = [[24,'24'],[25,'25'],[30,'30'],[50,'50'],[60,'60'],[120,'120' + (ultra ? '' : ', Ultra')]];
  const fmts = [['mp4','MP4, H.264'],['mp4-hevc','MP4, HEVC H.265' + (ultra ? '' : ', Ultra')],['mp4-av1','MP4, AV1' + (ultra ? '' : ', Ultra')],['webm','WebM, VP9'],['wav','Audio only, WAV'],['m4a','Audio only, AAC']];
  const q = [[8,'Standard'],[16,'High'],[30,'Max'],[60,'Master' + (ultra ? '' : ', Ultra')]];
  const rng = P.range && P.range.out > P.range.in + .05;
  DT.openDlg(`<div class="head"><div><h2>Export</h2><p class="lede">${fmt(d)} long, ${P.w} × ${P.h}. Every frame is rendered exactly with full quality sampling.</p></div><button class="btn sm" data-close>Close</button></div>
  <div class="expbox" id="expbox">${proUsed.length ? `<p class="lockline"><svg class="i"><use href="#lock"/></svg>This edit uses Pro items: ${esc(proUsed.join(', '))}. Remove them or upgrade to export. <button class="lnk" data-plan-open>See plans</button></p>` : ''}
  <div class="frow4">
    <label class="ffield"><span>Format</span><select class="sel2" id="exF">${fmts.map(([v, n]) => `<option value="${v}"${!ultra && /hevc|av1/.test(v) ? ' disabled' : ''}>${n}</option>`).join('')}</select></label>
    <label class="ffield"><span>Resolution</span><select class="sel2" id="exR">${res.map(([v, n]) => { const L = Math.round(long * v / short); return `<option value="${v}"${v === Math.min(1080, short) || (v === 1080 && short >= 1080) ? ' selected' : ''}${(v === 4320 && !ultra) || L > maxS ? ' disabled' : ''}>${n}${L > maxS ? ', too big for this GPU' : ''}</option>`; }).join('')}</select></label>
    <label class="ffield"><span>Frame rate</span><select class="sel2" id="exP">${fps.map(([v, n]) => `<option value="${v}"${v === (P.fps || 30) ? ' selected' : ''}${v === 120 && !ultra ? ' disabled' : ''}>${n} fps</option>`).join('')}</select></label>
    <label class="ffield"><span>Quality</span><select class="sel2" id="exQ">${q.map(([v, n]) => `<option value="${v}"${v === 30 ? ' selected' : ''}${v === 60 && !ultra ? ' disabled' : ''}>${n}</option>`).join('')}</select></label>
  </div>
  <div class="frow4">
    <label class="ffield"><span>Color</span><select class="sel2" id="exC"><option value="sdr">SDR, Rec. 709</option><option value="hdr" disabled>HDR10, needs the native engine</option></select></label>
    <label class="ffield"><span>Range</span><select class="sel2" id="exRg"><option value="all">Whole project</option><option value="io"${rng ? ' selected' : ' disabled'}>In to Out${rng ? `, ${fmt(P.range.out - P.range.in)}` : ' (press I and O)'}</option></select></label>
    <label class="ffield"><span>Loudness</span><select class="sel2" id="exL"><option value="-14">−14 LUFS, social and YouTube</option><option value="-11">−11 LUFS, loud</option><option value="keep">Keep my mix, stop clipping</option></select></label>
  </div>
  <p class="k" id="exInfo">Checking what this computer can encode…</p>
  ${!ultra ? '<p class="k">4K, 60 fps and Max quality are free. Ultra adds 8K, 120 fps, HEVC, AV1 and Master quality. <button class="lnk" data-plan-open>See plans</button></p>' : ''}
  <div class="row"><button class="btn pri" id="exGo"${proUsed.length ? ' disabled' : ''}><svg class="i"><use href="#upload"/></svg>Export</button><button class="btn" id="exPng"><svg class="i"><use href="#image"/></svg>Save this frame as PNG</button></div></div>`);
  const check = async () => {
    const f = $('#exF').value, r = +$('#exR').value, fr = +$('#exP').value, k = r / short, W = even(P.w * k), H = even(P.h * k), info = $('#exInfo'); if (!info) return;
    if (f === 'wav') { info.textContent = 'Sound only, uncompressed WAV.'; $('#exGo').disabled = !!proUsed.length; return; }
    if (f === 'm4a') { const c = await DT.exp.caps(); if (!$('#exInfo')) return; info.textContent = c.aac ? 'Sound only, AAC.' : 'This browser has no AAC encoder. Pick WAV, or export from Chrome on Windows or the desktop app.'; $('#exGo').disabled = !c.aac || !!proUsed.length; return; }
    const c = await DT.exp.caps(W, H, fr); const key = f === 'mp4-hevc' ? 'hevc' : f === 'mp4-av1' ? 'av1' : f === 'webm' ? 'vp9' : 'h264';
    const ok = !!c[key]; if (!$('#exInfo')) return;
    info.textContent = !c.webcodecs ? 'This browser cannot encode video. Use Chrome or Edge on a computer, or the desktop app.' : ok ? `${W} × ${H} at ${fr} fps, about ${Math.round(bitrateFor(W, H, fr, +$('#exQ').value) / 1e6)} Mbps. Your computer can encode this.` : `Your computer's encoder cannot make ${key.toUpperCase()} at ${W} × ${H}, ${fr} fps. Try another format or a smaller size.`;
    $('#exGo').disabled = !ok || !!proUsed.length;
  };
  ['#exF', '#exR', '#exP', '#exQ'].forEach(id => $(id).onchange = check); check();
  $('#exGo').onclick = () => runExport($('#exF').value, +$('#exR').value, +$('#exP').value, +$('#exQ').value, $('#exRg').value === 'io', $('#exL').value);
  $('#exPng').onclick = () => { const s = +$('#exR').value / short, ec = document.createElement('canvas'); ec.width = even(P.w * s); ec.height = even(P.h * s); syncMedia(T, false); R.G.setHQ && R.G.setHQ(true); R.render(ec, ec.getContext('2d'), T); R.G.setHQ && R.G.setHQ(false); ec.toBlob(b => { if (b) DT.saveFile(safeName() + '-frame.png', b); }, 'image/png'); };
}
const bitrateFor = (W, H, fr, q) => Math.min(4e8, q * 1e6 * (W * H) / (1920 * 1080) * Math.sqrt(fr / 30));
const safeName = () => (P.name || 'detrim').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'detrim';
async function seekExact(T20) {
  const waits = [];
  for (const [c, t, T2] of mediaEntries(T20)) {
    if (c.type !== 'video' || t.hide) continue; const x = txExt(c, t.clips); if (T2 < c.start - x.pre || T2 >= cend(c) + x.post) continue;
    const e = elFor(c); if (!e) continue; const el = e.el, target = srcAtX(c, T2 - c.start, (media.get(c.media) || {}).dur);
    if (!el.paused) el.pause();
    if (Math.abs(el.currentTime - target) > .0005 || el.readyState < 2) {
      waits.push(new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; el.addEventListener('seeked', fin, {once:true}); setTimeout(fin, 2500); try { el.currentTime = target; } catch (er) { fin(); } }));
    }
  }
  if (waits.length) await Promise.all(waits);
}
async function runExport(fmtSel, shortSide, fps, mbps, useRange, loud) {
  const off = useRange && P.range ? P.range.in : 0, d = useRange && P.range ? P.range.out - P.range.in : dur(), s = shortSide / Math.min(P.w, P.h), W = even(P.w * s), H = even(P.h * s);
  let cancel = false; exporting = true; R.reset(); stopPlay();
  $('#expbox').innerHTML = `<p class="k" id="exTxt">Preparing…</p><div class="prog"><i id="exBar"></i></div><div class="row"><button class="btn" id="exCancel">Cancel</button></div>`;
  $('#exCancel').onclick = () => { cancel = true; };
  const setP = (p, txt) => { const b = $('#exBar'); if (b) b.style.width = (p * 100).toFixed(1) + '%'; const t = $('#exTxt'); if (t && txt) t.textContent = txt; };
  try {
    setP(.01, 'Mixing the sound…');
    const mix = await DT.exp.mixProject(P, media, off + d);
    if (off > 0 && mix.buffer) { const b = mix.buffer, sr = b.sampleRate, a = Math.floor(off * sr), n = Math.max(1, Math.min(b.length - a, Math.round(d * sr))), nb = new AudioBuffer({length:n, sampleRate:sr, numberOfChannels:b.numberOfChannels}); for (let ch = 0; ch < b.numberOfChannels; ch++) nb.copyToChannel(b.getChannelData(ch).subarray(a, a + n), ch); mix.buffer = nb; }
    let loudNote = '';
    if (mix.any && mix.buffer) { setP(.03, 'Mastering the sound…'); const r = DT.exp.master(mix.buffer, {target:loud === 'keep' ? null : +(loud || -14), ceiling:-1}); loudNote = loud === 'keep' ? `Sound peaks kept under −1 dB (${r.after} LUFS).` : `Sound mastered from ${r.before} to ${r.after} LUFS, peaks under −1 dB.`; }
    if (fmtSel === 'wav' || fmtSel === 'm4a') {
      if (!mix.any) throw new Error('This edit has no sound to export.');
      let out;
      if (fmtSel === 'm4a') { const r = await DT.exp.audioFile(mix.buffer, p => setP(p, 'Encoding AAC…')); if (!r) throw new Error('This browser has no AAC encoder. Pick WAV instead.'); out = {blob:r.blob, name:safeName() + '.m4a', note:loudNote}; }
      else out = {blob:DT.exp.wav(mix.buffer), name:safeName() + '.wav', note:loudNote};
      done(out); return;
    }
    const ec = document.createElement('canvas'); ec.width = W; ec.height = H; const eg = ec.getContext('2d');
    R.G.setHQ && R.G.setHQ(true);
    const r = await DT.exp.video({w:W, h:H, fps, dur:d, bitrate:bitrateFor(W, H, fps, mbps), canvas:ec, audio:mix.any ? mix.buffer : null, prefer:fmtSel,
      frame: async (T2) => { await seekExact(off + T2); R.render(ec, eg, off + T2); },
      onProgress: (p, phase, i, n) => { setP(p, phase === 'video' ? `Rendering frame ${i + 1} of ${n}…` : 'Encoding sound…'); if (phase === 'video' && i % 6 === 0) { T = off + i / fps; cx.drawImage(ec, 0, 0, cv.width, cv.height); updateTime(true); } },
      cancelled: () => cancel});
    if (!r) { $('#expbox').innerHTML = '<p class="k">Export cancelled.</p>'; return; }
    done({blob:r.blob, name:safeName() + '.' + r.ext, note:[loudNote, r.audio && r.audioCodec === 'opus' && r.ext === 'mp4' ? 'This browser has no AAC encoder, so the sound is Opus. It plays in Chrome, VLC and phones. For AAC, export from Chrome on Windows or the desktop app.' : ''].filter(Boolean).join(' ')});
  } catch (e) {
    $('#expbox').innerHTML = `<p class="lockline">Export failed: ${esc(e.message || String(e))}</p>`;
  } finally { exporting = false; R.G.setHQ && R.G.setHQ(false); requestDraw(); }
  function done(o) {
    $('#expbox').innerHTML = `<p><b>Your file is ready.</b> ${esc(o.name)}, ${(o.blob.size / 1e6).toFixed(1)} MB.</p>${o.note ? `<p class="k">${esc(o.note)}</p>` : ''}<div class="row"><button class="btn pri" id="exSave"><svg class="i"><use href="#download"/></svg>Save ${esc(o.name)}</button></div>`;
    $('#exSave').onclick = () => DT.saveFile(o.name, o.blob);
  }
}

/* ---------- wiring ---------- */
/* preview size. Auto: as many pixels as the preview box shows on this screen (sharp at any size, fullscreen too), never more than the project */
function previewSide() {
  const sel2 = +$('#pq').value, big = Math.max(P.w, P.h), cap = Math.min(big, (R && R.G.maxSize && R.G.maxSize()) || 8192);
  if (sel2 === 9999) return cap;
  if (sel2) return Math.min(cap, sel2);
  const h = $('#canholder'), fs = document.fullscreenElement, aw = fs ? innerWidth : h.clientWidth - 28, ah = fs ? innerHeight : h.clientHeight - 28, s = Math.min(Math.max(1, aw) / P.w, Math.max(1, ah) / P.h);
  return Math.min(cap, Math.max(720, Math.ceil(big * s * (devicePixelRatio || 1))));
}
function setupCanvas() { if (!P) return; const q = previewSide() * dyn, k = Math.min(1, q / Math.max(P.w, P.h)), w = even(P.w * k), h = even(P.h * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; fresh = true; } const v = P.w + 'x' + P.h; if (![...$('#aspect').options].some(o => o.value === v)) $('#aspect').insertAdjacentHTML('beforeend', `<option value="${v}">${P.w} × ${P.h}</option>`); $('#aspect').value = v; fitCanvas(); }
function fitTimeline() { if (geOn) { geFit(); return; } const w = $('#tlscroll').clientWidth - 40, d = Math.max(dur(), 5); pxs = clamp(w / d, 10, 400); $('#tlZoom').value = pxs; renderTimeline(); $('#tlscroll').scrollLeft = 0; }
const typing = e => { const t = e.target; return t && ((t.tagName === 'INPUT' && !['range','checkbox','color'].includes(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); };
function ensureUI() {
  if (uiReady) return; uiReady = true; geUI();
  $('#pq').value = String(st.prefs.q ?? 0); $('#bSnap').setAttribute('aria-pressed', String(snapOn)); $('#tlHint').textContent = hintText;
  new ResizeObserver(() => fitCanvas()).observe($('#canholder'));
  $('#edBack').onclick = async () => { stopPlay(); closePal(); if (DT.browse) DT.browse.park(false); await saveProject(); DT.leaveStudio('ed'); };
  $('#tPlay').onclick = () => playing ? stopPlay() : play();
  $('#tStart').onclick = () => seek(0); $('#tPrev').onclick = () => seek(T - 1 / P.fps); $('#tNext').onclick = () => seek(T + 1 / P.fps);
  $('#tLoop').onclick = () => { loop = !loop; $('#tLoop').setAttribute('aria-pressed', String(loop)); };
  $('#tSafe').onclick = () => { showSafe = !showSafe; $('#tSafe').setAttribute('aria-pressed', String(showSafe)); drawSafe(); };
  $('#tFull').onclick = () => { const el = $('#canholder'); try { (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen()).catch(() => toast('Full screen is not available here.')); } catch (e) { toast('Full screen is not available here.'); } };
  $('#pq').onchange = () => { setupCanvas(); requestDraw(); };
  $('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
  $('#cmdBtn').onclick = openPal;
  $('#pname').addEventListener('change', e => { P.name = e.target.value.trim() || 'Untitled project'; e.target.value = P.name; markDirty(); });
  $('#aspect').onchange = e => { pushHist(); const [w, h] = e.target.value.split('x').map(Number); P.w = w; P.h = h; setupCanvas(); commit(); };
  $('#saveJson').onclick = () => { const o = JSON.parse(JSON.stringify(P)); delete o.thumb; DT.saveFile(safeName() + '.json', JSON.stringify(o, null, 1)); };
  $('#exportBtn').onclick = exportDlg;
  $('#bSplit').onclick = split; $('#bDel').onclick = () => del(false); $('#bDup').onclick = dup; $('#bMark').onclick = toggleMarker; $('#bFreeze').onclick = freeze; $('#bDetach').onclick = detachAudio;
  $('#bAddTrack').onclick = () => { pushHist(); insertTrack(0); commit(); toast('Track added at the top.'); };
  $('#bSnap').onclick = () => { snapOn = !snapOn; $('#bSnap').setAttribute('aria-pressed', String(snapOn)); toast(snapOn ? 'Snapping on.' : 'Snapping off.'); };
  $('#bRipple').onclick = () => { ripple = !ripple; $('#bRipple').setAttribute('aria-pressed', String(ripple)); toast(ripple ? 'Ripple on: deleting closes the gap.' : 'Ripple off. The main track still closes gaps.'); };
  const zoomTo = z => { const sc = $('#tlscroll'), mid = (sc.scrollLeft + sc.clientWidth / 2) / pxs; pxs = clamp(z, 10, 400); $('#tlZoom').value = pxs; renderTimeline(); sc.scrollLeft = mid * pxs - sc.clientWidth / 2; };
  $('#tlZoom').oninput = e => zoomTo(+e.target.value);
  $('#bZin').onclick = () => zoomTo(pxs * 1.3); $('#bZout').onclick = () => zoomTo(pxs / 1.3); $('#bFit').onclick = fitTimeline;
  $('#tlscroll').addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) userScrollAt = performance.now(); if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(pxs * (e.deltaY < 0 ? 1.15 : .87)); } }, {passive:false});
  $('#tlscroll').addEventListener('scroll', () => { $('#tlheads').scrollTop = $('#tlscroll').scrollTop; });
  $('#truler').addEventListener('pointerdown', e => { e.preventDefault(); scrubbing = true; seek(xToT(e.clientX)); const mv = m => { seek(xToT(m.clientX)); const sc = $('#tlscroll'), r = sc.getBoundingClientRect(); if (m.clientX > r.right - 24) sc.scrollLeft += 18; else if (m.clientX < r.left + 24) sc.scrollLeft -= 18; }; const up = () => { scrubbing = false; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  $('#tracks').addEventListener('pointerdown', e => {
    if (e.button > 0) return; const cl = e.target.closest('.clip');
    if (!cl) { msel.clear(); select(null); renderTimeline(); seek(xToT(e.clientX)); return; }
    const c = find(cl.dataset.clip); if (!c) return;
    if (e.shiftKey || e.ctrlKey || e.metaKey) { if (sel && sel !== c.id) msel.add(sel); if (msel.has(c.id)) { msel.delete(c.id); if (sel === c.id) sel = [...msel][0] || null; } else { msel.add(c.id); sel = c.id; } renderTimeline(); renderInsp(); toast(msel.size > 1 ? msel.size + ' clips selected. Drag to move them together, Delete removes them, effects apply to all.' : '', 2500); return; }
    if (!msel.has(c.id)) msel.clear(); select(c.id); startDrag(e, c, e.target.dataset.h || null);
  });
  $('#tracks').addEventListener('contextmenu', e => { const cl = e.target.closest('.clip'); if (!cl) return; e.preventDefault(); select(cl.dataset.clip); ctxMenu(e.clientX, e.clientY, find(cl.dataset.clip)); });
  $('#ctx').addEventListener('click', e => { const b = e.target.closest('[data-cx]'); if (b) ctxRun(b.dataset.cx); });
  document.addEventListener('pointerdown', e => { if (!$('#ctx').hidden && !e.target.closest('#ctx')) $('#ctx').hidden = true; });
  $('#tlheads').addEventListener('click', e => {
    if (e.target.closest('#bAddTrack2')) { pushHist(); insertTrack(P.tracks.length); commit(); return; }
    const b = e.target.closest('button'); if (!b) return; const t = tr(b.dataset.tmute || b.dataset.thide || b.dataset.tlock); if (!t) return; pushHist(); if (b.dataset.tmute) t.mute = !t.mute; else if (b.dataset.thide) t.hide = !t.hide; else t.lock = !t.lock; commit();
  });
  $('#tlheads').addEventListener('dblclick', e => { const th = e.target.closest('[data-tid]'); if (th && e.target.closest('.tn')) renameTrack(tr(th.dataset.tid)); });
  $('#tlheads').addEventListener('contextmenu', e => { const th = e.target.closest('[data-tid]'); if (!th) return; e.preventDefault(); trackMenu(e.clientX, e.clientY, tr(th.dataset.tid)); });
  $('#tlheads').addEventListener('pointerdown', e => {
    const rz = e.target.closest('[data-tres]'); if (!rz) return; e.preventDefault(); const t = tr(rz.dataset.tres), y0 = e.clientY, h0 = t.h;
    const mv = m => { t.h = clamp(Math.round(h0 + m.clientY - y0), 30, 160); $(`#tlheads [data-tid="${t.id}"]`).style.height = t.h + 'px'; $(`#tracks [data-track="${t.id}"]`).style.height = t.h + 'px'; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); renderTimeline(); markDirty(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });
  // drag and drop: media, library cards, files
  document.addEventListener('dragstart', e => { const m = e.target.closest && e.target.closest('[data-dragm]'), v = e.target.closest && e.target.closest('[data-vk]'); if (m) e.dataTransfer.setData('text/detrim-media', m.dataset.dragm); else if (v) e.dataTransfer.setData('text/detrim-card', v.dataset.vk + '|' + v.dataset.vv); });
  const clearDrop = () => $$('#tracks .trk,.clip.dropon').forEach(t => t.classList.remove('drop', 'dropon'));
  $('#tracks').addEventListener('dragover', e => { e.preventDefault(); clearDrop(); const cl = e.target.closest('.clip'); if (cl && [...e.dataTransfer.types].includes('text/detrim-card')) cl.classList.add('dropon'); else { const t = e.target.closest('.trk'); if (t) t.classList.add('drop'); } });
  $('#tracks').addEventListener('dragleave', clearDrop);
  $('#tracks').addEventListener('drop', async e => {
    e.preventDefault(); e.stopPropagation(); clearDrop();
    const id = e.dataTransfer.getData('text/detrim-media'), cardv = e.dataTransfer.getData('text/detrim-card'), te = e.target.closest('.trk'), cl = e.target.closest('.clip'), at = Math.max(0, xToT(e.clientX));
    let trackId = te && te.dataset.track;
    if (te && te.dataset.newtrack) { const mm = id && media.get(id), isA = (mm && mm.kind === 'audio') || (cardv && cardv.startsWith('sfx|')) || (!id && !cardv && [...e.dataTransfer.files].every(f => /^audio/.test(f.type))); pushHist(); trackId = insertTrack(isA ? P.tracks.length : 0).id; }
    if (cardv) { const [k, v] = cardv.split('|'); if (cl && find(cl.dataset.clip) && ['fx','preset','look','tr','xt'].includes(k)) { const tc = find(cl.dataset.clip); let tg = tc; if (k === 'xt') { const r = cl.getBoundingClientRect(), nx = nextClip(tc); if (e.clientX > r.left + r.width / 2 && nx) tg = nx; } useCard(k, v, 'in', tg); } else if (k === 'tr' || k === 'xt') toast('Drop a transition on a clip, near the cut you want.'); else useCard(k, v, 'in', null, true, at, trackId); return; }
    if (id) addClip(id, trackId, at);
    else if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files, trackId, at);
  });
  const ed = $('#ed');
  ed.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#canholder').classList.add('over'); } });
  ed.addEventListener('dragleave', e => { if (!ed.contains(e.relatedTarget)) $('#canholder').classList.remove('over'); });
  ed.addEventListener('drop', e => { e.preventDefault(); $('#canholder').classList.remove('over'); if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files); });
  $('#insp').addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('text/detrim-card') && sel) e.preventDefault(); });
  $('#insp').addEventListener('drop', e => { const v = e.dataTransfer.getData('text/detrim-card'); if (!v || !sel) return; e.preventDefault(); e.stopPropagation(); const [k, key] = v.split('|'); useCard(k, key, 'in', find(sel)); });
  $('#mediaIn').onchange = e => { const f = e.target.files; if (f.length) importFiles(f); e.target.value = ''; };
  $('#xf').addEventListener('pointerdown', xfDrag);
  cv.addEventListener('pointerdown', canvasPick);
  const editText = () => { const c = sel && find(sel); if (!c || c.type !== 'text') return; itab = 'text'; renderInsp(); const ta = $('#insp textarea'); if (ta) { ta.focus(); ta.select(); } };
  cv.addEventListener('dblclick', editText); $('#xf').addEventListener('dblclick', editText);
  $('#libtabs').addEventListener('click', e => { const b = e.target.closest('[data-ltab]'); if (b) { libTab = b.dataset.ltab; $('#libq').value = ''; renderLib(); } });
  $('#libchips').addEventListener('click', e => { const b = e.target.closest('[data-chip]'); if (b) { libChip = b.dataset.chip; renderLib(); } });
  $('#libq').addEventListener('input', () => renderLib());
  $('#libpane').addEventListener('pointerover', e => { const c = e.target.closest('.vcard'); if (c && c !== hoverCard) { hoverCard = c; animateCard(c); } });
  $('#libpane').addEventListener('pointerleave', () => { hoverCard = null; animateCard(null); });
  $('#libpane').addEventListener('pointermove', e => { const mt = e.target.closest('.mt[data-scrub]'); if (!mt || !mt.dataset.scrub) return; const m = media.get(mt.dataset.scrub); if (!m || !m.ana || !m.ana.frames.length) return; const r = mt.getBoundingClientRect(), f = m.ana.frames[clamp(Math.floor((e.clientX - r.left) / r.width * m.ana.frames.length), 0, m.ana.frames.length - 1)]; mt.style.backgroundImage = `url(${f.url})`; mt.dataset.on = '1'; });
  $('#libpane').addEventListener('pointerout', e => { const mt = e.target.closest('.mt[data-scrub]'); if (!mt || !mt.dataset.on || (e.relatedTarget && mt.contains(e.relatedTarget))) return; const m = media.get(mt.dataset.scrub); if (m && m.thumb) mt.style.backgroundImage = `url(${m.thumb})`; delete mt.dataset.on; });
  $('#libpane').addEventListener('contextmenu', e => {
    const c = e.target.closest('.vcard'); if (!c) return; e.preventDefault(); const m = $('#ctx'), k = c.dataset.vk;
    const opts = k === 'tr' ? [['in','Use at the start'],['out','Use at the end'],['both','Use at the start and end']] : ['fx','preset','look'].includes(k) ? [['clip','Add to the selected clip'],['layer','Add as an effect layer']] : [['add','Add at the playhead']];
    m.innerHTML = opts.map(([w, n]) => `<button data-cw="${w}"><span>${n}</span><kbd></kbd></button>`).join(''); m.hidden = false; m.style.left = e.clientX + 'px'; m.style.top = e.clientY + 'px';
    m.onclick = ev => { const b = ev.target.closest('[data-cw]'); if (!b) return; m.hidden = true; m.onclick = null; const w = b.dataset.cw;
      if (k === 'tr') setTrans(c.dataset.vv, w); else if (w === 'clip') { const t = needSel(['video','image','text','shape','effect']); if (t) useCard(k, c.dataset.vv, null, t); } else useCard(k, c.dataset.vv, null, null, w === 'layer'); };
  });
  $('#libpane').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('vcard')) useCard(e.target.dataset.vk, e.target.dataset.vv); });
  $('#palq').addEventListener('input', palFilter);
  $('#palq').addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); palIdx = Math.min(palItems.length - 1, palIdx + 1); drawPal(); } else if (e.key === 'ArrowUp') { e.preventDefault(); palIdx = Math.max(0, palIdx - 1); drawPal(); } else if (e.key === 'Enter') { e.preventDefault(); runPal(palIdx); } else if (e.key === 'Escape') closePal(); });
  $('#pal').addEventListener('click', e => { const b = e.target.closest('[data-pi]'); if (b) runPal(+b.dataset.pi); else if (e.target === $('#pal')) closePal(); });
  ed.addEventListener('click', e => {
    const t = e.target; let b;
    if (b = t.closest('[data-fav]')) { e.stopPropagation(); const k = b.dataset.fav; st.favs = st.favs.includes(k) ? st.favs.filter(x => x !== k) : [...st.favs, k]; DT.saveSettings(); renderLib(); return; }
    if (b = t.closest('.vcard')) { useCard(b.dataset.vk, b.dataset.vv); return; }
    if (b = t.closest('[data-addm]')) { addClip(b.dataset.addm, null, null); return; }
    if (b = t.closest('[data-insm]')) { insertMedia(b.dataset.insm, 'insert'); return; }
    if (b = t.closest('[data-overm]')) { insertMedia(b.dataset.overm, 'over'); return; }
    if (b = t.closest('[data-lt]')) { libTab = b.dataset.lt; libChip = 'All'; renderLib(); return; }
    if (b = t.closest('[data-three]')) { add3d(b.dataset.three); return; }
    if (b = t.closest('[data-sfxp]')) { DT.sfx.preview(b.dataset.sfxp); return; }
    if (b = t.closest('[data-sfxa]')) { addSfxLib(b.dataset.sfxa); return; }
    if (b = t.closest('[data-mask]')) { const c = find(sel); if (c) { pushHist(); const v = +b.dataset.mask; c.mask = Object.assign({cx:.5, cy:.5, w:.6, h:.6, rot:0, feather:v === 13 ? .02 : .03, inv:false}, c.mask || {}, {type:v}); if (v === 12 && c.mask.h === .6) c.mask.h = 1; commit(); if (v === 13 && !DT.seg.get(c.media)) DT.seg.restore(c.media).then(r => { if (r) { R.reset(); requestDraw(); renderInsp(); } }); } return; }
    if (b = t.closest('[data-three-preset]')) { add3d(null, +b.dataset.threePreset); return; }
    if (b = t.closest('[data-act="imp3d"]')) { importModels(); return; }
    if (b = t.closest('[data-three-moddel]')) { const id = b.dataset.threeModdel; const used = allClips().some(c => c.type === 'scene3d' && c.scene.objects.some(o => o.model === id)); if (used) { toast('That model is used in this project. Remove it from the scene first.'); return; } DT.three.removeModel(id).then(() => { myModels = null; renderLib(); toast('Model removed from this computer.'); }); return; }
    if (b = t.closest('[data-three-model]')) { const m = (myModels || []).find(x => x.id === b.dataset.threeModel); if (m) addModelObj(m); return; }
    if (b = t.closest('[data-o3sel]')) { const c = find(sel); if (c && c.scene) { c.scene.sel = b.dataset.o3sel; renderInsp(); } return; }
    if (b = t.closest('[data-o3del]')) { const c = find(sel); if (c && c.scene) { pushHist(); c.scene.objects = c.scene.objects.filter(o => o.id !== b.dataset.o3del); commit(); } return; }
    if (b = t.closest('[data-o3dup]')) { const c = find(sel); if (c && c.scene) { const o = c.scene.objects.find(x => x.id === b.dataset.o3dup); if (o) { pushHist(); const n = JSON.parse(JSON.stringify(o)); n.id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); n.x += 1.2; c.scene.objects.push(n); c.scene.sel = n.id; commit(); } } return; }
    if (b = t.closest('[data-gang]')) { const c = sel && find(sel); if (c && c.type === 'text') { pushHist(); c.text.grad = Object.assign({}, c.text.grad, {angle:+b.dataset.gang}); commit(); } return; }
    if (b = t.closest('[data-itab]')) { itab = b.dataset.itab; renderInsp(); return; }
    if (b = t.closest('[data-kf]')) { const c = find(sel), k = b.dataset.kf; pushHist(); const local = clamp(T - c.start, 0, clen(c)); c.kf[k] = c.kf[k] || []; const i = c.kf[k].findIndex(q => Math.abs(q.t - local) < .02); if (i >= 0) c.kf[k].splice(i, 1); else upsertKey(c.kf, k, val(c, k, local), local); commit(); return; }
    if (b = t.closest('[data-fxkf]')) { const c = find(sel), [i, k] = b.dataset.fxkf.split(':'), f = c.fx[+i]; pushHist(); const local = clamp(T - c.start, 0, clen(c)); f.kf = f.kf || {}; f.kf[k] = f.kf[k] || []; const j = f.kf[k].findIndex(q => Math.abs(q.t - local) < .02); if (j >= 0) f.kf[k].splice(j, 1); else upsertKey(f.kf, k, +pv(f, k, local), local); commit(); return; }
    if (b = t.closest('[data-kfgo]')) { const [k, i] = b.dataset.kfgo.split(':'), c = find(sel); seek(c.start + c.kf[k][+i].t); renderInsp(); return; }
    if (b = t.closest('[data-kfsel]')) { const [k, i] = b.dataset.kfsel.split(':'); kfSel = {p:k, i:+i}; renderInsp(); return; }
    if (b = t.closest('[data-kfdel]')) { const [k, i] = b.dataset.kfdel.split(':'), c = find(sel); pushHist(); c.kf[k].splice(+i, 1); kfSel = null; commit(); return; }
    if (b = t.closest('[data-ease]')) { const k = easeKey(); if (!k) return; pushHist(); k.e = D.EASES.find(x => x.id === b.dataset.ease).e.slice(); renderInsp(); requestDraw(); markDirty(); return; }
    if (b = t.closest('[data-mp]')) { motionPreset(b.dataset.mp); return; }
    if (b = t.closest('[data-curve]')) { if (!DT.has('velocity')) { DT.lockToast('velocity'); return; } const c = find(sel); pushHist(); const cu = D.CURVES.find(x => x.id === b.dataset.curve); c.curve = cu.id === 'const' ? null : cu.v.slice(); commit(); return; }
    if (b = t.closest('[data-fxdel]')) { const c = find(sel); pushHist(); c.fx.splice(+b.dataset.fxdel, 1); commit(); return; }
    if (b = t.closest('[data-fxreset]')) { const c = find(sel), f = c.fx[+b.dataset.fxreset]; pushHist(); f.p = U.fxDefaults(f.id); f.kf = {}; commit(); return; }
    if (b = t.closest('[data-fxup]')) { const c = find(sel), i = +b.dataset.fxup; if (!i) return; pushHist(); [c.fx[i - 1], c.fx[i]] = [c.fx[i], c.fx[i - 1]]; commit(); return; }
    if (b = t.closest('[data-fxtoggle]')) { const c = find(sel), f = c.fx[+b.dataset.fxtoggle]; f.open = f.open === false; renderInsp(); return; }
    if (t.closest('#insp') && (b = t.closest('[data-look]'))) { setLook(b.dataset.look); return; }
    if (b = t.closest('[data-plan-open]')) { DT.closeDlg && DT.closeDlg(); DT.openPlans(); return; }
    if (b = t.closest('[data-act]')) {
      const a = b.dataset.act, c = sel && find(sel);
      if (a === 'import') $('#mediaIn').click();
      if (a === 'track') startTrack();
      if (a === 'trackStop') { tracking = null; renderInsp(); }
      if (a === 'segRun') segRun(false);
      if (a === 'segRedo') segRun(true);
      if (a === 'beats') detectBeats('strong');
      if (a === 'beatsAll') detectBeats('every');
      if (a === 'aisettings') { $('#edBack').click(); DT.go('keys'); }
      if (a === 'autoedit') runAuto(); if (a === 'autoagain') runAuto(true); if (a === 'autopolish') runPolish();
      if (a === 'plans') DT.openPlans && DT.openPlans();
      if (a === 'beatramp') { const c = needSel(['video','image']); if (!c) return; if (!DT.has('velocity')) { DT.lockToast('velocity'); return; } if (!P.markers.some(m => m.k === 'beat')) { toast('Detect the beats of your song first (Audio tab or Ctrl K, Detect beats).'); return; } pushHist(); if (!beatRamp(c)) { hist.pop(); toast('No beats fall inside this clip.'); return; } commit(); toast('Speed now ramps into every beat. Add Twitch or Zoom bounce for the full velocity edit.'); }
      if (a === 'shotmatch') { const c = needSel(['video','image']); if (!c) return; const ref = find($('#smRef') && $('#smRef').value); if (!ref) { toast('Pick a clip to match.'); return; } shotMatch(c, ref); }
      if (a === 'graph') setGraph(true);
      if (a === 'grid') beatGrid($('#bpmIn') ? $('#bpmIn').value : 120);
      if (a === 'clearMarks') { pushHist(); P.markers = []; commit(); toast('Markers cleared.'); }
      if (a === 'ac1') autocut1(+($('#acLvl') ? $('#acLvl').value : .1));
      if (a === 'ac2') autocut2();
      if (a === 'scenes') sceneDetect();
      if (a === 'loud') loudnessMatch();
      if (a === 'detach') detachAudio();
      if (a === 'fxlayer') addEffectLayer([], null);
      if (a === 'music') DT.mu.open();
      if (a === 'getplugins') { $('#edBack').click(); DT.go('plugins'); }
      if (a === 'resetBasic' && c) { pushHist(); Object.assign(c, {x:0, y:0, scale:1, rot:0, opacity:1}); ANIM.forEach(k => delete c.kf[k]); commit(); }
      if (threeAct(a, c)) return;
      if (a === 'gradC3' && c && c.type === 'text') { pushHist(); c.text.grad = Object.assign({}, c.text.grad, {c3:'#7a1fa2'}); commit(); }
      if (a === 'upFont') { const cc = c; DT.fonts.pick().then(name => { if (name && cc && cc.type === 'text') { pushHist(); cc.text.font = name; commit(); } }); }
      if (a === 'resetCrop' && c) { pushHist(); c.crop = {l:0, r:0, t:0, b:0}; commit(); }
      if ((a === 'fitFrame' || a === 'fillFrame') && c && R) { // scale the cropped picture so it fits or fills the frame, centered
        pushHist(); const local = clamp(T - c.start, 0, clen(c)), os = val(c, 'scale', local), b = R.box(c, T), w0 = b.w / os, h0 = b.h / os;
        const sc = a === 'fitFrame' ? Math.min(P.w / w0, P.h / h0) : Math.max(P.w / w0, P.h / h0), ox = val(c, 'x', local), oy = val(c, 'y', local);
        setAnim(c, 'scale', num(sc)); setAnim(c, 'x', Math.round(P.w / 2 - (b.cx - ox))); setAnim(c, 'y', Math.round(P.h / 2 - (b.cy - oy))); commit(); }
      if (a === 'resetColor' && c) { pushHist(); c.color = {}; c.look = 'none'; commit(); }
    }
  });
  const insp = $('#insp');
  insp.addEventListener('input', onInspInput); insp.addEventListener('change', onInspChange);
  insp.addEventListener('pointerdown', () => { armed = true; }); insp.addEventListener('focusin', () => { armed = true; });
  document.addEventListener('keydown', e => {
    if ($('#ed').hidden || exporting || $('#modal').classList.contains('on')) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k.toLowerCase() === 'k') { e.preventDefault(); $('#pal').hidden ? openPal() : closePal(); return; }
    if (!$('#pal').hidden || typing(e)) return;
    if (k === 'Escape') { $('#ctx').hidden = true; msel.clear(); if (sel) select(null); renderTimeline(); return; }
    if (k === ' ') { e.preventDefault(); playing ? stopPlay() : play(); }
    else if (k === '/') { e.preventDefault(); openPal(); }
    else if (ctrl && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (ctrl && k.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (ctrl && k.toLowerCase() === 'a') { e.preventDefault(); msel.clear(); allClips().forEach(c => msel.add(c.id)); renderTimeline(); toast(msel.size + ' clips selected.'); }
    else if (ctrl && k.toLowerCase() === 'g') { e.preventDefault(); if (e.shiftKey) breakCompound(); else makeCompound(); }
    else if (ctrl && k.toLowerCase() === 'd') { e.preventDefault(); dup(); }
    else if (ctrl && k.toLowerCase() === 'c') { const c = sel && find(sel); if (c) { clipboard = JSON.stringify(c); toast('Clip copied.'); } }
    else if (ctrl && k.toLowerCase() === 'v') { e.preventDefault(); paste(); }
    else if (ctrl && k.toLowerCase() === 's') { e.preventDefault(); saveProject(); toast('Saved.'); }
    else if (ctrl && k.toLowerCase() === 'e') { e.preventDefault(); exportDlg(); }
    else if (k === 'F9' && ctrl) { e.preventDefault(); if (!geOn) setGraph(true); geEase('out'); }
    else if (ctrl) return;
    else if (k === 's' || k === 'S') split();
    else if (k === 'f' || k === 'F') freeze();
    else if (k === 'F9') { e.preventDefault(); if (!geOn) setGraph(true); geEase(ctrl && e.shiftKey ? 'out' : e.shiftKey ? 'in' : 'easy'); }
    else if (k === 'F3' && e.shiftKey) { e.preventDefault(); setGraph(!geOn); }
    else if ((k === 'Delete' || k === 'Backspace') && geOn && geSel.size) { e.preventDefault(); geDelete(); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); del(e.shiftKey); }
    else if (k === 'm' || k === 'M') toggleMarker();
    else if ((k === 'x' || k === 'X') && e.altKey) { P.range = null; markDirty(); renderTimeline(); toast('In and Out cleared.'); }
    else if (k === 'i' || k === 'I') { P.range = {in:num(T), out:P.range && P.range.out > T ? P.range.out : num(dur())}; markDirty(); renderTimeline(); toast('In set at ' + fmt(T) + '. Loop plays this range, export can use it.'); }
    else if (k === 'o' || k === 'O') { P.range = {in:P.range && P.range.in < T ? P.range.in : 0, out:num(T)}; markDirty(); renderTimeline(); toast('Out set at ' + fmt(T) + '.'); }
    else if (k === 'q' || k === 'Q' || k === 'w' || k === 'W') rippleTrim(k.toLowerCase() === 'q');
    else if (k === 'l' || k === 'L') { if (!playing) play(); }
    else if (k === 'k' || k === 'K') { if (playing) stopPlay(); }
    else if (k === 'j' || k === 'J') { stopPlay(); seek(Math.max(0, T - 1)); }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); const pts = [...new Set(allClips().flatMap(c => [c.start, cend(c)]).map(v => +v.toFixed(3)))].sort((a, b) => a - b); const n = k === 'ArrowUp' ? [...pts].reverse().find(v => v < T - .01) : pts.find(v => v > T + .01); if (n != null) seek(n); }
    else if (k === 'ArrowLeft') { e.preventDefault(); seek(T - (e.shiftKey ? 1 : 1 / P.fps)); }
    else if (k === 'ArrowRight') { e.preventDefault(); seek(T + (e.shiftKey ? 1 : 1 / P.fps)); }
    else if (k === 'Home') seek(0); else if (k === 'End') seek(dur());
    else if (k === '+' || k === '=') $('#bZin').click(); else if (k === '-') $('#bZout').click();
  });
  let rsT = 0; const reSize = () => { clearTimeout(rsT); rsT = setTimeout(() => { if (P && !$('#ed').hidden && +$('#pq').value === 0) { setupCanvas(); requestDraw(); } }, 120); };
  addEventListener('resize', reSize); document.addEventListener('fullscreenchange', reSize);
  threeNav();
  $('#insp').addEventListener('pointerdown', e => { const pad = e.target.closest('[data-orb]'); if (!pad) return; const c = sel && find(sel); if (!c || !c.scene) return; e.preventDefault(); pushHist();
    const r = pad.getBoundingClientRect(), set = m => { const u = clamp((m.clientX - r.left) / r.width, 0, 1), v = clamp((m.clientY - r.top) / r.height, 0, 1); c.scene.camera.az = Math.round((u - .5) * 360); c.scene.camera.el = Math.round((.5 - v) * 170); const dot = pad.querySelector('i'); if (dot) { dot.style.left = u * 100 + '%'; dot.style.top = v * 100 + '%'; } requestDraw(); softInsp(); };
    set(e); const up = () => { removeEventListener('pointermove', set); removeEventListener('pointerup', up); markDirty(); renderInsp(); }; addEventListener('pointermove', set); addEventListener('pointerup', up); });
  // resizable layout: drag the edges between library, preview, inspector and timeline
  const L = () => (DT.st.prefs.layout ||= {});
  const applyLayout = () => { const l = L(), ed = $('#ed'); ed.style.setProperty('--tlh', l.tlh ? l.tlh + 'px' : ''); ed.style.setProperty('--libw', l.libw ? l.libw + 'px' : ''); ed.style.setProperty('--inspw', l.inspw ? l.inspw + 'px' : ''); if (!l.tlh) ed.style.removeProperty('--tlh'); if (!l.libw) ed.style.removeProperty('--libw'); if (!l.inspw) ed.style.removeProperty('--inspw'); };
  applyLayout();
  const dragEdge = (el, kind, fn) => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); document.body.classList.add('resizing', kind); const s0 = {x:e.clientX, y:e.clientY, l:{...L()}};
      const mv = m => { fn(m, s0); applyLayout(); reSize(); };
      const up = () => { el.classList.remove('on'); document.body.classList.remove('resizing', kind); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); DT.saveSettings && DT.saveSettings(); dispatchEvent(new Event('resize')); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  };
  dragEdge($('#hsplit'), 'row', (m, s0) => { const cur = s0.l.tlh || $('#tl').getBoundingClientRect().height; L().tlh = Math.round(clamp(cur + (s0.y - m.clientY), 120, innerHeight - 260)); });
  dragEdge($('#vsplitL'), 'col', (m, s0) => { const cur = s0.l.libw || ($('.libmain').getBoundingClientRect().width); L().libw = Math.round(clamp(cur + (m.clientX - s0.x), 170, 560)); });
  dragEdge($('#vsplitR'), 'col', (m, s0) => { const cur = s0.l.inspw || $('#insp').getBoundingClientRect().width; L().inspw = Math.round(clamp(cur - (m.clientX - s0.x), 220, 560)); });
  for (const [id, k] of [['hsplit', 'tlh'], ['vsplitL', 'libw'], ['vsplitR', 'inspw']]) $('#' + id).addEventListener('dblclick', () => { delete L()[k]; applyLayout(); DT.saveSettings && DT.saveSettings(); dispatchEvent(new Event('resize')); });
  addEventListener('resize', () => { if (P && !$('#ed').hidden) { drawStrips(); drawWaves(); if ($('#egraph')) drawEase(); if ($('#sgraph')) drawSpeed(); } });
  addEventListener('beforeunload', () => { if (P) saveProject(); });
}

/* ---------- open ---------- */
async function loadProject(p) {
  stopPlay(); [...els.keys()].forEach(dropEl); media.clear(); R && R.reset();
  P = migrate(p); let missing = 0;
  for (const x of P.media) { try { const rec = await DT.idb.get('media', x.id); if (rec && rec.blob) await registerMedia(rec.blob, rec.name, rec.kind, rec.id, false); else missing++; } catch (e) { missing++; } }
  T = 0; sel = null; hist = []; fut = []; kfSel = null; itab = null; dyn = 1;
  $('#pname').value = P.name; setupCanvas(); renderLib(); renderTimeline(); renderInsp(); requestDraw(); setSaved('ok');
  if (missing) toast(missing + ' media file' + (missing > 1 ? 's are' : ' is') + ' missing. Import ' + (missing > 1 ? 'them' : 'it') + ' again from Media.');
}
async function open(id, forceNew, asp) {
  if (DT.mu) DT.mu.stop(); DT.leaveStudio('mu'); DT.enterStudio('ed'); ensureUI();
  if (P && !forceNew && (!id || id === P.id)) { renderLib(); renderTimeline(); renderInsp(); fitCanvas(); requestDraw(); return; }
  if (P) await saveProject();
  let p = null;
  if (id) { try { p = await DT.idb.get('projects', id); } catch (e) {} }
  if (!p && !forceNew && !id) { try { const all = await DT.idb.all('projects'); all.sort((a, b) => (b.updated || 0) - (a.updated || 0)); p = all[0] || null; } catch (e) {} }
  if (!p) { p = blankProject(asp); toast('New project. Import a video, song or photo to start.'); }
  await loadProject(p);
}
async function fromTemplate(id) {
  const t = D.TEMPLATES.find(x => x.id === id); if (!t) return;
  if (DT.mu) DT.mu.stop(); DT.leaveStudio('mu'); DT.enterStudio('ed'); ensureUI(); if (P) await saveProject();
  const p = blankProject(t.asp); p.name = t.n; p.auto = t.auto;
  if (t.bpm) for (let x = 0; x < 60; x += 60 / t.bpm) p.markers.push({t:x, k:'beat'});
  await loadProject(p);
  t.texts.forEach(x => { const c = newClip('text', null, x.d); c.text = tmk(D.TEXT_DEFAULT, x.t); c.start = x.at; c.y = x.y || 0; const tt = overTrack(c.start, x.d); tt.clips.push(c); });
  libTab = 'media'; renderLib(); renderTimeline(); requestDraw(); markDirty();
  toast(t.n + ' template ready. Import your clips: each one gets the style automatically.', 5000);
}
async function addAudioBlob(blob, name) {
  if (!P) await open(null); else { DT.leaveStudio('mu'); DT.enterStudio('ed'); ensureUI(); }
  const m = await registerMedia(blob, name, 'audio', null, true);
  addClip(m.id, null, audioClipsExist() ? T : 0);
  libTab = 'media'; renderLib(); toast(name + ' added. Detect beats in Audio to sync your edit.');
}
function tplThumbs(again) {
  $$('#tpls .tpl').forEach(b => {
    const t = D.TEMPLATES.find(x => x.id === b.dataset.tpl), art = b.querySelector('.art'); if (!t || !art) return;
    let cnv = art.querySelector('canvas'); if (cnv && !again) return;
    const base = Object.assign(newClip('image', pl(TPLP[D.TEMPLATES.indexOf(t) % TPLP.length]), 3), {id:'tb'});
    (t.auto.fx || []).forEach(([id, p]) => base.fx.push({id, p:Object.assign(U.fxDefaults(id), p, +p.drive === 1 ? {drive:0} : {}), kf:{}}));
    if (t.auto.look) base.look = t.auto.look;
    let tx = null; if (t.texts[0]) { tx = Object.assign(newClip('text', null, 3), {id:'tt', scale:.3}); tx.text = tmk(D.TEXT_DEFAULT, t.texts[0].t, {anim:'none', animOut:'none'}); }
    TP.tracks[1].clips = [base]; TP.tracks[0].clips = tx ? [tx] : [];
    if (!cnv) { cnv = document.createElement('canvas'); cnv.width = 320; cnv.height = 200; art.prepend(cnv); }
    try { const R2 = getTR(); R2 && R2.render(cnv, cnv.getContext('2d'), 1.37); } catch (e) {}
  });
}
/* ---------- Graph Editor (After Effects style value and speed graphs) ---------- */
let geOn = false, geMode = 'value', geX = 0, geSel = new Set(), geActive = null, geFreeze = null, geDrag = null;
const geVis = {};
const GECOL = {x:'#ff6b6b', y:'#5fe0b2', scale:'#ffd166', rot:'#b18cff', opacity:'#7ac8ff'}, GEFX = ['#ff8fa3','#7ae1ff','#c3f07a','#ffb36b','#e59bff','#6be0d0'];
const GEN = {x:'Position X', y:'Position Y', scale:'Scale', rot:'Rotation', opacity:'Opacity'};
const GE_RH = 22;
function geClip() { const c = sel && find(sel); return c && c.type !== 'audio' ? c : null; }
function geProps(c) {
  if (!c) return []; c.kf = c.kf || {};
  const L = ANIM.map(k => ({id:'c:' + k, n:GEN[k], col:GECOL[k], k, ks:() => c.kf[k] || [], set:a => { c.kf[k] = a; }, base:() => +c[k] || 0, step:k === 'scale' || k === 'opacity' ? .01 : .1}));
  c.fx.forEach((f, i) => { const d = fxDef(f.id); if (!d) return; d.p.forEach(q => { if (q.t || q.k === 'drive' || q.k === 'rate') return; if (f.kf && f.kf[q.k] && f.kf[q.k].length) L.push({id:'f:' + i + ':' + q.k, n:d.n + ': ' + q.n, col:GEFX[(L.length - ANIM.length) % GEFX.length], k:q.k, ks:() => (f.kf && f.kf[q.k]) || [], set:a => { f.kf = f.kf || {}; f.kf[q.k] = a; }, base:() => +f.p[q.k] || 0, step:q.step || .01}); }); });
  return L;
}
const geShown = p => geVis[p.id] ?? (p.ks().length > 1 || (p.id === geActive && p.ks().length > 0));
const geLocal = c => clamp(T - c.start, 0, clen(c));
function renderGE() {
  if (!geOn) return; const c = geClip(), L = geProps(c);
  $('#geClip').textContent = c ? String(clipName(c)).replace(/\n/g, ' ').slice(0, 30) : 'Graph Editor';
  $('#geHint').textContent = c ? (L.some(p => p.ks().length) ? 'Tick a property to see its curve' : 'Click a diamond to add the first keyframe') : 'Select a clip on the timeline';
  const local = c ? geLocal(c) : 0;
  $('#geProps').innerHTML = L.map(p => { const ks = p.ks(), onK = ks.some(q => Math.abs(q.t - local) < .02), v = U.interp(ks, local, p.base());
    return `<div class="gp${geActive === p.id ? ' on' : ''}" data-gp="${p.id}"><input type="checkbox" data-gvis="${p.id}" ${geShown(p) ? 'checked' : ''} aria-label="Show ${esc(p.n)} curve"><i style="background:${p.col}"></i><span class="gn" title="${esc(p.n)}">${esc(p.n)}</span><em>${num(v)}</em><span class="gkn"><button class="ib xs" data-gnav="${p.id}|-1" title="Previous keyframe" aria-label="Previous keyframe"><svg class="i"><use href="#prev"/></svg></button><button class="kfb${onK ? ' on' : ks.length ? ' has' : ''}" data-gkf="${p.id}" title="${onK ? 'Remove keyframe' : 'Add keyframe at the playhead'}" aria-label="Keyframe ${esc(p.n)}"><svg class="i"><use href="#diamond"/></svg></button><button class="ib xs" data-gnav="${p.id}|1" title="Next keyframe" aria-label="Next keyframe"><svg class="i"><use href="#next"/></svg></button></span></div>`; }).join('') || '<p class="k" style="padding:10px">Pick a video, photo, text, shape or effect clip.</p>';
  $$('#geMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.gm === geMode));
  geInfo(); drawGE();
}
function geInfo() {
  const n = geSel.size, el = $('#geInfo'); if (!el) return;
  el.textContent = n ? `${n} keyframe${n > 1 ? 's' : ''} selected. F9 Easy Ease, drag handles to shape the curve.` : geMode === 'speed' ? 'Speed graph: pull a handle sideways for influence, up or down for speed.' : 'Click a keyframe to show its handles. Drag across empty space to select several. Double-click a curve to add a keyframe.';
}
function geRanges(c, L) {
  if (geFreeze) return geFreeze; const R2 = {}, len = clen(c);
  L.forEach(p => { const ks = p.ks(); if (!geShown(p) || !ks.length) return; let mn = Infinity, mx = -Infinity;
    if (geMode === 'value') { const t0 = ks[0].t, t1 = ks[ks.length - 1].t; for (let i = 0; i <= 120; i++) { const v = U.interp(ks, t0 + (t1 - t0) * i / 120, 0); mn = Math.min(mn, v); mx = Math.max(mx, v); } ks.forEach(q => { mn = Math.min(mn, q.v); mx = Math.max(mx, q.v); }); }
    else { mn = 0; for (let i = 0; i < ks.length - 1; i++) { const a = ks[i], b = ks[i + 1], dt = Math.max(1e-4, b.t - a.t); for (let j = 0; j <= 60; j++) { const s = geSpeed(ks, a.t + dt * j / 60, i); mx = Math.max(mx, s); mn = Math.min(mn, s); } } }
    if (!isFinite(mn)) return; if (mx - mn < 1e-6) { const pad = Math.max(Math.abs(mx) * .1, p.step * 10, .5); mn -= pad; mx += pad; } const pad = (mx - mn) * .1; R2[p.id] = {mn:geMode === 'speed' && mn >= 0 ? 0 : mn - pad, mx:mx + pad}; });
  return R2;
}
function geSpeed(ks, t, i) { const a = ks[i], b = ks[i + 1]; if (!b || a.h) return 0; const dt = Math.max(1e-4, b.t - a.t), dv = b.v - a.v, u = clamp((t - a.t) / dt, 0, 1), h = .002; const d = (U.bez(a.e, Math.min(1, u + h)) - U.bez(a.e, Math.max(0, u - h))) / ((Math.min(1, u + h) - Math.max(0, u - h)) || 1); return d * Math.abs(dv) / dt; }
function geGeom() { const cv = $('#gecv'), r = cv.getBoundingClientRect(); return {cv, r, W:r.width, H:r.height, top:GE_RH + 12, bot:r.height - 14}; }
function geHandles(c, p, R2, G) {
  const ks = p.ks(), out = [], rg = R2[p.id]; if (!rg) return out; const X = t => (c.start + t - geX) * pxs, Y = v => G.top + (1 - (v - rg.mn) / (rg.mx - rg.mn)) * (G.bot - G.top);
  for (let i = 0; i < ks.length - 1; i++) { const a = ks[i], b = ks[i + 1]; if (a.h) continue; const e = a.e || [0,0,1,1], dt = b.t - a.t, dv = b.v - a.v;
    if (geSel.has(p.id + '|' + i)) { const ax = X(a.t), ay = geMode === 'value' ? Y(a.v) : Y(geSpeed(ks, a.t, i)); const hx = X(a.t + e[0] * dt), hy = geMode === 'value' ? Y(a.v + e[1] * dv) : Y(e[0] > 1e-3 ? e[1] / e[0] * Math.abs(dv) / dt : 0); out.push({p, i, side:0, ax, ay, hx, hy}); }
    if (geSel.has(p.id + '|' + (i + 1))) { const bx = X(b.t), by = geMode === 'value' ? Y(b.v) : Y(geSpeed(ks, b.t - 1e-4, i)); const hx = X(a.t + e[2] * dt), hy = geMode === 'value' ? Y(a.v + e[3] * dv) : Y(e[2] < .999 ? (1 - e[3]) / (1 - e[2]) * Math.abs(dv) / dt : 0); out.push({p, i, side:1, ax:bx, ay:by, hx, hy}); } }
  return out;
}
function drawGE() {
  if (!geOn) return; const G = geGeom(); if (!G.W) return; const [x, W, H] = prepCanvas(G.cv), c = geClip();
  const ink = css('--ink') || '#fff', mu = css('--mu') || '#888';
  x.fillStyle = css('--ed') || '#111'; x.fillRect(0, 0, W, H);
  const step = [.1, .25, .5, 1, 2, 5, 10, 30, 60].find(s => s * pxs >= 70) || 60, t0 = Math.floor(geX / step) * step;
  x.font = '10px Inter, sans-serif'; x.textBaseline = 'middle';
  for (let t = t0; (t - geX) * pxs < W; t += step) { const px = Math.round((t - geX) * pxs) + .5; if (px < 0) continue; x.fillStyle = 'rgba(128,128,128,.12)'; x.fillRect(px, GE_RH, 1, H); x.fillStyle = mu; x.fillText(fmt(Math.max(0, t)), px + 4, GE_RH / 2); }
  x.fillStyle = 'rgba(128,128,128,.25)'; x.fillRect(0, GE_RH, W, 1);
  for (let k = 1; k < 4; k++) { const y = Math.round(G.top + (G.bot - G.top) * k / 4) + .5; x.fillStyle = 'rgba(128,128,128,.08)'; x.fillRect(0, y, W, 1); }
  if (c) {
    const sx = (c.start - geX) * pxs, ex = (cend(c) - geX) * pxs; x.fillStyle = 'rgba(128,128,128,.07)'; x.fillRect(0, GE_RH + 1, Math.max(0, sx), H); x.fillRect(ex, GE_RH + 1, W, H);
    const L = geProps(c), R2 = geRanges(c, L), X = t => (c.start + t - geX) * pxs;
    L.forEach(p => { const rg = R2[p.id], ks = p.ks(); if (!rg || !geShown(p)) return; const Y = v => G.top + (1 - (v - rg.mn) / (rg.mx - rg.mn)) * (G.bot - G.top);
      const act = p.id === geActive || !geActive; x.globalAlpha = act ? 1 : .55;
      if (p.id === geActive || L.filter(geShown).length === 1) { x.fillStyle = p.col; x.textAlign = 'left'; const lab = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100) + (geMode === 'speed' ? '/s' : ''); [rg.mx, (rg.mn + rg.mx) / 2, rg.mn].forEach((v, j) => x.fillText(lab(v), 4, Y(v) + [8, 0, -8][j])); }
      x.strokeStyle = p.col; x.lineWidth = act ? 2 : 1.5; x.beginPath();
      const ta = ks[0].t, tb = ks[ks.length - 1].t, xa = X(ta), xb = X(tb);
      if (geMode === 'value') {
        x.setLineDash([3, 4]); x.moveTo(Math.min(xa, 0), Y(ks[0].v)); x.lineTo(xa, Y(ks[0].v)); x.moveTo(xb, Y(ks[ks.length - 1].v)); x.lineTo(Math.max(xb, W), Y(ks[ks.length - 1].v)); x.stroke(); x.setLineDash([]); x.beginPath();
        for (let i = 0; i < ks.length - 1; i++) { const a = ks[i], b = ks[i + 1], x0 = X(a.t), x1 = X(b.t); if (x1 < 0 || x0 > W) continue; x.moveTo(x0, Y(a.v)); if (a.h) { x.lineTo(x1, Y(a.v)); x.lineTo(x1, Y(b.v)); continue; } const n = Math.max(8, Math.ceil(x1 - x0)); for (let j = 1; j <= n; j++) { const u = j / n; x.lineTo(x0 + (x1 - x0) * u, Y(a.v + (b.v - a.v) * U.bez(a.e, u))); } }
      } else {
        for (let i = 0; i < ks.length - 1; i++) { const a = ks[i], b = ks[i + 1], x0 = X(a.t), x1 = X(b.t); if (x1 < 0 || x0 > W) continue; const n = Math.max(8, Math.ceil(x1 - x0)); for (let j = 0; j <= n; j++) { const t = a.t + (b.t - a.t) * j / n, s = geSpeed(ks, Math.min(t, b.t - 1e-4), i); j ? x.lineTo(x0 + (x1 - x0) * j / n, Y(s)) : x.moveTo(x0, Y(s)); } }
      }
      x.stroke();
      if (geMode === 'value' && p.id.startsWith('c:') && c.ex && c.ex[p.k] && c.ex[p.k].t !== 'none') { x.setLineDash([2, 3]); x.lineWidth = 1.2; x.beginPath(); const x0 = Math.max(0, X(0)), x1 = Math.min(W, X(clen(c))); for (let px2 = x0; px2 <= x1; px2 += 2) { const lt = geX + px2 / pxs - c.start, yv = Y(U.val(c, p.k, lt)); px2 === x0 ? x.moveTo(px2, yv) : x.lineTo(px2, yv); } x.stroke(); x.setLineDash([]); }
      ks.forEach((q, i) => { const kx = X(q.t), ky = geMode === 'value' ? Y(q.v) : Y(i < ks.length - 1 ? geSpeed(ks, q.t, i) : geSpeed(ks, q.t - 1e-4, i - 1)); const on = geSel.has(p.id + '|' + i);
        x.fillStyle = on ? '#ffd23f' : (css('--ep') || '#222'); x.strokeStyle = on ? '#ffd23f' : p.col; x.lineWidth = 1.5; x.beginPath(); if (q.h) x.rect(kx - 4, ky - 4, 8, 8); else { x.moveTo(kx, ky - 5); x.lineTo(kx + 5, ky); x.lineTo(kx, ky + 5); x.lineTo(kx - 5, ky); x.closePath(); } x.fill(); x.stroke(); });
      geHandles(c, p, R2, G).forEach(h => { x.strokeStyle = '#ffd23f'; x.lineWidth = 1; x.beginPath(); x.moveTo(h.ax, h.ay); x.lineTo(h.hx, h.hy); x.stroke(); x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(h.hx, h.hy, 4, 0, 7); x.fill(); });
      x.globalAlpha = 1; });
    if (!L.some(p => geShown(p) && p.ks().length)) { x.fillStyle = mu; x.textAlign = 'center'; x.font = '12px Inter, sans-serif'; x.fillText(L.some(p => p.ks().length) ? 'Tick a property on the left to see its curve.' : 'No keyframes yet. Click a diamond on the left, move the playhead, then change the value.', W / 2, (G.top + G.bot) / 2); x.textAlign = 'left'; }
  } else { x.fillStyle = mu; x.textAlign = 'center'; x.font = '12px Inter, sans-serif'; x.fillText('Select a clip to edit its animation curves.', W / 2, H / 2); x.textAlign = 'left'; }
  if (geDrag && geDrag.box) { const b = geDrag.box; x.fillStyle = 'rgba(255,210,63,.08)'; x.strokeStyle = 'rgba(255,210,63,.7)'; x.lineWidth = 1; x.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); x.strokeRect(b[0] + .5, b[1] + .5, b[2] - b[0], b[3] - b[1]); }
  const ph = (T - geX) * pxs; if (ph >= 0 && ph <= W) { x.fillStyle = '#ff4f6e'; x.fillRect(Math.round(ph) - .75, 0, 1.5, H); x.beginPath(); x.moveTo(ph - 6, 0); x.lineTo(ph + 6, 0); x.lineTo(ph, 8); x.fill(); }
}
function geHit(ev) {
  const c = geClip(), G = geGeom(), mx = ev.clientX - G.r.left, my = ev.clientY - G.r.top; if (!c) return {mx, my, G};
  const L = geProps(c), R2 = geRanges(c, L), X = t => (c.start + t - geX) * pxs;
  for (const p of L) { if (!geShown(p) || !R2[p.id]) continue; for (const h of geHandles(c, p, R2, G)) if (Math.hypot(mx - h.hx, my - h.hy) < 8) return {mx, my, G, c, L, R2, handle:h}; }
  for (const p of L) { const rg = R2[p.id]; if (!geShown(p) || !rg) continue; const ks = p.ks(), Y = v => G.top + (1 - (v - rg.mn) / (rg.mx - rg.mn)) * (G.bot - G.top);
    for (let i = 0; i < ks.length; i++) { const q = ks[i], ky = geMode === 'value' ? Y(q.v) : Y(i < ks.length - 1 ? geSpeed(ks, q.t, i) : geSpeed(ks, q.t - 1e-4, i - 1)); if (Math.abs(mx - X(q.t)) < 7 && Math.abs(my - ky) < 7) return {mx, my, G, c, L, R2, key:{p, i}}; } }
  return {mx, my, G, c, L, R2};
}
function geDown(ev) {
  if (ev.button !== 0) return; const h = geHit(ev), cv = $('#gecv'); cv.focus();
  if (h.my < GE_RH) { const sc = m => seek(geX + (m.clientX - h.G.r.left) / pxs); sc(ev); cv.setPointerCapture(ev.pointerId); const mv = m => sc(m), up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); }; cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); return; }
  if (!h.c) return; const c = h.c;
  if (h.handle) { const hd = h.handle, p = hd.p, ks = p.ks(), a = ks[hd.i], b = ks[hd.i + 1], rg = h.R2[p.id]; pushHist(); geFreeze = h.R2; a.e = (a.e || [0,0,1,1]).slice(); delete a.h;
    const dt = Math.max(1e-4, b.t - a.t), dv = b.v - a.v, G = h.G, toT = mx => geX + mx / pxs - c.start, toV = my => rg.mn + (1 - (my - G.top) / (G.bot - G.top)) * (rg.mx - rg.mn);
    geDrag = {}; cv.setPointerCapture(ev.pointerId);
    const mv = m => { const mx = m.clientX - G.r.left, my = m.clientY - G.r.top, t = toT(mx), v = toV(my);
      if (geMode === 'value') { if (hd.side === 0) { a.e[0] = num(clamp((t - a.t) / dt, 0, 1)); if (Math.abs(dv) > 1e-9) a.e[1] = num(clamp((v - a.v) / dv, -3, 4)); } else { a.e[2] = num(clamp((t - a.t) / dt, 0, 1)); if (Math.abs(dv) > 1e-9) a.e[3] = num(clamp((v - a.v) / dv, -3, 4)); } }
      else { const s = Math.max(0, v); if (hd.side === 0) { a.e[0] = num(clamp((t - a.t) / dt, .01, 1)); if (Math.abs(dv) > 1e-9) a.e[1] = num(clamp(s * a.e[0] * dt / Math.abs(dv), -3, 4)); } else { a.e[2] = num(clamp(1 - (b.t - t) / dt, 0, .99)); if (Math.abs(dv) > 1e-9) a.e[3] = num(clamp(1 - s * (1 - a.e[2]) * dt / Math.abs(dv), -3, 4)); } }
      drawGE(); requestDraw(); };
    const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); geFreeze = null; geDrag = null; commit(); };
    cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); return; }
  if (h.key) { const id = h.key.p.id + '|' + h.key.i; geActive = h.key.p.id;
    if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { geSel.has(id) ? geSel.delete(id) : geSel.add(id); renderGE(); return; }
    if (!geSel.has(id)) { geSel.clear(); geSel.add(id); }
    const items = [...geSel].map(s => { const [pid, i] = s.split('|'), p = h.L.find(q => q.id === pid); const k = p && p.ks()[+i]; return k ? {p, i:+i, k, t0:k.t, v0:k.v} : null; }).filter(Boolean);
    const G = h.G, x0 = ev.clientX, y0 = ev.clientY, fps = P.fps || 30; let moved = false; geFreeze = h.R2; geDrag = {}; cv.setPointerCapture(ev.pointerId);
    const mv = m => { const dx = m.clientX - x0, dy = m.clientY - y0; if (!moved && Math.hypot(dx, dy) < 3) return; if (!moved) { moved = true; pushHist(); }
      let dtt = Math.round(dx / pxs * fps) / fps; const lock = m.shiftKey;
      items.forEach(it => { const ks = it.p.ks(), prev = ks[it.i - 1], next = ks[it.i + 1]; const lo = prev ? (geSel.has(it.p.id + '|' + (it.i - 1)) ? -Infinity : prev.t + 1 / fps) : 0, hi = next ? (geSel.has(it.p.id + '|' + (it.i + 1)) ? Infinity : next.t - 1 / fps) : clen(c);
        if (!lock || Math.abs(dx) > Math.abs(dy)) it.k.t = num(clamp(it.t0 + dtt, Math.max(0, lo), Math.min(clen(c), hi)));
        if (geMode === 'value' && (!lock || Math.abs(dy) >= Math.abs(dx))) { const rg = h.R2[it.p.id]; if (rg) it.k.v = Math.round((it.v0 - dy / (G.bot - G.top) * (rg.mx - rg.mn)) / it.p.step) * it.p.step; it.k.v = num(it.k.v); } });
      drawGE(); requestDraw(); };
    const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); geFreeze = null; geDrag = null; if (moved) commit(); else renderGE(); };
    cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); renderGE(); return; }
  const G = h.G, x0 = h.mx, y0 = h.my, add = ev.shiftKey || ev.ctrlKey || ev.metaKey; if (!add) geSel.clear(); geDrag = {box:[x0, y0, x0, y0]}; cv.setPointerCapture(ev.pointerId);
  const mv = m => { const mx = m.clientX - G.r.left, my = m.clientY - G.r.top; geDrag.box = [Math.min(x0, mx), Math.min(y0, my), Math.max(x0, mx), Math.max(y0, my)]; drawGE(); };
  const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); const b = geDrag.box; geDrag = null;
    if (b[2] - b[0] > 3 || b[3] - b[1] > 3) { const X = t => (c.start + t - geX) * pxs; h.L.forEach(p => { const rg = h.R2[p.id]; if (!rg || !geShown(p)) return; const ks = p.ks(), Y = v => G.top + (1 - (v - rg.mn) / (rg.mx - rg.mn)) * (G.bot - G.top); ks.forEach((q, i) => { const kx = X(q.t), ky = geMode === 'value' ? Y(q.v) : Y(i < ks.length - 1 ? geSpeed(ks, q.t, i) : 0); if (kx >= b[0] && kx <= b[2] && ky >= b[1] && ky <= b[3]) geSel.add(p.id + '|' + i); }); }); }
    renderGE(); };
  cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up);
}
function geDbl(ev) {
  const h = geHit(ev), c = h.c; if (!c || h.key || h.handle || h.my < GE_RH) return; const p = h.L.find(q => q.id === geActive && geShown(q)) || h.L.find(q => geShown(q) && q.ks().length); if (!p) return;
  const local = clamp(Math.round((geX + h.mx / pxs - c.start) * (P.fps || 30)) / (P.fps || 30), 0, clen(c)); const ks = p.ks().slice();
  pushHist(); const v = U.interp(ks, local, p.base()); const k = {t:num(local), v:num(v), e:[.25,.1,.25,1]}; ks.push(k); ks.sort((a, b) => a.t - b.t); p.set(ks); geSel.clear(); geSel.add(p.id + '|' + ks.indexOf(k)); commit(); toast('Keyframe added.');
}
function geSelected() {
  const c = geClip(); if (!c) return []; const L = geProps(c); let items = [...geSel].map(s => { const [pid, i] = s.split('|'); const p = L.find(q => q.id === pid); return p && p.ks()[+i] ? {p, i:+i} : null; }).filter(Boolean);
  if (!items.length) { items = []; L.forEach(p => { if (geShown(p)) p.ks().forEach((q, i) => items.push({p, i})); }); }
  return items;
}
function geEase(kind) {
  const items = geSelected(); if (!items.length) { toast('Select keyframes in the Graph Editor first.'); return; } pushHist();
  items.forEach(({p, i}) => { const ks = p.ks(), k = ks[i], pr = ks[i - 1]; const E = q => { q.e = (q.e || [0,0,1,1]).slice(); return q.e; };
    if (kind === 'hold') { k.h = 1; return; }
    if (kind === 'easy' || kind === 'in') { if (pr) { const e = E(pr); e[2] = .667; e[3] = 1; delete pr.h; } }
    if (kind === 'easy' || kind === 'out') { if (i < ks.length - 1) { const e = E(k); e[0] = .333; e[1] = 0; delete k.h; } }
    if (kind === 'linear') { if (pr) { const e = E(pr); e[2] = 1; e[3] = 1; delete pr.h; } if (i < ks.length - 1) { const e = E(k); e[0] = 0; e[1] = 0; } delete k.h; }
    if (kind.startsWith('preset:')) { const pe = D.EASES.find(x => x.id === kind.slice(7)); if (pe && i < ks.length - 1) { k.e = pe.e.slice(); delete k.h; } } });
  commit(); toast({easy:'Easy Ease applied.', in:'Ease in applied.', out:'Ease out applied.', linear:'Linear applied.', hold:'Hold applied: values jump at the next keyframe.'}[kind] || 'Curve applied.');
}
function geDelete() { const items = geSelected().filter(it => geSel.has(it.p.id + '|' + it.i)); if (!items.length) return false; pushHist(); const by = {}; items.forEach(it => (by[it.p.id] = by[it.p.id] || {p:it.p, idx:[]}).idx.push(it.i)); Object.values(by).forEach(({p, idx}) => p.set(p.ks().filter((q, i) => !idx.includes(i)))); geSel.clear(); commit(); toast(items.length + ' keyframe' + (items.length > 1 ? 's' : '') + ' deleted.'); return true; }
function geFit() { const c = geClip(), G = geGeom(); if (!G.W) return; let t0 = c ? c.start : 0, len = c ? clen(c) : Math.max(dur(), 5);
  if (c) { let a = Infinity, b = -Infinity; geProps(c).forEach(p => { if (!geShown(p)) return; p.ks().forEach(q => { a = Math.min(a, q.t); b = Math.max(b, q.t); }); }); if (b > a) { const pad = (b - a) * .08; t0 = c.start + a - pad; len = b - a + pad * 2; } } pxs = clamp((G.W - 70) / Math.max(.2, len), 10, 2000); $('#tlZoom').value = Math.min(400, pxs); geX = t0 - 40 / pxs; drawGE(); }
function setGraph(on) {
  if (on === geOn) return; geOn = on; $('#ge').hidden = !on; $('#tl').hidden = on; $('#bGraph').setAttribute('aria-pressed', on);
  if (on) { geSel.clear(); const c = geClip(); if (c) { const L = geProps(c); const f = L.find(p => p.ks().length); geActive = f ? f.id : null; } requestAnimationFrame(() => { geFit(); renderGE(); }); if (!c) toast('Select a clip to edit its keyframes as curves.'); }
  else { renderTimeline(); $('#tlscroll').scrollLeft = Math.max(0, geX * pxs); }
}
function geUI() {
  $('#bGraph').onclick = () => setGraph(!geOn);
  const cv = $('#gecv'); cv.addEventListener('pointerdown', geDown); cv.addEventListener('dblclick', geDbl);
  cv.addEventListener('wheel', e => { e.preventDefault(); const G = geGeom(), mx = e.clientX - G.r.left; if (e.ctrlKey || e.metaKey) { const tm = geX + mx / pxs; pxs = clamp(pxs * (e.deltaY < 0 ? 1.15 : .87), 10, 2000); $('#tlZoom').value = Math.min(400, pxs); geX = tm - mx / pxs; } else geX = Math.max(-2, geX + (e.deltaX || e.deltaY) / pxs); drawGE(); }, {passive:false});
  $('#ge').addEventListener('click', e => { const t = e.target; let b;
    if (b = t.closest('[data-gm]')) { geMode = b.dataset.gm; renderGE(); return; }
    if (b = t.closest('[data-ge]')) { const a = b.dataset.ge; if (a === 'fit') geFit(); else geEase(a); return; }
    if (b = t.closest('[data-gkf]')) { const c = geClip(), p = geProps(c).find(q => q.id === b.dataset.gkf); if (!p) return; pushHist(); const local = geLocal(c), ks = p.ks().slice(), j = ks.findIndex(q => Math.abs(q.t - local) < .02); if (j >= 0) ks.splice(j, 1); else { ks.push({t:num(local), v:num(U.interp(ks, local, p.base())), e:[.25,.1,.25,1]}); ks.sort((a, b2) => a.t - b2.t); geVis[p.id] = true; } p.set(ks); geActive = p.id; commit(); return; }
    if (b = t.closest('[data-gnav]')) { const [pid, d] = b.dataset.gnav.split('|'), c = geClip(), p = geProps(c).find(q => q.id === pid); if (!p) return; const local = geLocal(c), ks = p.ks(); const k = +d > 0 ? ks.find(q => q.t > local + .01) : [...ks].reverse().find(q => q.t < local - .01); if (k) seek(c.start + k.t); return; }
    if (t.closest('[data-gvis]')) { const id = t.closest('[data-gvis]').dataset.gvis; geVis[id] = t.checked; drawGE(); return; }
    if (b = t.closest('[data-gp]')) { geActive = b.dataset.gp; const c = geClip(), p = geProps(c).find(q => q.id === geActive); if (p && p.ks().length) geVis[p.id] = true; renderGE(); }
  });
  $('#gePreset').innerHTML = '<option value="">Ease presets</option>' + D.EASES.map(x => `<option value="${x.id}">${x.n}</option>`).join('');
  $('#gePreset').onchange = e => { if (e.target.value) geEase('preset:' + e.target.value); e.target.value = ''; };
  addEventListener('resize', () => { if (geOn) drawGE(); });
}

/* ---------- footage analysis 2: real shots, motion, light, subject focus ---------- */
const anaQ = []; let anaBusy = false;
const ASTEP = .25, AW = 64, AH = 36;
function queueAnalysis(m) { if (!m || m.kind !== 'video' || (m.ana && m.ana.v === 2) || m.anaQ) return; m.anaQ = true; anaQ.push(m); runAna(); }
async function runAna() {
  if (anaBusy) return; anaBusy = true;
  while (anaQ.length) { const m = anaQ.shift(); try { m.ana = await analyseVideo(m); } catch (e) { m.ana = emptyAna(m); } m.anaQ = false; if (libTab === 'media' && P) { const el = $(`.mcard[data-dragm="${m.id}"]`); if (el) el.classList.add('ready'); } }
  anaBusy = false;
}
const shot0 = (t0, t1) => ({t0, t1, len:t1 - t0, motion:.4, peak:.5, peakT:(t0 + t1) / 2, sharp:.5, bright:.5, sat:.4, card:0, flat:0, skin:0, fx:.5, fy:.45, fsd:0});
const emptyAna = m => ({v:2, step:ASTEP, motion:[], sharp:[], bright:[], sat:[], fx:[], fy:[], card:[], skin:[], scenes:[], shots:[shot0(0, m.dur || 1)], frames:[]});
const seekV = (v, t) => new Promise(res => { let done = false; const fin = () => { if (!done) { done = true; res(); } }; v.addEventListener('seeked', fin, {once:true}); setTimeout(fin, 1500); try { v.currentTime = t; } catch (e) { fin(); } });
// one small frame: light, color, sharpness, motion against the last frame, and where the subject is
function frameStats(d, prevL, prevH) {
  const n = AW * AH, L = new Float32Array(n), S = new Float32Array(n), K = new Uint8Array(n), hist = new Float32Array(16); let sb = 0, ss = 0, hi = 0, lo = 0, sk = 0;
  for (let p = 0, q = 0; q < n; p += 4, q++) {
    const r = d[p] / 255, g = d[p + 1] / 255, b = d[p + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = r * .299 + g * .587 + b * .114, sv = mx ? (mx - mn) / mx : 0;
    L[q] = l; S[q] = sv; sb += l; ss += sv; hist[Math.min(15, (l * 16) | 0)]++; if (l > .88) hi++; if (l < .07) lo++;
    if (r > .28 && r >= g && g >= b * .8 && sv > .1 && sv < .65 && r - b > .06) { K[q] = 1; sk++; }
  }
  let lap = 0; const W = new Float32Array(n);
  for (let y = 1; y < AH - 1; y++) for (let x = 1; x < AW - 1; x++) {
    const q = y * AW + x, e2 = 4 * L[q] - L[q - 1] - L[q + 1] - L[q - AW] - L[q + AW]; lap += e2 * e2;
    const gr = Math.abs(L[q + 1] - L[q - 1]) + Math.abs(L[q + AW] - L[q - AW]), dx = x / AW - .5, dy = y / AH - .42, cb = 1 - .55 * Math.min(1, Math.hypot(dx, dy) * 1.7);
    W[q] = (gr * 2.2 + K[q] * .5 + S[q] * .18) * cb;
  }
  const srt = Float32Array.from(W).sort(), th = srt[Math.floor(n * .82)]; let cx = 0, cy = 0, ws = 0;
  for (let q = 0; q < n; q++) { const w = W[q] - th; if (w > 0) { cx += (q % AW + .5) / AW * w; cy += (Math.floor(q / AW) + .5) / AH * w; ws += w; } }
  let mo = -1; if (prevL) { mo = 0; for (let q = 0; q < n; q++) mo += Math.abs(L[q] - prevL[q]); mo /= n; }
  let hd = -1; if (prevH) { hd = 0; for (let k = 0; k < 16; k++) hd += Math.abs(hist[k] - prevH[k]); hd /= n * 2; }
  const br = sb / n;
  return {L, hist, mo, hd, sharp:lap / n, bright:br, sat:ss / n, fx:ws ? cx / ws : .5, fy:ws ? cy / ws : .45, skin:sk / n,
    card:br < .2 && ss / n < .16 && hi / n > .004 && hi / n < .2 && lo / n > .5 ? 1 : 0, flat:br < .035 || br > .965 ? 1 : 0};
}
async function analyseVideo(m) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = m.url;
  await new Promise(res => { v.onloadeddata = res; v.onerror = res; setTimeout(res, 8000); });
  const D2 = m.dur || v.duration || 1, c1 = document.createElement('canvas'); c1.width = AW; c1.height = AH; const g = c1.getContext('2d', {willReadFrequently:true});
  const raw = []; let pL = null, pH = null, pT = -9;
  const grab = t => { try { g.drawImage(v, 0, 0, AW, AH); const s = frameStats(g.getImageData(0, 0, AW, AH).data, t - pT < .7 ? pL : null, t - pT < .7 ? pH : null); pL = s.L; pH = s.hist; pT = t; s.t = t; s.L = null; s.hist = null; raw.push(s); } catch (e) {} };
  const seekRun = async (a, b, step) => { pL = null; pH = null; for (let t = a; t < b - .02; t += step) { await seekV(v, Math.min(D2 - .04, t)); grab(t); } };
  if (D2 > 70 && v.requestVideoFrameCallback) {
    const rate = clamp(D2 / 40, 2, 16);
    await new Promise(res => { let last = -1, done = false; const fin = () => { if (!done) { done = true; try { v.pause(); } catch (e) {} res(); } };
      const cb = (now, md) => { if (done) return; const t = md.mediaTime; if (t - last >= .2) { grab(t); last = t; } if (t >= D2 - .15) fin(); else v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb); v.onended = fin; try { v.playbackRate = rate; } catch (e) {} v.play().catch(fin); setTimeout(fin, D2 / rate * 1000 + 20000); });
    raw.sort((a, b) => a.t - b.t); const holes = []; let pt = 0; for (const r of raw) { if (r.t - pt > 1.2) holes.push([pt, r.t]); pt = r.t; } if (D2 - pt > 1.2) holes.push([pt, D2]);
    for (const [a, b] of holes.slice(0, 120)) await seekRun(a + .25, b, .5);
    raw.sort((a, b) => a.t - b.t);
  } else await seekRun(ASTEP / 2, D2, D2 <= 75 ? ASTEP : Math.max(ASTEP, D2 / 320));
  if (!raw.length) { v.removeAttribute('src'); v.load(); return emptyAna(m); }
  // even grid every ASTEP seconds
  const N = Math.max(1, Math.ceil(D2 / ASTEP)), A = {motion:[], sharp:[], bright:[], sat:[], fx:[], fy:[], card:[], skin:[], flat:[]}; let j = 0;
  for (let i = 0; i < N; i++) { const t = (i + .5) * ASTEP; while (j + 1 < raw.length && Math.abs(raw[j + 1].t - t) <= Math.abs(raw[j].t - t)) j++; const r = raw[j];
    A.motion.push(r.mo); A.sharp.push(r.sharp); A.bright.push(r.bright); A.sat.push(r.sat); A.fx.push(r.fx); A.fy.push(r.fy); A.card.push(r.card); A.skin.push(r.skin); A.flat.push(r.flat); }
  for (let i = 0; i < N; i++) if (A.motion[i] < 0) A.motion[i] = i ? A.motion[i - 1] : (A.motion.find(x => x >= 0) || 0);
  const nrm = a => { const s = [...a].sort((x, y) => x - y), hi = s[Math.floor(s.length * .95)] || 1; return a.map(x => Math.min(1, x / (hi || 1))); };
  A.motion = nrm(A.motion); A.sharp = nrm(A.sharp);
  // camera cuts: a jump in the light histogram, or a big change between two close frames
  const cuts = [];
  for (let k = 1; k < raw.length; k++) { const r = raw[k]; if (r.hd < 0 || r.mo < 0) continue; if ((r.hd > .3 && r.mo > .05) || r.hd > .45 || (r.mo > .2 && r.hd > .14)) { const ct = (raw[k - 1].t + r.t) / 2; if (!cuts.length || ct - cuts[cuts.length - 1] > .35) cuts.push(num(ct)); } }
  // shots between cuts, trimmed a little so no frame of the next shot leaks in
  const B = [0, ...cuts, D2], shots = [], at = t => clamp(Math.floor(t / ASTEP), 0, N - 1);
  for (let k = 0; k + 1 < B.length; k++) {
    const t0 = B[k] + (k ? .12 : 0), t1 = B[k + 1] - (k + 2 < B.length ? .12 : 0); if (t1 - t0 < .4) continue;
    const i0 = at(t0), i1 = Math.max(i0 + 1, at(t1)), avg = a => { let s = 0; for (let i = i0; i < i1; i++) s += a[i]; return s / (i1 - i0); };
    let pk = 0, pkT = (t0 + t1) / 2; for (let i = i0; i < i1; i++) if (A.motion[i] > pk) { pk = A.motion[i]; pkT = (i + .5) * ASTEP; }
    const fxm = avg(A.fx); let sd = 0; for (let i = i0; i < i1; i++) sd += (A.fx[i] - fxm) ** 2;
    shots.push({t0:num(t0), t1:num(t1), len:num(t1 - t0), motion:avg(A.motion), peak:pk, peakT:num(pkT), sharp:avg(A.sharp), bright:avg(A.bright), sat:avg(A.sat), card:avg(A.card), flat:avg(A.flat), skin:avg(A.skin), fx:fxm, fy:avg(A.fy), fsd:Math.sqrt(sd / (i1 - i0))});
  }
  if (!shots.length) shots.push(shot0(0, D2));
  // a frame from each shot for the AI and the contact sheet
  const th = document.createElement('canvas'); th.width = 192; th.height = Math.round(192 * (m.h || 9) / (m.w || 16)) || 108; const tg = th.getContext('2d'), frames = [];
  const pickS = shots.length > 24 ? Array.from({length:24}, (_, k) => Math.floor(k * shots.length / 24)) : shots.map((_, k) => k);
  for (const k of pickS) { const s = shots[k], t = clamp(s.peakT, s.t0 + .1, s.t1 - .1); await seekV(v, t); try { tg.drawImage(v, 0, 0, th.width, th.height); frames.push({t:num(t), shot:k, url:th.toDataURL('image/jpeg', .72)}); } catch (e) {} }
  v.removeAttribute('src'); v.load();
  return Object.assign({v:2, step:ASTEP, scenes:cuts, shots, frames}, A);
}
const anaReady = m => !m || m.kind !== 'video' || !!(m.ana && m.ana.v === 2);
async function waitAna(list, ms, onP) { const t0 = performance.now(); list.forEach(queueAnalysis); while (list.some(m => !anaReady(m)) && performance.now() - t0 < ms) { onP && onP(list.filter(anaReady).length / list.length); await new Promise(r => setTimeout(r, 250)); } }
function focusImg(m) {
  if (m.focus) return m.focus; const r = {fx:.5, fy:.45, sharp:.5, bright:.5, sat:.4, skin:0};
  try { const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(m.img, 0, 0, AW, AH); const s = frameStats(g.getImageData(0, 0, AW, AH).data, null, null); Object.assign(r, {fx:s.fx, fy:s.fy, sharp:Math.min(1, s.sharp * 40), bright:s.bright, sat:s.sat, skin:s.skin}); } catch (e) {}
  return (m.focus = r);
}
// subject position in a source at time t (0..1), smoothed over half a second
function focusAt(m, t) {
  if (m.kind === 'image') { const f = focusImg(m); return {fx:f.fx, fy:f.fy}; }
  const a = m.ana; if (!a || !a.fx || !a.fx.length) return {fx:.5, fy:.45};
  const i = clamp(Math.floor(t / a.step), 0, a.fx.length - 1), r = 2; let sx = 0, sy = 0, n = 0;
  for (let k = Math.max(0, i - r); k <= Math.min(a.fx.length - 1, i + r); k++) { sx += a.fx[k]; sy += a.fy[k]; n++; }
  return {fx:sx / n, fy:sy / n};
}
// interest of a source moment (used by the AI's analyze tool)
function interest(m, t0, t1, S) {
  if (m.kind === 'image') return .55; const a = m.ana; if (!a || !a.motion.length) return .5;
  const i0 = clamp(Math.floor(t0 / a.step), 0, a.motion.length - 1), i1 = clamp(Math.ceil(t1 / a.step), i0 + 1, a.motion.length); let s = 0, n = 0;
  for (let i = i0; i < i1; i++) { const br = a.bright[i], dark = br < .1 ? .6 : br > .92 ? .3 : 0; s += S.wm * a.motion[i] + S.ws * a.sharp[i] + S.wc * a.sat[i] - dark - (a.card ? a.card[i] * 2 : 0); n++; }
  let v = n ? s / n : .4; if (a.scenes.some(x => x > t0 + .08 && x < t1 - .08)) v -= .35; return v;
}

// regular beat grid locked to the song's onsets
function songGrid(m) {
  const env = m.env; if (!env) return null; const n = env.length, on = new Float32Array(n);
  for (let i = 1; i < n; i++) on[i] = Math.max(0, env[i] - env[i - 1]);
  let best = 0, lag = 50; for (let L2 = 33; L2 <= 86; L2++) { let s = 0; for (let i = 0; i + L2 < n; i += 1) s += on[i] * on[i + L2]; if (s > best) { best = s; lag = L2; } }
  let bpm = 6000 / lag; while (bpm < 75) bpm *= 2; while (bpm > 175) bpm /= 2; const per = 60 / bpm, pi = per * 100;
  let ph = 0, bs = -1; for (let k = 0; k < pi; k += 1) { let s = 0; for (let x = k; x < n; x += pi) s += on[Math.round(x)] || 0; if (s > bs) { bs = s; ph = k / 100; } }
  return {bpm:Math.round(bpm), per, phase:ph};
}
// the song's structure: beats with strength, downbeats, bars with energy, drops and hits
function songMap(m) {
  const grid = songGrid(m); if (!grid) return null;
  const env = m.env, n = env.length, on = new Float32Array(n); for (let i = 1; i < n; i++) on[i] = Math.max(0, env[i] - env[i - 1]);
  const V = m.bands ? m.bands[0] : env, Bs = m.bands ? m.bands[1] : env, H = m.bands ? m.bands[3] : env, beats = [];
  for (let t = grid.phase; t < m.dur - .05; t += grid.per) { const i = Math.round(t * 100); let s = 0, lw = 0; for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k++) s = Math.max(s, on[k]); for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 6); k++) lw = Math.max(lw, Bs[k] || 0); beats.push({t:num(t), s, low:lw}); }
  if (beats.length < 4) return {bpm:grid.bpm, per:grid.per, beats, bars:[], hits:[], db:0};
  const acc = [0, 0, 0, 0]; beats.forEach((b, i) => { acc[i % 4] += b.low + b.s * 2; }); const db = acc.indexOf(Math.max(...acc));
  beats.forEach((b, i) => { b.down = ((i - db) % 4 + 4) % 4 === 0; });
  const bars = [];
  for (let i = db - 4; i < beats.length; i += 4) { const t0 = i < 0 ? Math.max(0, beats[0].t - (0 - i) * grid.per) : beats[i].t, t1 = i + 4 < beats.length ? beats[i + 4].t : Math.min(m.dur, t0 + grid.per * 4); if (t1 - t0 < .2) continue;
    let e = 0, c = 0; for (let k = Math.floor(t0 * 100); k < Math.floor(t1 * 100) && k < n; k++) { e += V[k] * .5 + (Bs[k] || 0) * .3 + (H[k] || 0) * .2; c++; } bars.push({t:num(t0), t1:num(t1), e:c ? e / c : 0}); }
  const es = bars.map(b => b.e).sort((a, b) => a - b), lo = es[Math.floor(es.length * .1)] || 0, hi = es[Math.floor(es.length * .9)] || 1;
  bars.forEach(b => { b.n = clamp((b.e - lo) / Math.max(1e-3, hi - lo), 0, 1); b.lvl = b.n > .64 ? 2 : b.n > .3 ? 1 : 0; });
  bars.forEach((b, i) => { const pv = i ? (bars[i - 1].n + (bars[i - 2] || bars[i - 1]).n) / 2 : b.n; b.rise = b.n - pv; b.drop = i > 0 && b.rise > .22 && b.n > .55; });
  const ss = beats.map(b => b.s).sort((a, b) => a - b), hc = ss[Math.floor(ss.length * .8)] || 0;
  return {bpm:grid.bpm, per:grid.per, beats, bars, hits:beats.filter(b => b.s >= hc && b.s > 0).map(b => b.t), db};
}
// where to start the song: on a bar, with the drop landing early in the edit
function bestStart(m, total, map) {
  if (!map || !map.bars.length || m.dur <= total + .5) return 0; let best = 0, bs = -1e9;
  for (const b of map.bars) { const t0 = b.t; if (t0 + total > m.dur + .05) break; const W = map.bars.filter(x => x.t >= t0 - .01 && x.t < t0 + total); if (!W.length) continue;
    const mean = W.reduce((a, x) => a + x.n, 0) / W.length, drop = W.find(x => x.drop && x.t - t0 >= total * .1 && x.t - t0 <= total * .5), sc = mean + (drop ? .5 : 0) - (W[0].n > .8 && !drop ? .05 : 0);
    if (sc > bs) { bs = sc; best = t0; } }
  return best;
}
/* Edit styles. pace: beats per shot in calm, mid and loud parts. w: what makes a good shot (motion, sharpness, color, faces).
   move: punch (zoom kick on the cut) or push (slow zoom). The rest are accents that hit on the music. */
const STYLES = {
  casual:{n:'Casual', sfx:'soft',  sec:[1.5, 3.5],  about:'Clean and easy: cuts on the bar, gentle push-ins, soft natural grade.', pace:[4, 2, 2], len:15, w:{m:.5, s:.9, c:.5, f:.7}, move:'push', punch:.05, shake:0, flash:.3, chroma:0, zblur:0, twitch:0, ramp:0, slow:.9, trans:'soft', look:['kodak', .28], cc:[104, 108], glow:['promist', .1], sharpen:.35, vignette:.12, grain:.03, text:['Clean title', 'rise', 84], keep:0},
  velocity:{n:'Velocity', sfx:'full', words:1,  sec:[.3, 2.5],  about:'Speed ramps into every beat, zoom kicks, shakes and flashes on the hits.', pace:[2, 1, 1], len:15, w:{m:1, s:.5, c:.3, f:.4}, move:'punch', punch:.14, shake:.6, flash:.75, chroma:7, zblur:.2, twitch:0, ramp:1, slow:1, trans:'hard', fill:'zoomblur', look:['kodak', .38], cc:[110, 112], glow:['deepglow', .12], sharpen:.5, vignette:.14, grain:.03, text:['Impact', 'bounce', 120]},
  hype:{n:'Hype', sfx:'full', words:1,  sec:[.25, 2],  about:'Fast cuts down to half beats, heavy shakes, flashes and whips.', pace:[2, 1, .5], len:15, w:{m:1.2, s:.3, c:.4, f:.3}, move:'punch', punch:.12, shake:.85, flash:.8, chroma:9, zblur:.16, twitch:0, ramp:0, slow:1, trans:'hard', fill:'whip', look:['vivid', .4], cc:[112, 116], glow:null, sharpen:.5, vignette:.12, grain:0, text:['Impact', 'pop', 128]},
  amv:{n:'Anime AMV', sfx:'full', words:1,  sec:[.35, 3],  about:'Anime edit: punchy cuts on the drop, twitch and RGB hits, crisp anime grade.', pace:[4, 2, 1], len:20, w:{m:.9, s:.6, c:.6, f:.7}, move:'punch', punch:.1, shake:.4, flash:.7, chroma:8, zblur:.12, twitch:.7, ramp:0, slow:1, trans:'hard', fill:'glitch', look:['anime', .35], cc:[108, 114], glow:['deepglow', .1], sharpen:.6, vignette:.1, grain:0, text:['Impact', 'bounce', 116]},
  phonk:{n:'Phonk', sfx:'full', words:1,  sec:[.25, 2],  about:'Dark and aggressive: cold contrast, brutal shakes and flashes on every hit.', pace:[2, 1, .5], len:15, w:{m:1.1, s:.5, c:.1, f:.4}, move:'punch', punch:.16, shake:1, flash:.85, chroma:10, zblur:.2, twitch:.3, ramp:0, slow:1, trans:'hard', fill:'shake', look:['phonk', .45], cc:[118, 90], glow:null, sharpen:.6, vignette:.3, grain:.06, text:['Impact', 'pop', 124]},
  sad:{n:'Sad', sec:[2.5, 6],  about:'Slow and emotional: long shots, slow motion, dips to black, faded cold grade.', pace:[8, 4, 4], len:20, w:{m:.2, s:.9, c:.2, f:.9}, move:'push', punch:0, shake:0, flash:0, chroma:0, zblur:0, twitch:0, ramp:0, slow:.7, trans:'dark', look:['faded', .4], cc:[96, 88], glow:['promist', .12], sharpen:.25, vignette:.25, grain:.08, text:['Typewriter', 'type', 60]},
  luxury:{n:'Luxury', sfx:'soft',  sec:[1.8, 4.5],  about:'Rich and slow: push-ins, slow motion, golden grade, mist, cinema bars, serif titles.', pace:[4, 4, 2], len:20, w:{m:.25, s:1, c:.5, f:.6}, move:'push', punch:.04, shake:0, flash:.2, chroma:0, zblur:0, twitch:0, ramp:0, slow:.8, trans:'soft', look:['golden', .35], cc:[104, 106], glow:['promist', .14], sharpen:.35, vignette:.2, grain:.05, bars:.08, dust:.18, text:['Luxe serif', 'blurin', 92]},
  cinematic:{n:'Cinematic', sfx:'trailer',  sec:[2, 6],  about:'Trailer feel: long shots, dips to black between parts, film look and bars.', pace:[8, 4, 2], len:30, w:{m:.4, s:1, c:.25, f:.6}, move:'push', punch:.05, shake:.25, flash:.35, chroma:0, zblur:0, twitch:0, ramp:0, slow:.9, trans:'dark', look:['tealorange', .35], cc:[106, 100], film:.45, sharpen:.3, bars:.12, text:['Cinema', 'fade', 80]},
  chill:{n:'Chill', sfx:'soft',  sec:[2, 5],  about:'Laid back: soft cuts, slow push-ins, dreamy colors.', pace:[4, 4, 2], len:20, w:{m:.4, s:.8, c:.6, f:.6}, move:'push', punch:0, shake:0, flash:.15, chroma:0, zblur:0, twitch:0, ramp:0, slow:.85, trans:'soft', look:['dreamy', .3], cc:[100, 106], glow:['promist', .12], sharpen:.25, vignette:.12, grain:.04, text:['Clean title', 'fade', 76]},
  vlog:{n:'Vlog', sec:[1.5, 4],  about:'Natural: keeps some of your clips sound under the music, warm grade, captions.', pace:[4, 2, 2], len:30, w:{m:.6, s:.8, c:.4, f:.8}, move:'push', punch:.04, shake:0, flash:0, chroma:0, zblur:0, twitch:0, ramp:0, slow:1, trans:'soft', look:['warmfilm', .3], cc:[103, 106], sharpen:.3, vignette:.1, text:['Box caption', 'slideup', 54], keep:.35}
};
const STYLE_WORDS = {casual:'casual', normal:'casual', simple:'casual', clean:'casual', easy:'casual', aesthetic:'chill', soft:'chill', calm:'chill', chill:'chill', dreamy:'chill', velocity:'velocity', speed:'velocity', ramp:'velocity', hype:'hype', energetic:'hype', fast:'hype', amv:'amv', anime:'amv', phonk:'phonk', dark:'phonk', aggressive:'phonk', sad:'sad', emotional:'sad', slow:'sad', luxury:'luxury', rich:'luxury', gold:'luxury', cinematic:'cinematic', movie:'cinematic', trailer:'cinematic', film:'cinematic', vlog:'vlog', travel:'vlog', daily:'vlog'};
const styleKey = s => { s = String(s || '').toLowerCase().trim(); if (STYLES[s]) return s; for (const w of s.split(/[^a-z]+/)) if (STYLE_WORDS[w]) return STYLE_WORDS[w]; return 'casual'; };
function rngOf(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function autoLayer(start, len, fx, look, extra) { const c = newClip('effect', null, len); c.start = start; c.auto = 1; c.fx = fx.filter(([id]) => fxDef(id)).map(([id, p, kf]) => ({id, p:Object.assign(U.fxDefaults(id), {drive:0}, p || {}), kf:kf || {}})); if (look) { c.look = look[0]; c.lookAmt = look[1]; } Object.assign(c, extra || {}); const t = overTrack(start, len); t.clips.push(c); placeOrLift(c, t); return c; }
function autoText(s, start, len, style, extra) { const i = Math.max(0, D.TEXTS.findIndex(x => x.n === style)), c = newClip('text', null, len); c.text = tmk(D.TEXT_DEFAULT, D.TEXTS[i].t, {s}, extra || {}); c.start = start; c.auto = 1; c.y = P.h > P.w ? -P.h * .16 : 0; const t = overTrack(start, len); t.clips.push(c); placeOrLift(c, t); return c; }
const EI = id => (D.EASES.find(e => e.id === id) || D.EASES[0]).e.slice();
// put the subject in the middle of the frame when the source shape differs from the project (16:9 into 9:16)
function reframe(c, m) {
  if (!m || c.fit === 'contain' || (c.type !== 'video' && c.type !== 'image')) return false;
  const sw = m.w || 16, sh = m.h || 9, f = Math.max(P.w / sw, P.h / sh), dw = sw * f, dh = sh * f, rx = (dw - P.w) / 2, ry = (dh - P.h) / 2; if (rx < 4 && ry < 4) return false;
  const len = clen(c), span = c.type === 'video' ? c.out - c.in : 0, pts = [.12, .5, .88].map(u => focusAt(m, c.in + span * u));
  const X = p => num(clamp(-(p.fx - .5) * dw, -rx, rx)), Y = p => num(clamp(-(p.fy - .42) * dh, -ry, ry)), xs = pts.map(X), ys = pts.map(Y);
  delete c.kf.x; delete c.kf.y;
  if (rx >= 4) { if (Math.max(...xs) - Math.min(...xs) > P.w * .14 && len > 1.2) c.kf.x = [{t:0, v:xs[0], e:EI('inout')}, {t:num(len / 2), v:xs[1], e:EI('inout')}, {t:num(len), v:xs[2]}]; else c.x = num((xs[0] + xs[1] * 2 + xs[2]) / 4); }
  if (ry >= 4) { if (Math.max(...ys) - Math.min(...ys) > P.h * .14 && len > 1.2) c.kf.y = [{t:0, v:ys[0], e:EI('inout')}, {t:num(len / 2), v:ys[1], e:EI('inout')}, {t:num(len), v:ys[2]}]; else c.y = num((ys[0] + ys[1] * 2 + ys[2]) / 4); }
  c.reframed = 1; return true;
}
// every shot the edit can use, from every video (between camera cuts) and photo
function shotPool(pool) {
  const out = [];
  pool.forEach(m => { if (m.kind === 'image') { const f = focusImg(m); out.push({key:m.id + ':0', m, img:true, t0:0, t1:1e9, len:1e9, motion:.12, peak:.15, peakT:0, sharp:f.sharp, bright:f.bright, sat:f.sat, card:0, flat:0, skin:f.skin, fx:f.fx, fy:f.fy}); return; }
    const sh = (m.ana && m.ana.shots && m.ana.shots.length) ? m.ana.shots : [shot0(0, m.dur || 1)]; sh.forEach((s, i) => out.push(Object.assign({key:m.id + ':' + i, m, i}, s))); });
  return out;
}
// the best stretch of a shot for this slot: detail, motion and faces, away from used parts
function bestWindow(c, need, S, punch, usedW, rng) {
  if (c.img || !c.m.ana || !c.m.ana.sharp || !c.m.ana.sharp.length) return {st:c.t0, sc:0};
  const a = c.m.ana, st0 = c.t0, st1 = Math.max(c.t0, c.t1 - need), at = t => clamp(Math.floor(t / a.step), 0, a.sharp.length - 1); let best = st0, bs = -1e9;
  for (let st = st0; st <= st1 + 1e-6; st += .25) {
    if (usedW && usedW.some(([u0, u1]) => st < u1 + .4 && st + need > u0 - .4)) continue;
    const i0 = at(st), i1 = Math.max(i0 + 1, at(st + need)); let v = 0;
    for (let i = i0; i < i1; i++) v += S.w.s * a.sharp[i] + S.w.m * a.motion[i] + S.w.c * a.sat[i] + S.w.f * Math.min(1, (a.skin ? a.skin[i] : 0) * 4) - (a.flat ? a.flat[i] * 1.5 : 0) - (a.card ? a.card[i] * 2 : 0) - (a.bright[i] < .08 ? .5 : 0);
    v /= i1 - i0; if (punch) v += .35 * a.motion[at(st + need * .3)]; v += (rng ? rng() : 0) * .12;
    if (v > bs) { bs = v; best = st; }
  }
  return {st:best, sc:bs};
}
const shotBase = (c, S) => S.w.m * c.motion + S.w.s * c.sharp + S.w.c * c.sat + S.w.f * Math.min(1, c.skin * 4) - (c.card > .3 ? 3 : 0) - (c.flat > .3 ? 1.6 : 0) - (c.bright < .1 ? .6 : 0) - (c.bright > .9 ? .3 : 0);
function addBursts(kf, key, times, peak, fall, base) { const arr = kf[key] || (kf[key] = []); let last = -1; times.forEach(t => { if (t < last + .06 || peak <= 0) return; t = Math.max(0, t);
  if (arr.length && arr[arr.length - 1].t > t - .02) return; arr.push({t:num(Math.max(0, t - .005)), v:base || 0, e:EI('linear')}, {t:num(t), v:num(peak), e:EI('out')}, {t:num(t + fall), v:base || 0, e:EI('linear')}); last = t + fall; }); return arr; }
/* sound design: whoosh, impact and riser made on the fly, no samples needed */
async function sfxMedia(kind) {
  const name = {whoosh:'SFX Whoosh', impact:'SFX Impact', riser:'SFX Riser', swish:'SFX Soft swish'}[kind];
  const have = P.media.map(x => media.get(x.id)).find(m => m && m.name === name + '.wav'); if (have) return have;
  const sr = 48000, len = {whoosh:.7, impact:1.6, riser:2.2, swish:.6}[kind], ctx = new OfflineAudioContext(2, Math.ceil(sr * len), sr);
  const noise = () => { const b = ctx.createBuffer(1, Math.ceil(sr * len), sr), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; return s; };
  const out = ctx.createGain(); out.connect(ctx.destination);
  if (kind === 'whoosh' || kind === 'swish') { const n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(), pk = kind === 'swish' ? .3 : .38; f.type = 'bandpass'; f.Q.value = kind === 'swish' ? .8 : 1.3; f.frequency.setValueAtTime(300, 0); f.frequency.exponentialRampToValueAtTime(kind === 'swish' ? 2500 : 4200, pk); f.frequency.exponentialRampToValueAtTime(700, len);
    g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(kind === 'swish' ? .5 : .9, pk); g.gain.exponentialRampToValueAtTime(.0001, len); n.connect(f); f.connect(g); g.connect(out); n.start(); }
  if (kind === 'impact') { const o1 = ctx.createOscillator(), g1 = ctx.createGain(); o1.frequency.setValueAtTime(95, 0); o1.frequency.exponentialRampToValueAtTime(38, .9); g1.gain.setValueAtTime(1, 0); g1.gain.exponentialRampToValueAtTime(.0001, len); o1.connect(g1); g1.connect(out); o1.start();
    const n = noise(), f = ctx.createBiquadFilter(), g2 = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 2400; g2.gain.setValueAtTime(.9, 0); g2.gain.exponentialRampToValueAtTime(.0001, .25); n.connect(f); f.connect(g2); g2.connect(out); n.start(); }
  if (kind === 'riser') { const n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.setValueAtTime(400, 0); f.frequency.exponentialRampToValueAtTime(7000, len); g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(.6, len - .02); g.gain.linearRampToValueAtTime(0, len); n.connect(f); f.connect(g); g.connect(out); n.start();
    const o1 = ctx.createOscillator(), g1 = ctx.createGain(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(180, 0); o1.frequency.exponentialRampToValueAtTime(1100, len); g1.gain.setValueAtTime(.0001, 0); g1.gain.exponentialRampToValueAtTime(.12, len - .02); g1.gain.linearRampToValueAtTime(0, len); o1.connect(g1); g1.connect(out); o1.start(); }
  const buf = await ctx.startRendering(); return registerMedia(DT.exp.wav(buf), name + '.wav', 'audio', null, true);
}

async function addSfxLib(id) {
  const it = DT.sfx.LIST.find(x => x.id === id); if (!it || !P) return;
  const name = 'SFX ' + it.n + '.wav';
  let m = P.media.map(x => media.get(x.id)).find(q => q && q.name === name);
  if (!m) { const b = await DT.sfx.render(id); if (!b) return; m = await registerMedia(DT.exp.wav(b), name, 'audio', null, true); }
  if (!m) return; pushHist();
  const c = newClip('audio', m.id, m.dur); c.start = num(T); c.in = 0; c.out = m.dur; c.volume = .8; audioTrack(c.start, m.dur).clips.push(c);
  sel = c.id; commit(); toast(it.n + ' added at the playhead.');
}
async function addSfx(kind, at, vol) {
  const m = await sfxMedia(kind); if (!m) return; const lead = {whoosh:.38, swish:.3, impact:0, riser:2.18}[kind], st = at - lead; if (st < 0 && kind !== 'impact') return;
  const c = newClip('audio', m.id, m.dur); c.start = num(Math.max(0, st)); c.in = 0; c.out = m.dur; c.volume = vol; c.auto = 1; const t = audioTrack(c.start, m.dur); t.clips.push(c);
}
/* Core plan: swap Pro effects and transitions made by Auto edit and Check and fix for free ones, so the edit always exports */
const FREE_SUB = {handheld:'shake', jitter:'shake', twitch:'shake', wobble:'shake', zoombounce:'zoompulse', breathe:'zoompulse', squash:'zoompulse', bounce:'zoompulse', swing:'drift', orbit:'drift', tilt:'drift', weave:'drift',
  spinblur:'zoomblur', blurzoom:'zoomblur', focus:'gblur', frosted:'gblur', lensblur:'gblur', smooth:'gblur', prismblur:'gblur', unsharp:'sharpen', clarity:'sharpen',
  deepglow:'glow', neon:'glow', halation:'glow', starglow:'glow', glare:'glow', filmburn:'lightleak', rays:'lightleak', flare:'lightleak', expulse:'flash', negflash:'flash', colorstrobe:'strobe',
  chromatic:'rgb', rgbshake:'rgb', wavyrgb:'rgb', shiftch:'rgb', blockglitch:'glitch', badtv:'static', interlace:'scanlines', compress:'pixelate', super8:'oldfilm', filmlook:'grain', bleach:'fade', dust:'grain',
  lgg:'curves', splittone:'tint', tritone:'tint', duotone:'tint', photofilter:'tint', hdr:'brightcon', noir:'bw', crossprocess:'tealorange', cyberpunk:'tealorange'};
const FREE_XT = {whipxL:'pushL', whipxR:'pushR', whipxU:'pushU', zoomx:'flash', zoomoutx:'cross', spinx:'flash', stretchx:'pushR', flipx3:'cross', cube:'pushL', door:'cross', lumax:'cross', grid:'dissolve', ink:'irisx', glitchx:'pixelx', rgbx:'flash', ripplex:'cross', swirl:'cross', warp:'cross', burnx:'flash', leak:'cross', flare:'flash', chromaz:'flash', shake:'flash'};
function coreSafe() {
  if (isPro() || !P) return 0; let n = 0;
  allClips().forEach(c => {
    c.fx = (c.fx || []).flatMap(f => { const d = fxDef(f.id); if (!d || !d.pro) return [f]; n++; const to = FREE_SUB[f.id]; if (!to || !fxDef(to)) return [];
      const keep = fxDef(to).p.map(q => q.k), p = U.fxDefaults(to); keep.forEach(k => { if (f.p && f.p[k] != null) p[k] = f.p[k]; }); const kf = {}; for (const k in (f.kf || {})) if (keep.includes(k)) kf[k] = f.kf[k];
      return [Object.assign({}, f, {id:to, p, kf})]; });
    ['tin', 'tout'].forEach(w => { const d = c[w] && trDef(c[w].type); if (d && d.pro) { c[w] = {type:'fade', d:c[w].d}; n++; } });
    const x = c.tx && xtDef(c.tx.type); if (x && x.pro) { c.tx = {type:FREE_XT[c.tx.type] || 'cross', d:c.tx.d}; n++; }
    if (c.mb && +c.mb.on) { c.mb.on = 0; n++; }
  });
  return n;
}
async function autoEdit(o, onP) {
  o = o || {}; const style = styleKey(o.style), S = STYLES[style], k = clamp(o.intensity ?? .6, 0, 1), rng = rngOf(o.seed ?? 1), paceMul = o.pace === 'slow' ? 2 : o.pace === 'fast' ? .5 : 1;
  let pool = (o.media && o.media.length ? o.media.map(id => media.get(String(id))) : P.media.map(x => media.get(x.id))).filter(m => m && (m.kind === 'video' || m.kind === 'image'));
  if (!pool.length) throw new Error('Import some videos or photos first.');
  let song = o.song ? media.get(String(o.song)) : null; if (!song) { const ac = allClips().find(c => c.type === 'audio' && !c.auto); song = ac ? media.get(ac.media) : P.media.map(x => media.get(x.id)).find(m => m && m.kind === 'audio' && !/^SFX /.test(m.name)); }
  onP && onP(.05, 'Watching your footage…'); await waitAna(pool.filter(m => m.kind === 'video'), 90000, f => onP && onP(.05 + f * .5, 'Watching your footage…'));
  if (song && !song.env) { for (let i = 0; i < 50 && !song.env; i++) await new Promise(r => setTimeout(r, 200)); }
  onP && onP(.6, 'Listening to the music…');
  const map = song && song.env ? songMap(song) : null, per = map ? map.per : 60 / (o.bpm || 100);
  let total = +o.length || 0; if (!total) total = song ? Math.min(song.dur, S.len) : S.len; total = clamp(total, 3, song ? song.dur : 600);
  const sIn = song ? (o.from_start ? 0 : bestStart(song, total, map)) : 0;
  pushHist();
  // clear the last automatic edit
  const before = new Set(P.tracks.map(t => t.id));
  P.tracks.forEach(t => { t.clips = t.clips.filter(c => !c.auto); }); P.tracks = P.tracks.filter(t => !(t.autoT && !t.clips.length && t.id !== P.main));
  const main = mainTrack(); if (o.replace !== false) main.clips = [];
  P.markers = P.markers.filter(m => m.k !== 'beat');
  let songClip = null;
  if (song) { songClip = allClips().find(c => c.type === 'audio' && c.media === song.id); if (!songClip) { songClip = newClip('audio', song.id, song.dur); const at = audioTrack(0, total); at.clips.push(songClip); }
    songClip.start = 0; songClip.in = sIn; songClip.out = Math.min(song.dur, sIn + total); songClip.speed = 1; songClip.curve = null; songClip.afo = Math.min(1.2, total * .08); songClip.afi = sIn > .5 ? .05 : 0; resolveOverlap(songClip); }
  // the beat grid on the timeline
  const tb = []; if (map && map.beats.length) map.beats.forEach(b => { const t = b.t - sIn; if (t > -.03 && t < total - .03) tb.push({t:num(Math.max(0, t)), s:b.s, down:b.down}); });
  if (!tb.length) for (let t = 0, i = 0; t < total - .03; t += per, i++) tb.push({t:num(t), s:.5, down:i % 4 === 0});
  tb.forEach(b => P.markers.push({t:b.t, k:'beat'})); P.markers.sort((a, b) => a.t - b.t); lastBpm = map ? map.bpm : Math.round(60 / per);
  const bars = map ? map.bars.map(b => Object.assign({}, b, {t:b.t - sIn, t1:b.t1 - sIn})).filter(b => b.t1 > 0 && b.t < total) : [];
  const barAt = t => bars.find(b => t >= b.t - .02 && t < b.t1 - .02) || null, lvlAt = t => { const b = barAt(t); return b ? b.lvl : 1; };
  const hits = map ? map.hits.map(t => t - sIn).filter(t => t > .05 && t < total - .1) : tb.filter(b => b.down).map(b => b.t);
  const drops = bars.filter(b => b.drop && b.t > .3).map(b => num(b.t));
  // beat position (float) to time
  const bt = x => { const i = Math.floor(x), f = x - i; if (i < 0) return 0; if (i >= tb.length - 1) return tb[tb.length - 1].t + (x - tb.length + 1) * per; return tb[i].t + f * (tb[i + 1].t - tb[i].t); };
  const firstDown = Math.max(0, tb.findIndex(b => b.down));
  // cut slots: pacing follows the energy, long shots line up with bars, drops always start a new shot
  const slots = []; let x = 0;
  while (bt(x) < total - .05 && slots.length < 400) {
    const t0 = bt(x), lvl = lvlAt(t0 + .05), mn = S.sec[0] * (o.pace === 'fast' ? .6 : 1), mx = S.sec[1] * (o.pace === 'slow' ? 1.6 : 1); let nb = Math.max(.5, S.pace[lvl] * paceMul);
    for (let g = 0; g < 4 && nb * per < mn; g++) nb *= 2; for (let g = 0; g < 4 && nb * per > mx && nb > .5; g++) nb /= 2;
    if (!slots.length) nb = Math.max(nb, lvl === 2 ? 2 : nb);
    let x1 = x + nb; if (nb >= 4) { const rel = (x1 - firstDown) / 4; x1 = firstDown + Math.max(1, Math.round(rel)) * 4; if (x1 <= x) x1 = x + nb; }
    const dIn = drops.find(d => d > t0 + .15 && d < bt(x1) - .1); if (dIn != null) { const xi = tb.findIndex(b => Math.abs(b.t - dIn) < .06); if (xi > x) x1 = xi; }
    let t1 = Math.min(total, bt(x1)); if (total - t1 < Math.max(per * .9, mn * .8)) t1 = total;
    if (t1 - t0 < .18) { x = x1; continue; }
    const bar = barAt(t0 + .02); slots.push({i:slots.length, t0:num(t0), t1:num(t1), len:num(t1 - t0), lvl, drop:drops.some(d => Math.abs(d - t0) < .08), down:tb.some(b => b.down && Math.abs(b.t - t0) < .06), sect:bar && slots.length && bars.indexOf(bar) > 0 && Math.abs(bar.t - t0) < .08 && Math.abs(bar.lvl - (bars[bars.indexOf(bar) - 1] || bar).lvl) >= 1});
    x = x1;
  }
  onP && onP(.72, 'Picking the best shots…');
  const cands = shotPool(pool), base = new Map(cands.map(c => [c.key, shotBase(c, S)])), uses = new Map(), usedW = new Map(), pick = new Array(slots.length).fill(null);
  const order = slots.slice().sort((a, b) => (b.i === 0) - (a.i === 0) || b.drop - a.drop || b.lvl - a.lvl || a.t0 - b.t0);
  const speedFor = s => (s.lvl === 0 || S.move === 'push') ? S.slow : 1;
  for (const s of order) {
    const need = s.len * speedFor(s) * (S.ramp && s.lvl ? 1.15 : 1); let best = null, bs = -1e9;
    for (const c of cands) {
      let sc = base.get(c.key) + rng() * .3;
      sc += c.len >= need + .1 ? 0 : c.len >= need * .6 ? -.4 : -1.4;
      if (s.lvl === 2 || s.drop) sc += .6 * c.motion + .3 * c.peak; else if (s.lvl === 0) sc += (S.move === 'push' ? .35 : .1) * (1 - c.motion);
      if (s.i === 0) sc += .35 * c.sharp + .35 * Math.min(1, c.skin * 4) + .2 * c.motion;
      const u = uses.get(c.key) || 0; sc -= u * (c.len > need * 3 ? .9 : 1.8); if (u && c.len < need * 2) sc -= 1; if (u && !c.img && bestWindow(c, Math.min(need, c.len), S, false, usedW.get(c.key), null).sc <= -1e8) sc -= 2.5;
      for (const nb of [pick[s.i - 1], pick[s.i + 1]]) if (nb) { if (nb.c.key === c.key) sc -= 3; else if (nb.c.m === c.m && !c.img && Math.abs(nb.c.t0 - c.t0) < 4) sc -= .8; }
      for (const pv of pick) if (pv && pv.c.m === c.m && !c.img && pv.c.key !== c.key && Math.abs(pv.c.t0 - c.t0) < 2.5) sc -= .15;
      if (sc > bs) { bs = sc; best = c; }
    }
    uses.set(best.key, (uses.get(best.key) || 0) + 1); const uw = usedW.get(best.key) || []; const w = best.img ? {st:0} : bestWindow(best, Math.min(need, best.len), S, S.move === 'punch' || s.lvl === 2, uw, rng); uw.push([w.st, w.st + need]); usedW.set(best.key, uw); pick[s.i] = {c:best, need, st:w.st};
  }
  // build the clips
  const clips = [];
  for (const s of slots) {
    const {c:sh, need, st:wst} = pick[s.i], m = sh.m, c = newClip(m.kind, m.id, s.len); c.start = s.t0; c.auto = 1;
    if (m.kind === 'video') {
      const room = sh.len - need, st = room <= 0 ? sh.t0 : clamp(wst, sh.t0, sh.t1 - need);
      const avail = room >= 0 ? need : sh.len, sp = clamp(avail / s.len, .5, 3);
      c.in = num(clamp(st, 0, Math.max(0, m.dur - .1))); c.speed = num(sp); c.out = num(Math.min(m.dur, c.in + s.len * sp));
      if (clen(c) < s.len - .01) { c.speed = num(Math.max(.25, (c.out - c.in) / s.len)); }
      c.volume = song ? (S.keep || 0) : 1;
    } else { c.in = 0; c.out = s.len; }
    main.clips.push(c); clips.push({c, s, sh});
  }
  // motion, speed and transitions for each shot
  let reframed = 0, fillN = 0;
  clips.forEach(({c, s, sh}, i) => {
    const len = clen(c), m = media.get(c.media), alt = i % 2 ? -1 : 1;
    if (o.reframe !== false && reframe(c, m)) reframed++;
    const P1 = S.punch * (.55 + .9 * k) * (s.drop ? 1.5 : s.lvl === 2 ? 1.15 : s.lvl === 0 ? .6 : .9), push = (.035 + .05 * k) * (S.move === 'push' ? 1 : .5);
    if (S.move === 'punch' && P1 > .01) { const kk = [{t:0, v:num(1 + P1), e:EI('velo')}, {t:num(Math.min(.38, len * .6)), v:1, e:EI('linear')}]; if (len > 1.2) kk.push({t:num(len), v:num(1 + push * .8)}); c.kf.scale = kk;
      if (s.drop || (s.lvl === 2 && i % 3 === 0)) c.kf.rot = [{t:0, v:num(alt * (2 + 3 * k)), e:EI('out')}, {t:num(Math.min(.35, len * .6)), v:0}]; }
    else { c.kf.scale = alt > 0 ? [{t:0, v:1, e:EI('inout')}, {t:num(len), v:num(1 + push)}] : [{t:0, v:num(1 + push), e:EI('inout')}, {t:num(len), v:1}];
      if (s.drop && S.punch) c.kf.scale = [{t:0, v:num(1 + S.punch * 1.4 * (.5 + k)), e:EI('out')}, {t:num(Math.min(.45, len * .5)), v:1, e:EI('inout')}, {t:num(len), v:num(1 + push)}]; }
    if (m && m.kind === 'video') { if (S.ramp && s.lvl >= 1 && len > per * 1.5) beatRamp(c); else if (S.ramp && s.lvl === 2) c.curve = D.CURVES.find(x => x.id === 'velocity').v.slice(); }
    // transitions: hard cuts on the beat, a fill at the end of loud phrases, soft or dark dips between parts
    c.tin = {type:'none', d:.3}; c.tout = {type:'none', d:.3};
    if (i > 0) {
      // real transitions across the cut (the clip before keeps playing while this one comes in); Core gets the free ones
      const pro = isPro(), xd = v => num(Math.min(v, len * .6, clen(clips[i - 1].c) * .6));
      if (S.trans === 'hard') { const endPhrase = s.down && s.lvl >= 1 && !s.drop && (fillN++ % 2 === 1); if (endPhrase) { if (S.fill === 'whip') c.tx = {type:pro ? (alt > 0 ? 'whipxL' : 'whipxR') : (alt > 0 ? 'pushL' : 'pushR'), d:xd(.28)}; else if (S.fill === 'glitch') c.tx = {type:pro ? 'glitchx' : 'pixelx', d:xd(.24)}; else if (S.fill === 'shake') c.tx = {type:pro ? 'shake' : 'flash', d:xd(.24)}; else c.tx = {type:pro ? 'zoomx' : 'flash', d:xd(.3)}; } else delete c.tx; }
      else if (S.trans === 'soft') { if (s.sect || (s.lvl === 0 && i % 3 === 0)) c.tx = {type:'cross', d:xd(.6)}; else delete c.tx; }
      else if (S.trans === 'dark') { if (s.sect || s.drop) c.tx = {type:'dipblack', d:xd(.7)}; else if (i % 3 === 0) c.tx = {type:pro ? 'blurx' : 'cross', d:xd(.5)}; else delete c.tx; }
    }
  });
  // even out light and color between shots, like a quick shot match
  const brs = clips.filter(x => x.sh && !x.sh.img).map(x => x.sh.bright).sort((a, b) => a - b), mid = brs[Math.floor(brs.length / 2)] || .5;
  clips.forEach(({c, sh}) => { if (!sh || sh.img || !(sh.bright > .03)) return; const r = clamp(Math.pow(mid / sh.bright, .45), .88, 1.12); if (Math.abs(r - 1) > .02) c.color = Object.assign({}, c.color, {brightness:Math.round(100 * r)}); });
  // slow drift for push styles: a little camera movement across the frame
  if (S.move === 'push') clips.forEach(({c}, i) => { if (c.kf.x || c.type !== 'video' && c.type !== 'image') return; const m = media.get(c.media); if (!m) return; const sw = m.w || 16, sh2 = m.h || 9, f = Math.max(P.w / sw, P.h / sh2), rx = (sw * f * 1.04 - P.w) / 2, dr = Math.min(rx, P.w * .035) * (i % 2 ? 1 : -1), len = clen(c); if (Math.abs(dr) < 3) return; c.kf.x = [{t:0, v:num(clamp(c.x - dr, -rx, rx)), e:EI('inout')}, {t:num(len), v:num(clamp(c.x + dr, -rx, rx))}]; });
  if (clips.length) { const first = clips[0].c, last = clips[clips.length - 1].c; if (S.trans !== 'hard') first.tin = {type:'fade', d:.3}; last.tout = {type:S.trans === 'hard' ? 'dark' : 'fade', d:num(Math.min(.6, clen(last) * .4))}; }
  // accent layer: shakes, flashes, RGB and blur hits keyed to the music, not left on all the time
  const loudHits = hits.filter(t => lvlAt(t) >= 1 || drops.some(d => Math.abs(d - t) < .05)), cutTimes = slots.slice(1).map(s => s.t0), kfs = {};
  const fxA = [];
  if (S.shake > 0) { const kf = {}; addBursts(kf, 'amount', [...drops, ...loudHits].sort((a, b) => a - b), num(S.shake * (.5 + k)), .32); fxA.push(['shake', {amount:0, ampX:num(18 + 22 * k), ampY:num(14 + 18 * k), rot:num(1 + 1.5 * k), zoom:.03, freq:20, blur:.6}, kf]); }
  if (S.twitch > 0) { const kf = {}; addBursts(kf, 'amount', loudHits.filter((_, i) => i % 2 === 0), num(S.twitch * (.5 + k)), .25); fxA.push(['twitch', {amount:0, slide:60, scale:.12, rot:3, hits:10, rgb:1, blur:1}, kf]); }
  if (S.zblur > 0) { const kf = {}; addBursts(kf, 'amount', cutTimes.filter(t => lvlAt(t) === 2 || drops.some(d => Math.abs(d - t) < .05)), num(S.zblur * (.6 + k)), .14); fxA.push(['zoomblur', {amount:0}, kf]); }
  if (S.chroma > 0) { const kf = {}; addBursts(kf, 'amount', [...drops, ...loudHits].sort((a, b) => a - b), num(S.chroma * (.5 + k)), .2); fxA.push(['rgb', {amount:0, angle:0}, kf]); }
  if (S.flash > 0) { const fl = style === 'hype' || style === 'phonk' ? [...drops, ...tb.filter(b => b.down && lvlAt(b.t) === 2).map(b => b.t)] : drops.length ? drops : (slots[1] && S.trans === 'hard' ? [slots[1].t0] : []); const kf = {}; addBursts(kf, 'amount', fl.sort((a, b) => a - b), num(Math.min(.95, S.flash * (.55 + .6 * k))), .2); fxA.push(['flash', {amount:0, color:'#ffffff'}, kf]); }
  if (fxA.length) autoLayer(0, total, fxA, null, {name:'Hits'});
  // finishing grade: one look, light sharpening, gentle glow, vignette and grain. Effects are subtle on purpose.
  const fin = [];
  // Core plan gets the free versions so the edit always exports
  const proOK = isPro();
  if (S.glow) { if (S.glow[0] === 'deepglow' && proOK) fin.push(['deepglow', {amount:num(S.glow[1] * (.5 + k)), radius:50, thr:.82}]); else if (S.glow[0] === 'deepglow') fin.push(['glow', {amount:num(S.glow[1] * (.6 + k)), radius:36, thr:.8}]); else fin.push([S.glow[0], {amount:num(S.glow[1] * (.6 + k * .8)), radius:28, lift:.03}]); }
  if (S.film) { if (proOK) fin.push(['filmlook', {amount:num(S.film * (.6 + .6 * k)), halation:.25, bloom:.15, grain:.2, vignette:.3, weave:.05}]); else fin.push(['promist', {amount:.12, radius:26, lift:.02}], ['grain', {amount:.14, size:1.3}], ['vignette', {amount:.3, size:.55, soft:.6}]); }
  if (S.sharpen) fin.push(['unsharp', {amount:num(S.sharpen), radius:2}]);
  if (S.dust) fin.push(['goldust', {amount:num(S.dust * (.5 + k))}]);
  if (S.vignette) fin.push(['vignette', {amount:num(S.vignette), size:.55, soft:.6}]);
  if (S.grain) fin.push(['grain', {amount:num(S.grain), size:1.2}]);
  if (S.bars) fin.push(['letterbox', {amount:num(S.bars)}]);
  autoLayer(0, total, fin, S.look ? [S.look[0], num(Math.min(1, S.look[1] * (.7 + .6 * k)))] : null, {name:'Grade', color:{contrast:S.cc[0], saturate:S.cc[1]}});
  // hook title: short, inside the safe area, away from the subject
  if (o.hook) {
    const [stName, anim, sz] = S.text, first = clips[0], f = first ? focusAt(first.sh.m, first.c.in + .3) : {fy:.45}, d = num(Math.min(total * .45, Math.max(1.6, per * 4)));
    const words = String(o.hook).trim().split(/\s+/).slice(0, 8), ty = P.h > P.w ? num(f.fy < .5 ? P.h * .24 : -P.h * .27) : num(f.fy < .5 ? P.h * .3 : -P.h * .3), size = Math.round(sz * Math.min(P.w, P.h) / 1080);
    if (S.words && words.length > 1 && words.length <= 6) {
      // one word per beat, each with a kick, the last word holds
      let t = .05; words.forEach((w, wi) => { const last = wi === words.length - 1, dd = num(last ? Math.max(per * 2, .9) : Math.max(.22, per)); const tc = autoText(w, num(t), dd, stName, {anim:'none', animOut:last ? 'fade' : 'none'}); tc.text.size = Math.round(size * 1.25); tc.y = ty; tc.kf.scale = [{t:0, v:1.35, e:EI('velo')}, {t:num(Math.min(.3, dd * .7)), v:1}]; t += dd; });
    } else {
      const tc = autoText(String(o.hook).slice(0, 60), .05, d, stName, {anim, animOut:'fade'}); tc.text.size = size; tc.y = ty;
      if (style === 'luxury') tc.fx.push({id:'shinesweep', p:U.fxDefaults('shinesweep'), kf:{}});
      if (S.move === 'punch') tc.kf.scale = [{t:0, v:1.25, e:EI('velo')}, {t:.35, v:1}];
    }
  }
  // sound design on the cuts that matter
  if (o.sfx !== false && S.sfx) { try {
    const fills = clips.filter(({c}) => (c.tin && ['zoomblur', 'whipL', 'whipR', 'glitch', 'shake', 'blur', 'dark'].includes(c.tin.type)) || (c.tx && xtDef(c.tx.type))).map(({c}) => c.start);
    if (S.sfx === 'full') { for (const d of drops.slice(0, 3)) { await addSfx('impact', d, .75); if (d > 2.3) await addSfx('riser', d, .35); } for (const t of fills.slice(0, 8)) await addSfx('whoosh', t, .45); }
    else if (S.sfx === 'soft') { for (const t of fills.slice(0, 6)) await addSfx('swish', t, .3); }
    else if (S.sfx === 'trailer') { for (const t of [...drops, ...fills].sort((a, b) => a - b).slice(0, 5)) await addSfx('impact', t, .6); if (drops[0] > 2.3) await addSfx('riser', drops[0], .3); }
  } catch (e) {} }
  P.tracks.forEach(t => { if (!before.has(t.id)) t.autoT = 1; }); P.autoStyle = style;
  onP && onP(.9, 'Checking the result…');
  let report = null; if (o.polish !== false) { try { report = await polishEdit({quick:true}); } catch (e) {} }
  coreSafe(); onP && onP(1, 'Done'); commit(); seek(0);
  const uniq = new Set(clips.map(x => x.c.media + ':' + Math.round(x.c.in))).size;
  return {style:S.n, length:num(total), clips:clips.length, unique_shots:uniq, energy:slots.map(s => s.drop ? 'D' : s.lvl).join(''), bpm:lastBpm, song_from:num(sIn), drops, reframed, intensity:k, checks:report ? report.summary : null};
}

/* ---------- music analysis for "Follow the music" ---------- */
DT.music = (TT, band) => {
  if (!P) return 0; if (band === 4) return U.beatEnv(P, TT, 7);
  let best = 0;
  for (const t of P.tracks) { if (t.mute) continue; for (const c of t.clips) {
    if ((c.type !== 'audio' && c.type !== 'video') || c.detached || TT < c.start || TT >= cend(c)) continue;
    const m = media.get(c.media); if (!m || !m.bands) continue; const arr = m.bands[band] || m.bands[0];
    const i = Math.floor(U.srcAt(c, TT - c.start) * 100); const v = arr[clamp(i, 0, arr.length - 1)] * Math.min(1, c.volume ?? 1); if (v > best) best = v; } }
  return best;
};
function bandsOf(buf) {
  const n = buf.length, sr = buf.sampleRate, hop = Math.max(1, Math.floor(sr / 100)), L = Math.ceil(n / hop), d0 = buf.getChannelData(0), d1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const k = f => 1 - Math.exp(-2 * Math.PI * f / sr), aB = k(160), aM = k(2400), aH = k(5000); let lb = 0, lm = 0, lh = 0;
  const V = new Float32Array(L), B = new Float32Array(L), M = new Float32Array(L), H = new Float32Array(L);
  for (let i = 0; i < L; i++) { let sv = 0, sb = 0, sm = 0, sh = 0, cnt = 0; const a = i * hop, b = Math.min(n, a + hop);
    for (let j = a; j < b; j++) { const x = d1 ? (d0[j] + d1[j]) * .5 : d0[j]; lb += aB * (x - lb); lm += aM * (x - lm); lh += aH * (x - lh); const mm = lm - lb, hh = x - lh; sv += x * x; sb += lb * lb; sm += mm * mm; sh += hh * hh; cnt++; }
    V[i] = Math.sqrt(sv / cnt); B[i] = Math.sqrt(sb / cnt); M[i] = Math.sqrt(sm / cnt); H[i] = Math.sqrt(sh / cnt); }
  const norm = a => { const srt = Float32Array.from(a).sort(), ref = srt[Math.floor(srt.length * .97)] || 1, o = new Float32Array(a.length); let prev = 0; for (let i = 0; i < a.length; i++) { const v = Math.min(1, a[i] / ref); prev = Math.max(v, prev * .86); o[i] = prev; } return o; };
  return [norm(V), norm(B), norm(M), norm(H)];
}

/* ---------- beat ramps: one-click velocity edit on the music ---------- */
function beatRamp(c) {
  const len = clen(c), beats = P.markers.filter(m => m.k === 'beat' && m.t > c.start + .02 && m.t < cend(c) - .02).map(m => m.t - c.start);
  if (!beats.length) return false;
  const gap = beats.length > 1 ? beats[1] - beats[0] : .5, w = clamp(gap * .2, .035, .22), N = clamp(Math.round(len * 18), 16, 700);
  c.curve = Array.from({length:N}, (_, i) => { const t = i / (N - 1) * len; let d = Infinity; for (const b of beats) d = Math.min(d, Math.abs(t - b)); return num(.32 + 2.9 * Math.exp(-((d / w) ** 2))); });
  return true;
}
function cutOnBeats(every) {
  const beats = P.markers.filter(m => m.k === 'beat').map(m => m.t).filter((t, i) => i % Math.max(1, every) === 0), tk = mainTrack(); let n = 0;
  beats.forEach(t => { const c = tk.clips.find(x => x.type !== 'audio' && t > x.start + .05 && t < cend(x) - .05); if (c && splitAt(c, t)) n++; });
  return n;
}

/* ---------- Shot match (from DaVinci Resolve) ---------- */
async function statsOf(c) {
  const m = media.get(c.media); if (!m || !m.thumb) return null;
  const im = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = m.thumb; }); if (!im) return null;
  const cv = document.createElement('canvas'); cv.width = 48; cv.height = 48; const g = cv.getContext('2d'); g.drawImage(im, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data;
  const s = [0, 0, 0], q = [0, 0, 0], n = d.length / 4; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) { const v = d[i + k] / 255; s[k] += v; q[k] += v * v; }
  return s.map((v, k) => { const mu = v / n; return {mu, sd:Math.sqrt(Math.max(1e-5, q[k] / n - mu * mu))}; });
}
async function shotMatch(c, ref) {
  const a = await statsOf(c), b = await statsOf(ref); if (!a || !b) { toast('Shot match needs video or photo clips.'); return false; }
  const g = a.map((x, k) => clamp(b[k].sd / x.sd, .4, 2.5)), o = a.map((x, k) => clamp(b[k].mu - g[k] * x.mu, -.6, .6));
  pushHist(); const p = {amount:1, rg:num(g[0]), gg:num(g[1]), bg:num(g[2]), ro:num(o[0]), go:num(o[1]), bo:num(o[2])};
  const ex = c.fx.find(f => f.id === 'colormatch'); if (ex) ex.p = Object.assign(ex.p, p); else c.fx.push({id:'colormatch', p:Object.assign(U.fxDefaults('colormatch'), p), kf:{}});
  commit(); toast('Matched to ' + clipName(ref).split('\n')[0] + '. Lower Shot match in Effects to blend.'); return true;
}

/* ---------- quality check: render frames of the edit, find what a pro would fix, fix it ---------- */
const GLOWFX = {deepglow:['amount'], starglow:['amount'], glow:['amount'], promist:['amount'], goldust:['amount'], filmlook:['halation', 'bloom'], lightleak:['amount'], neon:['amount'], anamorphic:['amount'], exposure:['stops'], halation:['amount'], glare:['amount'], rays:['amount']};
async function grabFrames(times, size, urls) {
  const k = size / Math.max(P.w, P.h), W = even(P.w * k), H = even(P.h * k), ec = document.createElement('canvas'); ec.width = W; ec.height = H; const eg = ec.getContext('2d', {willReadFrequently:true}), out = [];
  for (const t of times) {
    await seekExact(t); R.render(ec, eg, t); const d = eg.getImageData(0, 0, W, H).data, n = d.length / 4; let hi = 0, lo = 0, s = 0;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255; s += l; if (l > .965) hi++; if (l < .03) lo++; }
    out.push({t:num(t), mean:num(s / n), clip:num(hi / n), crush:num(lo / n), url:urls ? ec.toDataURL('image/jpeg', .72) : null});
  }
  return out;
}
// calm sample times: the middle of each main shot, away from flashes and hits
function sampleTimes(max) {
  const mc = mainTrack().clips.filter(c => c.type !== 'audio').sort((a, b) => a.start - b.start), hitT = [];
  allClips().forEach(c => { if (c.type === 'effect') c.fx.forEach(f => Object.values(f.kf || {}).forEach(ks => ks.forEach(q => { if (q.v > 0) hitT.push(c.start + q.t); }))); });
  let ts = mc.map(c => { const a = c.start, b = cend(c); let t = a + (b - a) * .55; for (let g = 0; g < 6 && hitT.some(h => t >= h - .03 && t < h + .3); g++) t = Math.min(b - .03, t + .12); return t; });
  if (ts.length > max) ts = Array.from({length:max}, (_, i) => ts[Math.floor(i * ts.length / max)]);
  return ts;
}
function shotOf(c) { const m = media.get(c.media); if (!m || !m.ana || !m.ana.shots) return -1; const t = c.in + .05; return m.ana.shots.findIndex(s => t >= s.t0 - .15 && t < s.t1 + .15); }
// swap a main-track clip for a better, unused shot. Keeps timing, effects and transitions.
function replaceShot(c, shotId, strict) {
  const S = STYLES[P.autoStyle] || STYLES.casual, len = clen(c), sp = c.speed || 1, need = len * sp, mc = mainTrack().clips;
  const pool = P.media.map(x => media.get(x.id)).filter(m => m && (m.kind === 'video' || m.kind === 'image')), cands = shotPool(pool);
  const usedBy = new Map(); mc.forEach(x => { if (x === c || !x.media) return; const arr = usedBy.get(x.media) || []; arr.push([x.in, x.out]); usedBy.set(x.media, arr); });
  const nbs = mc.filter(x => x !== c && Math.abs(x.start - c.start) < len + 3);
  let best = null, bst = 0;
  if (shotId) { best = cands.find(x => x.key === String(shotId)); if (best && !best.img) bst = bestWindow(best, Math.min(need, best.len), S, false, null, null).st; }
  if (!best) { let bs = -1e9;
    for (const x of cands) {
      if (x.len < need * .6) continue; let st = 0, wsc = 0;
      if (x.img) { if (usedBy.has(x.m.id)) { if (strict) continue; wsc = -2; } }
      else { const w = bestWindow(x, Math.min(need, x.len), S, false, usedBy.get(x.m.id) || [], null); if (w.sc <= -1e8) continue; st = w.st; wsc = w.sc * .5; }
      let sc = shotBase(x, S) + wsc + (x.len >= need ? 0 : -1) + Math.random() * .1; if (nbs.some(n => n.media === x.m.id && Math.abs(n.in - (x.img ? 0 : st)) < 4)) sc -= .8;
      if (sc > bs) { bs = sc; best = x; bst = st; } } }
  if (!best) return null; const m = best.m;
  c.media = m.id; c.type = m.kind;
  if (m.kind === 'video') { c.in = num(clamp(bst, 0, Math.max(0, m.dur - .1))); c.out = num(Math.min(m.dur, c.in + need)); if (c.out - c.in < need - .01) c.speed = num(Math.max(.25, (c.out - c.in) / len)); }
  else { c.in = 0; c.out = len * sp; }
  reframe(c, m); return {clip_id:c.id, media:m.id, shot:best.key, from:r2(c.in), to:r2(c.out)};
}
async function polishEdit(o) {
  o = o || {}; const fix = o.fix !== false; if (!P || !R) return null; if (playing) stopPlay();
  const main = mainTrack(), mc = main.clips.filter(c => c.type !== 'audio').sort((a, b) => a.start - b.start), fixed = [], issues = [];
  if (!mc.length) return {summary:'Nothing on the main track yet.', issues:['The main track is empty.'], fixed};
  if (fix && !o.quick) pushHist();
  // repeated moments
  const seen = []; let reps = 0;
  for (const c of mc) { if (c.type !== 'video') continue; const r = seen.find(s => s.m === c.media && c.in < s.out - .2 && c.out > s.in + .2); if (r) { reps++; if (fix && replaceShot(c, null, true)) { reps--; fixed.push('Swapped a repeated shot at ' + fmt(c.start)); } } seen.push({m:c.media, in:c.in, out:c.out}); }
  if (reps) issues.push(reps + (reps > 1 ? ' shots repeat' : ' shot repeats') + ' a moment already used' + (fix ? ' (no unused footage left: import more clips)' : ''));
  // gaps on the main track
  let gaps = 0; for (let i = 1; i < mc.length; i++) { const g = mc[i].start - cend(mc[i - 1]); if (g > .03) { gaps++; if (fix) { const a = mc[i - 1], m = media.get(a.media), want = clen(a) + g; if (a.type === 'image' || (m && a.in + want * (a.speed || 1) <= m.dur)) { a.out = num(a.in + want * (a.speed || 1)); fixed.push('Closed a gap at ' + fmt(cend(a) - g)); } else issues.push('Gap at ' + fmt(cend(a))); } } }
  if (gaps && !fix) issues.push(gaps + ' gap' + (gaps > 1 ? 's' : '') + ' on the main track (black frames)');
  // clips sound fighting the music
  const music = allClips().some(c => c.type === 'audio' && !(c.volume === 0)), loud = mc.filter(c => c.type === 'video' && (c.volume ?? 1) > .45 && media.get(c.media) && media.get(c.media).hasAudio);
  if (music && loud.length) { if (fix && o.duck !== false) { loud.forEach(c => { c.volume = .2; }); fixed.push('Turned the clips sound down under the music'); } else issues.push(loud.length + ' clips play their own sound under the music'); }
  // titles in the safe area (phones cover the top and bottom of vertical videos)
  const tall = P.h > P.w, top = P.h * (tall ? .1 : .06), bot = P.h * (tall ? .8 : .92);
  allClips().filter(c => c.type === 'text').forEach(c => { const b = R.box(c, c.start + Math.min(.8, clen(c) / 2)); const y0 = b.cy - b.h / 2, y1 = b.cy + b.h / 2; let dy = 0; if (y0 < top) dy = top - y0; else if (y1 > bot) dy = bot - y1; if (Math.abs(dy) > 4) { if (fix) { c.y = num((c.y || 0) + dy); if (c.kf.y) c.kf.y.forEach(q => q.v = num(q.v + dy)); fixed.push('Moved "' + String(c.text.s).slice(0, 20) + '" into the safe area'); } else issues.push('Title "' + String(c.text.s).slice(0, 20) + '" is outside the safe area'); } });
  // exposure: render real frames and pull back glow, looks and brightness until highlights hold
  const times = sampleTimes(o.quick ? 8 : 14); let fr = await grabFrames(times, 160), tries = 0;
  const blown = F => F.filter(f => f.clip > .08), worst = F => Math.max(0, ...F.map(f => f.clip));
  while (fix && tries < 3 && (blown(fr).length > Math.max(1, fr.length * .15) || worst(fr) > .22)) {
    tries++; const bad = blown(fr).map(f => f.t);
    allClips().forEach(c => { const hit = c.type === 'effect' || bad.some(t => t >= c.start && t < cend(c)); if (!hit) return;
      c.fx.forEach(f => { const ks = GLOWFX[f.id]; if (ks) ks.forEach(key => { if (typeof f.p[key] === 'number') f.p[key] = num(f.p[key] * .55); }); });
      if (c.look && c.look !== 'none') c.lookAmt = num((c.lookAmt ?? 1) * .8);
      if (c.color && (c.color.brightness ?? 100) > 100) c.color.brightness = 100; });
    const gl = allClips().find(c => c.type === 'effect' && c.auto && c.name === 'Grade'); if (gl && tries >= 2) { gl.color = gl.color || {}; gl.color.brightness = Math.max(88, (gl.color.brightness ?? 100) - 5); }
    fr = await grabFrames(times, 160);
  }
  if (tries) fixed.push('Brought back blown-out highlights');
  if (blown(fr).length > Math.max(1, fr.length * .15)) issues.push('Some shots are still very bright (' + Math.round(worst(fr) * 100) + '% of the frame is pure white)');
  const crushed = fr.filter(f => f.crush > .5 && f.mean < .12); if (crushed.length > fr.length * .3) issues.push(crushed.length + ' shots are very dark');
  // pacing and sync
  const beats = P.markers.filter(m => m.k === 'beat').map(m => m.t), grid = beats.flatMap((b, i) => i + 1 < beats.length ? [b, (b + beats[i + 1]) / 2] : [b]), cuts = mc.slice(1).map(c => c.start), onBeat = beats.length ? cuts.filter(t => grid.some(b => Math.abs(b - t) < .07)).length : 0;
  const lens = mc.map(clen), avg = lens.reduce((a, b) => a + b, 0) / lens.length, longest = Math.max(...lens), uniq = new Set(mc.map(c => c.media + ':' + Math.round(c.in))).size;
  if (longest > 6 && avg < 3) issues.push('One shot holds ' + longest.toFixed(1) + ' s, much longer than the rest');
  const summary = `${mc.length} shots (${uniq} different moments), ${avg.toFixed(2)} s average, ${beats.length ? Math.round(onBeat / Math.max(1, cuts.length) * 100) + '% of cuts on the beat' : 'no beat markers'}, highlights ${worst(fr) > .22 ? 'too hot' : 'safe'}${fixed.length ? ', ' + fixed.length + ' fixes' : ''}.`;
  if (fix && !o.quick) { coreSafe(); commit(); } seek(T); requestDraw();
  return {summary, issues, fixed, frames:fr.map(f => ({t:f.t, white:f.clip, black:f.crush, light:f.mean}))};
}
// frames of the finished edit for the AI to look at
async function editSheet() {
  const mc = mainTrack().clips.filter(c => c.type !== 'audio'); if (!mc.length) return null;
  const ts = sampleTimes(12), fr = await grabFrames(ts, 220, true); seek(T);
  const tall = P.h > P.w, cols = tall ? 6 : 4, cw = tall ? 120 : 200, ch = Math.round(cw * P.h / P.w), lh = 16, rows = Math.ceil(fr.length / cols), c2 = document.createElement('canvas'); c2.width = cols * cw; c2.height = rows * (ch + lh); const g = c2.getContext('2d');
  g.fillStyle = '#101010'; g.fillRect(0, 0, c2.width, c2.height); g.font = '11px Arial, sans-serif';
  for (let i = 0; i < fr.length; i++) { const x = (i % cols) * cw, y = Math.floor(i / cols) * (ch + lh), im = await loadImg(fr[i].url), c = mc.find(q => fr[i].t >= q.start && fr[i].t < cend(q));
    g.fillStyle = '#fff'; g.fillText(fmt(fr[i].t) + (c ? ' ' + c.id : ''), x + 3, y + 12); if (im) g.drawImage(im, x, y + lh, cw - 2, ch); }
  return await new Promise(res => c2.toBlob(res, 'image/jpeg', .8));
}

/* ---------- buddy helper ---------- */
const IDEAS = ['Try Twitch or Starglow on this clip for a hit on the beat.', 'Open the Graph Editor (Shift+F3) and press F9 for smooth Easy Ease moves.', 'Set any effect to Follow bass and it pulses with your music.', 'Speed tab: Ramp to the beat makes a velocity edit in one click.', 'Color tab: Shot match copies the color of another clip.', 'Animation tab: add Wiggle or Follow the music to position and scale.'];
DT.buddyHelp = () => {
  if (!P || $('#ed').hidden) return null;
  const ask = ['Ask the AI', () => openAI()], clips = allClips(), c = sel && find(sel);
  if (!clips.length) return {text:'Drop your clips and a song here, or press Ctrl+I. Then ask me to edit it for you.', acts:[['Import', () => $('#mediaIn').click()], ask]};
  if (clips.some(x => x.type === 'audio') && !P.markers.some(m => m.k === 'beat')) return {text:'Your song has no beat markers yet. Detect them so cuts and effects hit on time.', acts:[['Detect beats', () => detectBeats()], ask]};
  if (c && VIS(c)) return {text:IDEAS[Math.floor(Math.random() * IDEAS.length)], acts:[['Graph Editor', () => setGraph(true)], ask]};
  return {text:D.TIPS[Math.floor(Math.random() * D.TIPS.length)], acts:[ask]};
};

/* ---------- DeTrim AI: the tools it can use ---------- */
let aiTurns = [], aiLog = [], aiBusy = null, aiBefore = null;
const aiStatus = txt => { if (!txt) return; const e = [...aiLog].reverse().find(x => x.role === 'tool' && x.state === 'run'); if (e) { e.text = txt; aiRefresh(); } };
const r2 = v => Math.round(v * 100) / 100;
const toolErr = m => { throw new Error(m); };
const clipOr = id => { const c = find(String(id ?? '')); if (!c) toolErr('No clip with id ' + id + '. Call get_project to see clip ids.'); if (locked(c)) toolErr('That clip is on a locked track.'); return c; };
const has = v => v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && isNaN(v));
const EASEMAP = Object.fromEntries(D.EASES.map(e => [e.id, e.e]));
const DRIVEMAP = {steady:0, beats:1, 'on beats':1, pulse:2, flicker:3, 'ramp up':4, ramp_up:4, 'ramp down':5, ramp_down:5, hit:6, 'hit at start':6, volume:7, 'follow volume':7, bass:8, 'follow bass':8, mids:9, 'follow mids':9, highs:10, 'follow highs':10};
const AIBLEND = {normal:'source-over', add:'lighter', screen:'screen', multiply:'multiply', overlay:'overlay', 'soft-light':'soft-light', softlight:'soft-light', difference:'difference', darken:'darken', lighten:'lighten', 'hard-light':'hard-light', exclusion:'exclusion', dodge:'color-dodge', burn:'color-burn'};
const PROPMAP = {x:'x', y:'y', scale:'scale', rotation:'rot', rot:'rot', opacity:'opacity'};
function projSummary() {
  return {duration:r2(dur()), size:P.w + 'x' + P.h, fps:P.fps, bpm:P.markers.some(m => m.k === 'beat') ? lastBpm : null, playhead:r2(T), selected_clip:sel,
    beats:P.markers.filter(m => m.k === 'beat').slice(0, 120).map(m => r2(m.t)),
    media:P.media.map(x => { const m = media.get(x.id); return {id:x.id, name:x.name, kind:x.kind, seconds:m ? r2(m.dur) : null, sound:m ? !!m.hasAudio : null}; }),
    tracks:P.tracks.map(t => ({id:t.id, name:tname(t), main:t.id === P.main || undefined, locked:t.lock || undefined, clips:t.clips.slice().sort((a, b) => a.start - b.start).map(c => {
      const o = {id:c.id, type:c.type, start:r2(c.start), end:r2(cend(c))}; if (c.media) o.media = c.media; if (c.type === 'text') o.text = String(c.text.s).slice(0, 60); if (c.type === 'shape') o.shape = c.shape.kind;
      if (c.fx.length) o.effects = c.fx.map(f => f.id); if (c.look && c.look !== 'none') o.filter = c.look; if (c.tin.type !== 'none') o.in = c.tin.type; if (c.tout.type !== 'none') o.out = c.tout.type;
      if (c.speed !== 1) o.speed = r2(c.speed); if (c.curve) o.speed_ramp = true; if (c.scale !== 1) o.scale = r2(c.scale); if (c.x || c.y) o.pos = [r2(c.x), r2(c.y)];
      const kk = Object.keys(c.kf || {}).filter(k => c.kf[k].length); if (kk.length) o.keyframed = kk; return o; })}))};
}
function placeNew(c, trackId, len) { let t = trackId ? tr(String(trackId)) : null; if (trackId && !t) toolErr('No track ' + trackId); if (!t) t = overTrack(c.start, len); t.clips.push(c); return placeOrLift(c, t); }
function setLen(c, d) { d = Math.max(.1, +d); const m = c.media && media.get(c.media); if (m && (c.type === 'video' || c.type === 'audio')) c.out = Math.min(m.dur, c.in + d * c.speed); else c.out = c.in + d * c.speed; }
function fxParams(id, p) { const d = fxDef(id), o = {}; if (!p || typeof p !== 'object') return o; for (const k in p) { const q = d.p.find(x => x.k === k); if (!q) continue; if (k === 'drive' && typeof p[k] === 'string') { o.drive = DRIVEMAP[p[k].toLowerCase()] ?? 0; continue; } o[k] = q.t === 'color' ? String(p[k]) : q.t === 'toggle' ? (p[k] ? 1 : 0) : clamp(+p[k], q.min ?? -1e9, q.max ?? 1e9); } return o; }
const findStyle = (arr, v) => { if (typeof v === 'number') return arr[v] ? v : -1; const s = String(v || '').toLowerCase(); let i = arr.findIndex(x => x.n.toLowerCase() === s); if (i < 0) i = arr.findIndex(x => x.n.toLowerCase().includes(s)); return i; };
const AI_TOOLS = [
  {name:'auto_edit', description:'Builds a complete, finished edit in one go and replaces the main track: watches every video (real camera cuts, motion, light, faces), maps the song (beats, bars, loud parts, drops), starts the song so the drop lands early, cuts different shots on the beat with pacing that follows the energy, reframes 16:9 footage for 9:16 around the subject, adds zoom punches or push-ins, speed ramps, slow motion, shakes, flashes and RGB hits only on the music hits, transitions between parts, a subtle grade, a hook title in the safe area, mutes clip sound under the music, then checks the frames and fixes blown highlights. Styles: ' + Object.entries(STYLES).map(([k, v]) => k + ' (' + v.about + ')').join('; ') + '.', inputSchema:{type:'object', properties:{style:{type:'string', enum:Object.keys(STYLES)}, length:{type:'number', description:'seconds; default by style (15 to 30)'}, intensity:{type:'number', description:'0 subtle to 1 insane, default 0.6'}, pace:{type:'string', enum:['slow', 'normal', 'fast'], description:'how often it cuts compared to the style'}, variation:{type:'number', description:'any number; a new number gives a different version with other shots'}, media_ids:{type:'array', items:{type:'string'}, description:'which videos or photos to use, default all'}, song_id:{type:'string'}, hook:{type:'string', description:'short title at the start, 2 to 5 words, in the user language'}, from_start:{type:'boolean', description:'use the song from its start instead of placing the drop early'}, keep_sound:{type:'number', description:'0 to 1 volume of the clips own sound under the music; default 0 (vlog 0.35)'}, reframe:{type:'boolean', description:'default true'}}, required:['style']},
    execute:async a => { const r = await autoEdit({style:a.style, length:a.length, intensity:a.intensity, pace:a.pace, seed:has(a.variation) ? Math.round(+a.variation * 7919) + 1 : 1 + Math.floor(Math.random() * 1e6), media:a.media_ids, song:a.song_id, hook:a.hook, from_start:a.from_start, reframe:a.reframe}, (f, txt) => aiStatus(txt));
      if (has(a.keep_sound)) mainTrack().clips.forEach(c => { if (c.type === 'video') c.volume = clamp(+a.keep_sound, 0, 1); });
      return Object.assign(r, {main_track:mainTrack().clips.slice().sort((x, y) => x.start - y.start).map(c => { const sh = shotOf(c); return {id:c.id, media:c.media, shot:c.media && sh >= 0 ? c.media + ':' + sh : undefined, start:r2(c.start), end:r2(cend(c)), source_from:r2(c.in), speed:c.speed !== 1 ? r2(c.speed) : undefined, ramp:c.curve ? true : undefined, in:c.tin.type !== 'none' ? c.tin.type : undefined}; })}); }},
  {name:'analyze_footage', description:'Lists the shots of a video (between its camera cuts), best first: shot id, start, end, motion, light, faces, where the subject is, whether the edit already uses it. Use with replace_shot.', inputSchema:{type:'object', properties:{media_id:{type:'string'}}, required:['media_id']},
    execute:async a => { const m = media.get(String(a.media_id)); if (!m) toolErr('Unknown media id'); if (m.kind !== 'video') return {kind:m.kind, seconds:r2(m.dur || 0)}; await waitAna([m], 60000); const A = m.ana; if (!A || !A.shots) toolErr('Could not read this video.');
      const S = STYLES[P.autoStyle] || STYLES.casual, used = new Set(mainTrack().clips.filter(c => c.media === m.id).map(shotOf));
      const list = A.shots.map((s, i) => ({i, s, sc:shotBase(Object.assign({}, s), S)})).sort((x, y) => y.sc - x.sc).slice(0, 24);
      return {media_id:m.id, seconds:r2(m.dur), shots:A.shots.length, camera_cuts:A.scenes.slice(0, 60), best_shots:list.map(({i, s}) => ({shot_id:m.id + ':' + i, start:r2(s.t0), end:r2(s.t1), motion:s.motion > .55 ? 'high' : s.motion > .22 ? 'medium' : 'calm', light:s.bright < .15 ? 'dark' : s.bright > .82 ? 'bright' : 'good', faces:s.skin > .08 ? 'likely' : 'no', subject_x:r2(s.fx), text_card:s.card > .3 || undefined, used:used.has(i) || undefined}))}; }},
  {name:'replace_shot', description:'Swaps the footage of a main-track clip for another shot and keeps its timing, effects and transitions. Give shot_id from analyze_footage, or leave it out to take the best unused shot.', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, shot_id:{type:'string'}}, required:['clip_id']},
    execute:a => { const c = clipOr(a.clip_id); if (c.type !== 'video' && c.type !== 'image') toolErr('Only video or photo clips.'); const r = replaceShot(c, a.shot_id); if (!r) toolErr('No other shot available.'); return r; }},
  {name:'review_edit', description:'Watches the edit like a picky editor: renders frames and reports repeats, gaps, clip sound under the music, titles outside the safe area, blown-out or crushed frames, pacing and beat sync. Changes nothing. Call it after building or changing an edit.', inputSchema:{type:'object', properties:{}}, execute:async () => polishEdit({fix:false})},
  {name:'polish_edit', description:'Fixes what review_edit finds: swaps repeated shots, closes gaps, turns clip sound down under the music, moves titles into the safe area, pulls back glow and looks until highlights hold.', inputSchema:{type:'object', properties:{}}, execute:async () => polishEdit({fix:true})},
  {name:'reframe', description:'Centers the subject of a clip (or every main-track clip) when the footage shape differs from the project, for example 16:9 into 9:16.', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, all:{type:'boolean'}}},
    execute:a => { const list = a.all || !has(a.clip_id) ? mainTrack().clips : [clipOr(a.clip_id)]; let n = 0; list.forEach(c => { if (reframe(c, media.get(c.media))) n++; }); return {reframed:n}; }},
  {name:'get_project', description:'Returns the whole project: size, duration, beat times, imported media (ids), and every track top to bottom with its clips (ids, start/end seconds, effects, filters). Call it first.', inputSchema:{type:'object', properties:{}}, execute:() => projSummary()},
  {name:'find_effects', description:'Search the ' + D.FX.length + ' built-in effects by words or category. Returns ids, what they do, and their parameters (key=default, range). Use before add_effect when you need parameter names.', inputSchema:{type:'object', properties:{query:{type:'string'}, category:{type:'string', enum:D.FX_CATS}}},
    execute:a => { const q = String(a.query || '').toLowerCase(), words = q.split(/\s+/).filter(Boolean); return D.FX.filter(f => (!a.category || f.cat === a.category) && words.every(w => (f.id + ' ' + f.n + ' ' + f.d + ' ' + f.cat).toLowerCase().includes(w))).slice(0, 20).map(f => ({id:f.id, name:f.n, category:f.cat, pro:!!f.pro, about:f.d, params:f.p.filter(x => !x.t || x.t !== 'color' || true).map(x => x.k + '=' + x.d + (x.t === 'color' ? ' (color)' : x.t === 'sel' ? ' (' + x.o.map(o => o[0] + ':' + o[1]).join(', ') + ')' : x.t === 'toggle' ? ' (0/1)' : ` (${x.min}..${x.max})`)).join('; ')})); }},
  {name:'add_clip', description:'Puts an imported media file on the timeline. Without track_id videos and photos go on the main track (after the last clip, or at start), songs on an audio track. Returns the new clip id.', inputSchema:{type:'object', properties:{media_id:{type:'string'}, start:{type:'number', description:'seconds'}, track_id:{type:'string'}, trim_start:{type:'number', description:'seconds into the source file to start from'}, duration:{type:'number', description:'seconds on the timeline'}}, required:['media_id']},
    execute:a => { const m = media.get(String(a.media_id)); if (!m) toolErr('Unknown media id. Use the ids from get_project.'); addClip(m.id, has(a.track_id) ? String(a.track_id) : null, has(a.start) ? +a.start : null, true); const c = find(sel);
      if (has(a.trim_start) && m.kind !== 'image') c.in = clamp(+a.trim_start, 0, Math.max(0, m.dur - .1)); if (has(a.duration)) setLen(c, a.duration); else if (has(a.trim_start)) c.out = m.dur; resolveOverlap(c); return {clip_id:c.id, track_id:trackOf(c).id, start:r2(c.start), end:r2(cend(c))}; }},
  {name:'update_clip', description:'Changes a clip: timing (start, duration, trim_start), track, position x/y (pixels from center), scale (1 = 100%), rotation (degrees), opacity (0-1), blend (normal, add, screen, multiply, overlay, soft-light, difference...), speed, volume, speed_curve (const, montage, hero, bullet, velocity, flashin, flashout, jump, beat_ramp, none).', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, start:{type:'number'}, duration:{type:'number'}, trim_start:{type:'number'}, track_id:{type:'string'}, x:{type:'number'}, y:{type:'number'}, scale:{type:'number'}, rotation:{type:'number'}, opacity:{type:'number'}, blend:{type:'string'}, speed:{type:'number'}, volume:{type:'number'}, speed_curve:{type:'string'}, fit:{type:'string', enum:['cover','contain']}}, required:['clip_id']},
    execute:a => { const c = clipOr(a.clip_id), m = c.media && media.get(c.media);
      if (has(a.speed)) c.speed = clamp(+a.speed, .1, 8); if (has(a.trim_start) && m && m.kind !== 'image') { const d = clen(c); c.in = clamp(+a.trim_start, 0, m.dur - .1); setLen(c, d); }
      if (has(a.duration)) setLen(c, a.duration); if (has(a.start)) c.start = Math.max(0, +a.start);
      if (has(a.x)) c.x = +a.x; if (has(a.y)) c.y = +a.y; if (has(a.scale)) c.scale = clamp(+a.scale, -10, 20); if (has(a.rotation)) c.rot = +a.rotation; if (has(a.opacity)) c.opacity = clamp(+a.opacity, 0, 1);
      if (has(a.blend)) c.blend = AIBLEND[String(a.blend).toLowerCase()] || c.blend; if (has(a.volume)) c.volume = clamp(+a.volume, 0, 2); if (a.fit) c.fit = a.fit === 'contain' ? 'contain' : 'cover';
      if (has(a.speed_curve)) { const id = String(a.speed_curve); if (id === 'none' || id === 'const') c.curve = null; else if (id === 'beat_ramp') { if (!beatRamp(c)) toolErr('No beat markers inside this clip. Use music detect_beats first.'); } else { const cu = D.CURVES.find(x => x.id === id); if (!cu) toolErr('Unknown speed_curve'); c.curve = cu.v.slice(); } }
      if (has(a.track_id)) { const t = tr(String(a.track_id)); if (!t) toolErr('No track ' + a.track_id); const o = trackOf(c); o.clips.splice(o.clips.indexOf(c), 1); t.clips.push(c); placeOrLift(c, t); } else resolveOverlap(c);
      return {clip_id:c.id, track_id:trackOf(c).id, start:r2(c.start), end:r2(cend(c))}; }},
  {name:'cut_clip', description:'split a clip at a project time (seconds), delete it (the main track closes the gap), or duplicate it right after itself.', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, action:{type:'string', enum:['split','delete','duplicate']}, time:{type:'number'}}, required:['clip_id', 'action']},
    execute:a => { const c = clipOr(a.clip_id), t = trackOf(c);
      if (a.action === 'split') { const c2 = splitAt(c, +a.time); if (!c2) toolErr('Time must be inside the clip, not at its edge.'); return {left:c.id, right:c2.id}; }
      if (a.action === 'delete') { const len = clen(c), end = cend(c); t.clips.splice(t.clips.indexOf(c), 1); if (t.id === P.main) t.clips.forEach(o => { if (o.start >= end - 1e-3) o.start -= len; }); if (sel === c.id) sel = null; return 'deleted'; }
      const c2 = JSON.parse(JSON.stringify(c)); c2.id = uid(); c2.start = cend(c); t.clips.push(c2); resolveOverlap(c2); return {clip_id:c2.id, start:r2(c2.start)}; }},
  {name:'add_text', description:'Adds a text layer. style is a text style name (' + D.TEXTS.map(t => t.n).join(', ') + '). y is pixels from center (positive is down). anim_in: ' + D.TEXT_ANIMS.map(x => x[0]).join(', ') + '. anim_out: ' + D.TEXT_OUTS.map(x => x[0]).join(', ') + '. Fonts: ' + D.FONTS.join(', ') + '.', inputSchema:{type:'object', properties:{text:{type:'string'}, start:{type:'number'}, duration:{type:'number'}, style:{type:'string'}, x:{type:'number'}, y:{type:'number'}, size:{type:'number'}, color:{type:'string'}, font:{type:'string'}, anim_in:{type:'string'}, anim_out:{type:'string'}, track_id:{type:'string'}}, required:['text']},
    execute:a => { const i = has(a.style) ? findStyle(D.TEXTS, a.style) : 0, pr = D.TEXTS[Math.max(0, i)], d = has(a.duration) ? Math.max(.2, +a.duration) : 2.5, c = newClip('text', null, d);
      c.text = tmk(D.TEXT_DEFAULT, pr.t, {s:String(a.text).slice(0, 400)}); if (has(a.size)) c.text.size = clamp(+a.size, 8, 600); if (has(a.color)) c.text.color = String(a.color); if (has(a.font) && D.FONTS.includes(a.font)) c.text.font = a.font;
      if (has(a.anim_in) && D.TEXT_ANIMS.some(x => x[0] === a.anim_in)) c.text.anim = a.anim_in; if (has(a.anim_out) && D.TEXT_OUTS.some(x => x[0] === a.anim_out)) c.text.animOut = a.anim_out;
      c.start = Math.max(0, has(a.start) ? +a.start : T); if (has(a.x)) c.x = +a.x; if (has(a.y)) c.y = +a.y; placeNew(c, a.track_id, d); sel = c.id; return {clip_id:c.id, track_id:trackOf(c).id}; }},
  {name:'add_shape', description:'Adds a shape layer: ' + D.SHAPES.map(s => s.n).join(', ') + '.', inputSchema:{type:'object', properties:{shape:{type:'string'}, start:{type:'number'}, duration:{type:'number'}, color:{type:'string'}, color2:{type:'string'}, x:{type:'number'}, y:{type:'number'}, scale:{type:'number'}, width:{type:'number'}, height:{type:'number'}, text:{type:'string'}}, required:['shape']},
    execute:a => { const i = findStyle(D.SHAPES, a.shape); if (i < 0) toolErr('Unknown shape'); const d = has(a.duration) ? +a.duration : 3, c = newClip('shape', null, d); c.shape = Object.assign({}, D.SHAPE_DEFAULT, D.SHAPES[i].s);
      ['color', 'color2', 'text'].forEach(k => { if (has(a[k])) c.shape[k] = String(a[k]); }); if (has(a.width)) c.shape.w = +a.width; if (has(a.height)) c.shape.h = +a.height; if (has(a.x)) c.x = +a.x; if (has(a.y)) c.y = +a.y; if (has(a.scale)) c.scale = +a.scale;
      c.start = Math.max(0, has(a.start) ? +a.start : T); const full = ['fill', 'gradient', 'radial', 'stripes'].includes(c.shape.kind); placeNew(c, full ? insertTrack(idx(mainTrack()) + 1, 46).id : null, d); return {clip_id:c.id}; }},
  {name:'add_effect', description:'Adds an effect by id. With clip_id it goes on that clip only. Without clip_id it makes an effect layer that changes everything below it from start for duration seconds. animate makes the main value move: steady, beats, pulse, flicker, ramp up, ramp down, hit, follow bass, follow mids, follow highs, follow volume.', inputSchema:{type:'object', properties:{effect_id:{type:'string'}, clip_id:{type:'string'}, params:{type:'object'}, animate:{type:'string'}, start:{type:'number'}, duration:{type:'number'}}, required:['effect_id']},
    execute:a => { const id = String(a.effect_id), d = fxDef(id); if (!d) toolErr('Unknown effect id. Use find_effects.'); const p = Object.assign(U.fxDefaults(id), fxParams(id, a.params)); if (has(a.animate) && d.main) p.drive = DRIVEMAP[String(a.animate).toLowerCase()] ?? +a.animate ?? 0;
      if (has(a.clip_id)) { const c = clipOr(a.clip_id); if (c.type === 'audio') toolErr('Effects go on video, photo, text, shape or effect clips.'); const ex = c.fx.find(f => f.id === id); if (ex) { ex.p = p; ex.off = false; } else c.fx.push({id, p, kf:{}}); return {clip_id:c.id, effects:c.fx.map(f => f.id), pro:!!d.pro}; }
      const start = Math.max(0, has(a.start) ? +a.start : 0), len = has(a.duration) ? Math.max(.1, +a.duration) : Math.max(1, dur() - start || 3), c = newClip('effect', null, len); c.start = start; c.fx.push({id, p, kf:{}}); placeNew(c, null, len); return {clip_id:c.id, layer:true, start:r2(start), end:r2(cend(c)), pro:!!d.pro}; }},
  {name:'edit_effect', description:'Changes or removes an effect on a clip. effect is the effect id or its index in the clip.', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, effect:{type:'string'}, params:{type:'object'}, animate:{type:'string'}, remove:{type:'boolean'}, enabled:{type:'boolean'}}, required:['clip_id', 'effect']},
    execute:a => { const c = clipOr(a.clip_id), i = /^\d+$/.test(String(a.effect)) ? +a.effect : c.fx.findIndex(f => f.id === a.effect), f = c.fx[i]; if (!f) toolErr('That clip has no such effect.');
      if (a.remove) { c.fx.splice(i, 1); return {effects:c.fx.map(x => x.id)}; } Object.assign(f.p, fxParams(f.id, a.params)); if (has(a.animate)) f.p.drive = DRIVEMAP[String(a.animate).toLowerCase()] ?? 0; if (has(a.enabled)) f.off = !a.enabled; return {effect:f.id, params:f.p}; }},
  {name:'apply_style', description:'Applies a preset (stack of effects: ' + D.PRESETS.map(p => p.n).join(', ') + ') and/or a color filter (' + D.LOOKS.map(l => l.id).join(', ') + '). Without clip_id it adds an effect layer over everything.', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, preset:{type:'string'}, filter:{type:'string'}, filter_amount:{type:'number'}, start:{type:'number'}, duration:{type:'number'}}},
    execute:a => { let c = has(a.clip_id) ? clipOr(a.clip_id) : null; if (!c) { const start = Math.max(0, has(a.start) ? +a.start : 0), len = has(a.duration) ? +a.duration : Math.max(1, dur() - start || 3); c = newClip('effect', null, len); c.start = start; placeNew(c, null, len); }
      if (has(a.preset)) { const i = findStyle(D.PRESETS, a.preset); if (i < 0) toolErr('Unknown preset'); D.PRESETS[i].fx.forEach(([id, p]) => addFx(id, p, true, c)); }
      if (has(a.filter)) { const l = D.LOOKS.find(x => x.id === a.filter || x.n.toLowerCase() === String(a.filter).toLowerCase()); if (!l) toolErr('Unknown filter'); if (c.type === 'text' || c.type === 'shape') toolErr('Filters go on video, photo or effect clips.'); c.look = l.id; c.lookAmt = has(a.filter_amount) ? clamp(+a.filter_amount, 0, 1) : 1; }
      return {clip_id:c.id, effects:c.fx.map(f => f.id), filter:c.look}; }},
  {name:'set_transition', description:'Sets the transition at the start (in), end (out) or both of a clip: ' + D.TRANS.map(t => t.id).join(', ') + '. It transitions from whatever is under or before the clip.', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, side:{type:'string', enum:['in', 'out', 'both']}, type:{type:'string'}, duration:{type:'number'}}, required:['clip_id', 'type']},
    execute:a => { const c = clipOr(a.clip_id); if (!trDef(a.type)) toolErr('Unknown transition'); const d = has(a.duration) ? clamp(+a.duration, .05, 3) : .4, side = a.side || 'in'; if (side !== 'out') c.tin = {type:a.type, d}; if (side !== 'in') c.tout = {type:a.type, d}; return 'ok'; }},
  {name:'animate', description:'Keyframes a property of a clip. property: x, y (pixels from center), scale (1 = 100%), rotation (degrees), opacity (0-1), or effect:<effect id or index>:<param>. keyframe time is seconds from the clip start. ease: ' + D.EASES.map(e => e.id).join(', ') + ', hold. expression adds automatic motion on top: wiggle, music (follows the song), beat (pulses on beats), bounce (inertial bounce after keyframes), loop, pingpong, time (keeps moving), with amount, frequency and band (0 volume, 1 bass, 2 mids, 3 highs).', inputSchema:{type:'object', properties:{clip_id:{type:'string'}, property:{type:'string'}, keyframes:{type:'array', items:{type:'object', properties:{time:{type:'number'}, value:{type:'number'}, ease:{type:'string'}}, required:['time', 'value']}}, replace:{type:'boolean'}, expression:{type:'object', properties:{type:{type:'string'}, amount:{type:'number'}, frequency:{type:'number'}, band:{type:'number'}}}}, required:['clip_id', 'property']},
    execute:a => { const c = clipOr(a.clip_id), len = clen(c), prop = String(a.property); let host = c.kf, key = PROPMAP[prop.toLowerCase()];
      if (!key) { const m = /^effect:([^:]+):(.+)$/.exec(prop); if (!m) toolErr('Unknown property'); const i = /^\d+$/.test(m[1]) ? +m[1] : c.fx.findIndex(f => f.id === m[1]), f = c.fx[i]; if (!f) toolErr('No such effect on the clip'); if (!fxDef(f.id).p.some(q => q.k === m[2])) toolErr('No such parameter'); f.kf = f.kf || {}; host = f.kf; key = m[2]; }
      if (Array.isArray(a.keyframes) && a.keyframes.length) { const ks = a.keyframes.map(k => { const e = String(k.ease || 'ease'); const o = {t:num(clamp(+k.time, 0, len)), v:+k.value, e:(EASEMAP[e] || EASEMAP.ease).slice()}; if (e === 'hold') o.h = 1; return o; }).filter(k => isFinite(k.v));
        host[key] = (a.replace === false ? (host[key] || []).concat(ks) : ks).sort((x, y) => x.t - y.t); }
      if (a.expression && host === c.kf) { const x = a.expression, t = String(x.type || 'none'); if (!D.EXPRS.some(e => e[0] === t)) toolErr('Unknown expression type'); c.ex = c.ex || {}; c.ex[key] = {t, a:has(x.amount) ? +x.amount : exDefault(key, t), f:has(x.frequency) ? +x.frequency : 2, b:has(x.band) ? +x.band : 1}; }
      return {property:key, keyframes:(host[key] || []).length, expression:c.ex && c.ex[key] ? c.ex[key].t : 'none'}; }},
  {name:'music', description:'Beat tools. detect_beats finds the beats of the song (needed for beat effects). beat_grid sets beats from a bpm. cut_on_beats splits the main track clips on every Nth beat. beat_ramp makes a clip speed up into every beat (velocity edit).', inputSchema:{type:'object', properties:{action:{type:'string', enum:['detect_beats', 'beat_grid', 'cut_on_beats', 'beat_ramp']}, bpm:{type:'number'}, every:{type:'number'}, clip_id:{type:'string'}}, required:['action']},
    execute:a => { if (a.action === 'detect_beats') { const c = allClips().find(x => x.type === 'audio') || allClips().find(x => x.type === 'video'); if (!c) toolErr('No song or video with sound on the timeline.'); const r = beatsFromClip(c); if (!r) toolErr('The audio is still being read. Try again.'); P.markers = P.markers.filter(m => m.k !== 'beat' || m.t < c.start || m.t > cend(c)); r.beats.forEach(s => P.markers.push({t:c.start + (s - c.in) / c.speed, k:'beat'})); P.markers.sort((x, y) => x.t - y.t); lastBpm = r.bpm; return {beats:r.beats.length, bpm:r.bpm}; }
      if (a.action === 'beat_grid') { const bpm = clamp(+a.bpm || 120, 40, 240), end = Math.max(dur(), 10); P.markers = P.markers.filter(m => m.k !== 'beat'); for (let t = 0; t <= end; t += 60 / bpm) P.markers.push({t:num(t), k:'beat'}); lastBpm = bpm; return {bpm}; }
      if (!P.markers.some(m => m.k === 'beat')) toolErr('No beats yet. Run detect_beats or beat_grid first.');
      if (a.action === 'cut_on_beats') return {cuts:cutOnBeats(Math.max(1, Math.round(+a.every || 1)))};
      const c = clipOr(a.clip_id); if (!beatRamp(c)) toolErr('No beats inside that clip.'); return 'ramped'; }}
];
const exDefault = (k, t) => ({wiggle:{x:40, y:40, scale:.05, rot:3, opacity:.2}, music:{x:60, y:60, scale:.22, rot:6, opacity:-.5}, beat:{x:0, y:-30, scale:.15, rot:4, opacity:-.4}, bounce:{x:.05, y:.05, scale:.05, rot:.05, opacity:.05}, time:{x:120, y:0, scale:.05, rot:90, opacity:0}}[t] || {})[k] ?? 0;
function aiSystem() {
  const fx = D.FX_CATS.map(cat => cat + ': ' + D.FX.filter(f => f.cat === cat).map(f => f.n + ' [' + f.id + ']' + (f.pro ? ' (Pro)' : '')).join(', ')).join('\n');
  const tuts = DT.tutor ? DT.tutor.courses.map(c => c.lessons.map(id => id + ' = ' + DT.tutor.lessons[id].n).join('; ')).join('; ') : '';
  return `You are the DeTrim assistant, a friendly expert video editor who lives inside DeTrim (a video and music editor like After Effects and CapCut, by Novyn). You answer questions: how to do something in DeTrim, how to make an editing style (velocity, AMV, phonk, luxury, cinematic, sad, casual...), which effects and settings to use, how pros edit, export settings, music and beat sync. You do not change the project yourself; you teach the user exactly what to click.

HOW TO ANSWER
- Short and practical. Numbered steps that name the real buttons and tabs below. Say what to search with Ctrl K when useful.
- Give real numbers (seconds, percent, fps, LUFS).
- When an effect fits, add a button with [[fx:id]] (it adds that effect to the selected clip). When a guided lesson fits, add [[tut:id]]. Use only ids listed here.
- Match the user's language. No long intros.

WHERE THINGS ARE IN DETRIM
- Launcher: Home (new project: TikTok 9:16, YouTube 16:9, Square, Instagram 4:5), Projects, Plugins, Shop (marketplace), Accademia (guided lessons), Settings. Video studio and Music studio.
- Video studio, left rail tabs: Media (imported files; hover a card: + adds at the end, Insert at the playhead, Layer on top; hover to scrub), Text, Shapes, Effects (search box, categories, Presets, Favorites), Transitions, Filters (color looks), Audio, Plugins, AI (Auto edit card on top, then this chat).
- Top bar: Ctrl K search (any effect, tool or text style), undo/redo, canvas size (9:16, 16:9, 1:1, 4:5), Project file, Export.
- Right panel (inspector) for the selected clip, tabs: Video/Photo/Transform (position, scale, rotation, opacity, crop, keyframe diamonds), Effects (every effect on the clip, its sliders, Drive: steady, on beats, pulse, follow volume/bass/mids/highs), Animation (keyframes list, expressions like wiggle, beat, music), Speed (speed, curves like Velocity, Ramp to the beat), Color (look strength, brightness, contrast, saturation, temperature, Shot match), Audio (volume, fades). With nothing selected: Detect beats, Effect layer, Import, Add text.
- Timeline: Split (S), Delete, Shift+Delete ripple delete, Duplicate (Ctrl D), Freeze (F), Detach audio, Marker (M), Snap, Ripple, Graph Editor (After Effects style curves, F9 easy ease). Multi-select with Shift or Ctrl click, Ctrl A. I and O set In and Out, Q and W ripple trim to the playhead, Alt drag slips a clip, J K L shuttle, arrows up/down jump between cuts. Drop an effect on empty space above clips to make an effect layer (affects everything below, like an adjustment layer).
- Auto edit (AI tab): styles Casual, Velocity, Hype, Anime AMV, Phonk, Sad, Luxury, Cinematic, Chill, Vlog; intensity slider; pace; hook title; Make it, Another version, Check and fix. It finds shots, cuts on beats, reframes for 9:16, adds accents, grade, title and sound effects.
- Export: MP4 H.264/HEVC/AV1, WebM, WAV, M4A; 720p to 4K free (8K, 120 fps, HEVC, AV1, Master quality on Ultra); range In to Out; loudness -14 LUFS default.
- Music studio: patterns, piano roll, mixer, sends songs to the Video studio.
- Pro compositing (Photo or Video tab of a clip, Pro): Track matte shows the clip only inside the layer on the track above (video inside text: put a bold text on the track above, set Track matte to Shape of the layer above); Motion blur smears fast moves and keyframes like a real camera (Shutter angle 180 is natural).
- Preview quality (under the preview): Auto is sharp on any screen and fullscreen; Full renders the project size, up to 4K.
- Plans: Core free, Pro 6.99 euro a month (Pro effects and transitions, all lessons), Ultra 12.99 (8K, 120 fps, sell in the Shop).

EFFECTS (name [id])
${fx}
Transitions between clips (Transitions tab, click a card with the later clip selected, or drop it on a cut; the badge on the cut opens its settings; the clip before keeps playing while the next comes in): ${D.XTRANS.map(t => t.n + (t.pro ? ' (Pro)' : '')).join(', ')}
Intro and outro animations for one clip (Transitions tab, lower section, or the clip's Animation tab): ${D.TRANS.filter(t => t.id !== 'none').map(t => t.n).join(', ')}
Filters: ${D.LOOKS.map(l => l.n || l.id).join(', ')}
Guided lessons: ${tuts}

STYLE RECIPES (adapt them)
- Velocity: cut every 1 to 2 beats, Speed tab Ramp to the beat or Velocity curve, scale punch 1.12 to 1.0 on cuts, Camera shake on hits (Drive on beats), Zoom blur bursts, light Deep glow, sharpen.
- Anime AMV: cuts on the beat, Twitch and RGB split only on hits, flash on the drop, Anime filter around 35 percent, sharpen, Impact title one word per beat.
- Phonk: half-beat cuts in loud parts, heavy shakes, flashes, cold high-contrast look, vignette, grain.
- Casual: cut every bar, slow push-ins (scale 1.0 to 1.06), soft blur transitions between parts, natural grade, clean title.
- Luxury: slow motion 0.8, push-ins, golden look, Pro-mist, letterbox bars, gold dust, serif title with shine sweep.
- Cinematic: long shots, dips to black between parts, film look, 2.39 letterbox, teal and orange at 35 percent.
- Sad: 0.7 slow motion, long fades, faded cold look, grain, typewriter text.
Golden rules: effects hit on the music instead of staying on, never stack glows (faces go white), keep faces in frame, clip sound off under music, titles inside the safe area, export at -14 LUFS.`;
}
const TOOL_LABEL = {auto_edit:'Built the edit', analyze_footage:'Watched a clip', replace_shot:'Swapped a shot', review_edit:'Watched the edit back', polish_edit:'Polished the edit', reframe:'Reframed', get_project:'Read the project', find_effects:'Looked up effects', add_clip:'Added a clip', update_clip:'Changed a clip', cut_clip:'Cut a clip', add_text:'Added text', add_shape:'Added a shape', add_effect:'Added an effect', edit_effect:'Changed an effect', apply_style:'Applied a style', set_transition:'Set a transition', animate:'Animated', music:'Beat tool'};
function toolLabel(n, a) {
  a = a || {}; const d = a.effect_id && fxDef(a.effect_id);
  if (n === 'add_effect' && d) return 'Added ' + d.n + (a.clip_id ? '' : ' as an effect layer');
  if (n === 'add_text' && a.text) return 'Added text "' + String(a.text).slice(0, 28) + '"';
  if (n === 'apply_style') return 'Applied ' + [a.preset, a.filter].filter(Boolean).join(' and ');
  if (n === 'set_transition') return 'Transition ' + (a.type || '');
  if (n === 'animate') return 'Animated ' + (a.property || '') + (a.expression && a.expression.type ? ' with ' + a.expression.type : '');
  if (n === 'music') return {detect_beats:'Detected the beats', beat_grid:'Set a beat grid', cut_on_beats:'Cut on the beats', beat_ramp:'Ramped speed to the beat'}[a.action] || 'Beat tool';
  if (n === 'cut_clip') return {split:'Split a clip', delete:'Deleted a clip', duplicate:'Duplicated a clip'}[a.action] || 'Cut a clip';
  if (n.startsWith('mcp_')) return 'Used ' + n.slice(4).replace(/_/g, ' ');
  return TOOL_LABEL[n] || n;
}
const AI_SUGG = ['How do I make a velocity edit?', 'Which effects make a good anime AMV?', 'How do I cut perfectly on the beat?', 'How do I do a smooth zoom transition?', 'Best export settings for TikTok?', 'How do keyframes and the Graph Editor work?'];
const loadImg = url => new Promise(res => { if (!url) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
async function contactSheet() {
  const list = P.media.map(x => media.get(x.id)).filter(m => m && (m.kind === 'video' || m.kind === 'image')).slice(0, 10); if (!list.length) return null;
  await waitAna(list.filter(m => m.kind === 'video'), 15000);
  const cols = 8, tw = 128, th = 72, lh = 18, c2 = document.createElement('canvas'); c2.width = cols * tw; c2.height = list.length * (th + lh); const g = c2.getContext('2d'); g.fillStyle = '#101010'; g.fillRect(0, 0, c2.width, c2.height); g.font = '12px Arial, sans-serif';
  for (let r = 0; r < list.length; r++) { const m = list[r], y0 = r * (th + lh); g.fillStyle = '#fff'; g.fillText(`media ${m.id}: ${m.name.slice(0, 40)} (${m.kind}${m.kind === 'video' ? ', ' + num(m.dur) + ' s' : ''})`, 4, y0 + 13);
    const fr = m.kind === 'video' ? ((m.ana && m.ana.frames) || []) : [{t:0, url:m.thumb}], picks = fr.length > cols ? Array.from({length:cols}, (_, k) => fr[Math.floor(k * fr.length / cols)]) : fr;
    for (let k = 0; k < picks.length; k++) { const im = await loadImg(picks[k].url); if (!im) continue; const s2 = Math.max(tw / im.width, th / im.height), w = im.width * s2, h = im.height * s2; g.save(); g.beginPath(); g.rect(k * tw, y0 + lh, tw - 2, th); g.clip(); g.drawImage(im, k * tw + (tw - w) / 2, y0 + lh + (th - h) / 2, w, h); g.restore();
      if (m.kind === 'video') { g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(k * tw, y0 + lh + th - 15, 44, 15); g.fillStyle = '#fff'; g.fillText(num(picks[k].t) + ' s', k * tw + 3, y0 + lh + th - 3); } } }
  return await new Promise(res => c2.toBlob(res, 'image/jpeg', .8));
}
let sheetKey = '', aeStyle = 'casual';
let aeInt = .6, aeSeed = 1, aeLast = null, aeHookV = '', aeLenV = '0', aePaceV = 'normal';
function autoBox() {
  return `<div class="autobox"><div class="abh"><svg class="i"><use href="#scissors"/></svg><div><b>Auto edit</b><small>${esc(STYLES[aeStyle].about)}</small></div></div>
    <div class="chips">${Object.entries(STYLES).map(([k, v]) => `<button data-aes="${k}" aria-pressed="${k === aeStyle}">${v.n}</button>`).join('')}</div>
    <label class="aeint"><span>Subtle</span><input type="range" id="aeInt" min="0" max="1" step=".05" value="${aeInt}" aria-label="Intensity"><span>Insane</span></label>
    <div class="inrow"><select class="sel2" id="aeLen" aria-label="Length" data-v="${aeLenV}"><option value="0">Style length</option><option value="10">10 seconds</option><option value="15">15 seconds</option><option value="20">20 seconds</option><option value="30">30 seconds</option><option value="60">60 seconds</option><option value="song">Whole song</option></select><select class="sel2" id="aePace" aria-label="Cutting pace" data-v="${aePaceV}"><option value="normal">Normal pace</option><option value="slow">Fewer cuts</option><option value="fast">More cuts</option></select></div>
    <div class="inrow"><input class="inp" id="aeHook" placeholder="Hook title, optional" aria-label="Hook title" value="${esc(aeHookV)}"><button class="btn pri sm" data-act="autoedit">Make it</button></div>
    ${aeLast ? `<div class="inrow"><button class="btn sm" data-act="autoagain"><svg class="i"><use href="#refresh"/></svg>Another version</button><button class="btn sm" data-act="autopolish"><svg class="i"><use href="#spark"/></svg>Check and fix</button></div><p class="aerep" id="aeRep">${esc(aeLast)}</p>` : ''}</div>`;
}
async function runAuto(again) {
  const lenV = aeLenV = $('#aeLen') ? $('#aeLen').value : aeLenV, hook = (aeHookV = $('#aeHook') ? $('#aeHook').value : aeHookV).trim(), pace = aePaceV = $('#aePace') ? $('#aePace').value : aePaceV;
  const song = P.media.map(x => media.get(x.id)).find(m => m && m.kind === 'audio' && !/^SFX /.test(m.name)); if (again) aeSeed++;
  try { const r = await autoEdit({style:aeStyle, length:lenV === 'song' ? (song ? song.dur : 0) : +lenV, hook, intensity:aeInt, pace, seed:aeSeed}, (f, txt) => toast(txt + ' ' + Math.round(f * 100) + '%', 4000));
    aeLast = `${r.length} s ${r.style}${r.bpm ? ' at ' + r.bpm + ' BPM' : ''}${r.reframed ? ', ' + r.reframed + ' shots reframed for the frame' : ''}. ${r.checks || ''}`;
    toast(`Built a ${r.length} s ${r.style} edit. Ctrl+Z undoes it.`, 5000); if (libTab === 'ai') aiRefresh();
    DT.buddySay && DT.buddySay('Your edit is ready. Press play!', [['Play', () => { if (!playing) play(); }]], 6000);
  } catch (e) { toast(e.message || 'Auto edit failed.'); }
}
async function runPolish() { try { toast('Watching your edit…', 3000); const r = await polishEdit({fix:true}); aeLast = r.summary + (r.fixed.length ? ' Fixed: ' + r.fixed.join('; ') + '.' : ' Nothing to fix.') + (r.issues.length ? ' Still: ' + r.issues.join('; ') + '.' : ''); if (libTab === 'ai') aiRefresh(); toast(r.fixed.length ? r.fixed.length + ' fixes made.' : 'Looks clean.', 4000); } catch (e) { toast(e.message || 'Could not check the edit.'); } }
function openAI() { libTab = 'ai'; renderLib(); setTimeout(() => { const i = $('#aiIn'); if (i) i.focus(); }, 30); }
function aiPane() {
  const prov = DT.ai && DT.ai.current();
  let h = `<div class="aipane"><div class="aihd"><span class="aiorb${aiBusy ? ' on' : ''}"></span><div><b>DeTrim assistant</b><small>${prov ? esc(prov.n) : 'Not connected'}</small></div><button class="lnk" data-act="aisettings">Settings</button></div><div class="ailog" id="aiLog">` + autoBox();
  if (!prov) h += `<p class="k">${DT.ai && DT.ai.desktop ? 'Pick a free AI in Settings, AI (Gemini, Groq, OpenRouter and more) and paste its free key. Then ask anything about editing.' : 'The assistant is not available in this view. Use the desktop app with a free AI key.'}</p>`;
  else if (!aiLog.length) h += `<div class="aiempty"><p>Ask me anything: how to do something in DeTrim, how to make a style, which effects and settings to use.</p><div class="aisugg">${AI_SUGG.map(s => `<button data-aisugg="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
  h += aiLogHtml() + `</div>`;
  if (prov) h += `<form class="aiform" id="aiForm"><textarea id="aiIn" rows="3" placeholder="Ask how to do anything…" aria-label="Ask the assistant"></textarea><div class="row">${aiLog.length ? '<button type="button" class="btn xs" id="aiClear">New chat</button>' : ''}<span class="sp"></span><button type="button" class="btn xs" id="aiStop" ${aiBusy ? '' : 'hidden'}>Stop</button><button class="btn pri xs" id="aiSend" ${aiBusy ? 'disabled' : ''}><svg class="i"><use href="#spark"/></svg>Ask</button></div></form>`;
  return h + '</div>';
}
function mdLite(t) {
  const fxBtn = id => { const f = D.FX.find(x => x.id === id); return f ? `<button class="btn xs aiact" data-aifx="${f.id}"><svg class="i"><use href="#spark"/></svg>Add ${esc(f.n)}</button>` : ''; };
  const tutBtn = id => { const l = DT.tutor && DT.tutor.lessons[id]; return l ? `<button class="btn xs aiact" data-tut="${id}"><svg class="i"><use href="#cap"/></svg>Lesson: ${esc(l.n)}</button>` : ''; };
  const inl = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[\[fx:([a-z0-9]+)\]\]/g, (m, id) => fxBtn(id)).replace(/\[\[tut:([a-z0-9]+)\]\]/g, (m, id) => tutBtn(id));
  let h = '', list = null;
  String(t).split('\n').forEach(line => { const ol = line.match(/^\s*\d+[.)]\s+(.*)/), ul = line.match(/^\s*[-*•]\s+(.*)/);
    if (ol || ul) { const tag = ol ? 'ol' : 'ul'; if (list !== tag) { if (list) h += `</${list}>`; h += `<${tag}>`; list = tag; } h += `<li>${inl((ol || ul)[1])}</li>`; return; }
    if (list) { h += `</${list}>`; list = null; } const hd = line.match(/^#+\s+(.*)/); if (hd) h += `<p><b>${inl(hd[1])}</b></p>`; else if (line.trim()) h += `<p>${inl(line)}</p>`; });
  return h + (list ? `</${list}>` : '');
}
function aiLogHtml() { return aiLog.map(m => m.role === 'user' ? `<div class="aim u">${esc(m.text)}</div>` : m.role === 'tool' ? `<div class="aim t ${m.state || ''}"><svg class="i"><use href="#${m.state === 'error' ? 'x' : m.state === 'run' ? 'spark' : 'check'}"/></svg>${esc(m.text)}</div>` : m.role === 'err' ? `<div class="aim e">${esc(m.text)}</div>` : `<div class="aim a md">${m.text ? mdLite(m.text) : '<span class="dots"><i></i><i></i><i></i></span>'}</div>`).join(''); }
function aiRefresh() { if (libTab !== 'ai') return; const L = $('#aiLog'); if (!L) return; const keep = $('#aiIn') ? $('#aiIn').value : ''; $('#libpane').innerHTML = aiPane(); if ($('#aiIn')) $('#aiIn').value = keep; aiBind(); const L2 = $('#aiLog'); if (L2 && aiLog.length) L2.scrollTop = L2.scrollHeight; }
function aiBind() {
  const f = $('#aiForm'); if (f) { f.onsubmit = e => { e.preventDefault(); aiSend($('#aiIn').value); }; $('#aiIn').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); aiSend($('#aiIn').value); } e.stopPropagation(); }; }
  const s = $('#aiStop'); if (s) s.onclick = () => aiBusy && aiBusy.abort();
  const cl = $('#aiClear'); if (cl) cl.onclick = () => { aiLog.length = 0; aiTurns.length = 0; aiRefresh(); };
  $$('[data-aifx]').forEach(b => b.onclick = () => { const c = selVisual(); if (!c) { toast('Select a clip first, then press the button again.'); return; } pushHist(); addFx(b.dataset.aifx, null, false, c); commit(); toast(fxDef(b.dataset.aifx).n + ' added to the selected clip.'); });
  $$('[data-aisugg]').forEach(b => b.onclick = () => aiSend(b.dataset.aisugg));
  $$('[data-aes]').forEach(b => b.onclick = () => { aeStyle = b.dataset.aes; $$('[data-aes]').forEach(x => x.setAttribute('aria-pressed', x === b)); const sm = $('.autobox .abh small'); if (sm) sm.textContent = STYLES[aeStyle].about; });
  const ai2 = $('#aeInt'); if (ai2) ai2.oninput = () => { aeInt = +ai2.value; };
  [['#aeLen', v => aeLenV = v], ['#aePace', v => aePaceV = v]].forEach(([id, f]) => { const e = $(id); if (e) { e.value = e.dataset.v || e.value; e.onchange = () => f(e.value); } });
  const hk = $('#aeHook'); if (hk) hk.oninput = () => { aeHookV = hk.value; };
  const L = $('#aiLog'); if (L && aiLog.length) L.scrollTop = L.scrollHeight;
}
async function aiSend(text) {
  text = String(text || '').trim(); if (!text || aiBusy) return; if (!DT.ai || !DT.ai.current()) { toast('Pick an AI in Settings first.'); return; }
  aiLog.push({role:'user', text}); aiTurns.push({role:'user', content:text}); const msg = {role:'ai', text:''}; aiLog.push(msg);
  aiBusy = new AbortController(); document.body.classList.add('aiwork'); aiRefresh(); if ($('#aiIn')) $('#aiIn').value = '';
  const c = sel && find(sel), ctx = `(The user has ${P.media.length} files imported, ${mainTrack().clips.length} clips on the main track${c ? ', and a ' + c.type + ' clip selected' + (c.fx.length ? ' with ' + c.fx.map(f => f.id).join(', ') : '') : ', nothing selected'}. Canvas ${P.w}x${P.h}. Plan: ${st.plan}.)\n\n`;
  const turns = aiTurns.slice(-12).map((t, i, arr) => i === arr.length - 1 ? {role:'user', content:ctx + t.content} : t);
  while (turns.length && turns[0].role !== 'user') turns.shift();
  try {
    const out = await DT.ai.run({system:aiSystem(), turns, tools:[], signal:aiBusy.signal,
      onText:t => { msg.text = t; const L = $('#aiLog'); if (L && L.lastElementChild) { L.lastElementChild.innerHTML = mdLite(t); L.scrollTop = L.scrollHeight; } }});
    msg.text = (out || msg.text || '').trim() || 'I did not get an answer. Try again.'; aiTurns.push({role:'assistant', content:msg.text});
  } catch (e) {
    if (msg.text === '') aiLog.splice(aiLog.indexOf(msg), 1); if (e.name !== 'AbortError' && e.code !== 'cancelled') aiLog.push({role:'err', text:e.message || 'Something went wrong.'}); else aiLog.push({role:'tool', text:'Stopped', state:'done'});
  }
  aiBusy = null; document.body.classList.remove('aiwork'); aiRefresh();
}

DT.tplThumbs = tplThumbs;
setTimeout(() => tplThumbs(), 50); setTimeout(() => tplThumbs(true), 1800);
DT.ed = {save:() => P ? saveProject() : null, open, fromTemplate, openAI, addAudioBlob, newProject:asp => open(null, true, asp), importNow:() => $('#mediaIn').click(), stop:() => { if (P) stopPlay(); }, proj:() => P, sel:() => sel ? find(sel) : null, libTab:() => libTab, itab:() => itab, time:() => T, isPlaying:() => playing, deselect:() => { sel = null; msel.clear(); renderTimeline(); renderInsp(); }, setLib:k => { libTab = k; renderLib(); }, addMedia:(blob, name, kind) => registerMedia(blob, name, kind, null, true), media:() => media, auto:(o) => autoEdit(o), polish:(o) => polishEdit(o), sheet:() => editSheet(), refreshLib:() => { if (P) { renderLib(); renderInsp(); requestDraw(); } }, seek:t => seek(t), commit:() => commit(), useCard:(k, v, w, tg) => useCard(k, v, w, tg)};
})();
