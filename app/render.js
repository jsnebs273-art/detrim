/* DeTrim 0.4: compositor. Draws a project frame with the GPU engine. */
(() => {
const DT = window.DT, D = DT.data;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clen = c => Math.max(.01, (c.out - c.in) / (c.speed || 1));
const cend = c => c.start + clen(c);
const fxDef = id => D.FX.find(f => f.id === id);
const trDef = id => D.TRANS.find(t => t.id === id) || D.TRANS[0];
const xtDef = id => (D.XTRANS || []).find(t => t.id === id);
/* transitions between clips: clip B carries tx = {type, d} and blends with the clip that ends where B starts, on the same track */
function txPairs(clips) {
  const out = [];
  for (const b of clips) {
    if (!b.tx || !xtDef(b.tx.type) || b.type === 'audio' || b.type === 'effect') continue;
    const a = clips.find(x => x !== b && x.type !== 'audio' && x.type !== 'effect' && Math.abs(cend(x) - b.start) < .05);
    if (!a) continue;
    const d = Math.max(.05, Math.min(+b.tx.d || .5, clen(a), clen(b))), h = d / 2;
    out.push({a, b, d, t0:b.start - h, t1:b.start + h, def:xtDef(b.tx.type)});
  }
  return out;
}
/* how far a clip plays before its start and after its end because of a transition */
function txExt(c, clips) { let pre = 0, post = 0; for (const q of txPairs(clips)) { if (q.b === c) pre = q.d / 2; if (q.a === c) post = q.d / 2; } return {pre, post}; }
/* source time that may run past the trimmed ends, into the media's spare frames */
function srcAtX(c, local, dur) {
  const len = clen(c), sp = c.speed || 1;
  if (local >= 0 && local <= len) return srcAt(c, local);
  const t = local < 0 ? c.in + local * sp : c.out + (local - len) * sp;
  return Math.max(0, Math.min((dur || 1e9) - .04, t));
}
const lookDef = id => D.LOOKS.find(l => l.id === id) || D.LOOKS[0];
function fxDefaults(id) { const d = fxDef(id), o = {}; if (d) d.p.forEach(q => o[q.k] = q.d); return o; }
function curveVal(cu, u) {
  const n = cu.length - 1, x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i;
  const p0 = cu[Math.max(0, i - 1)], p1 = cu[i], p2 = cu[i + 1], p3 = cu[Math.min(n, i + 2)];
  const v = .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  return Math.max(.05, v);
}
const cumCache = new Map();
function cumTable(cu) {
  const key = cu.join(','); let t = cumCache.get(key); if (t) return t;
  const N = 400; t = new Float32Array(N + 1); let s = 0; for (let i = 1; i <= N; i++) { s += curveVal(cu, (i - .5) / N); t[i] = s; } for (let i = 0; i <= N; i++) t[i] /= s;
  cumCache.set(key, t); return t;
}
function srcAt(c, local) {
  const len = clen(c); local = clamp(local, 0, len);
  if (!c.curve) return c.in + local * (c.speed || 1);
  const t = cumTable(c.curve), N = t.length - 1, x = local / len * N, i = Math.min(N - 1, Math.floor(x)), f = x - i;
  return c.in + (c.out - c.in) * (t[i] + (t[i + 1] - t[i]) * f);
}
function rateAt(c, local) {
  if (!c.curve) return c.speed || 1;
  const t = cumTable(c.curve); let s = 0; for (let i = 0; i < 40; i++) s += curveVal(c.curve, (i + .5) / 40); const mean = s / 40;
  return (c.speed || 1) * curveVal(c.curve, local / clen(c)) / mean;
}
function bez(e, x) {
  if (!e || (e[0] === 0 && e[1] === 0 && e[2] === 1 && e[3] === 1)) return x;
  const [x1, y1, x2, y2] = e, cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let t = x; for (let i = 0; i < 8; i++) { const xt = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(xt) < 1e-5 || !d) break; t -= xt / d; }
  t = clamp(t, 0, 1); return ((ay * t + by) * t + cy) * t;
}
function interp(ks, local, def) {
  if (!ks || !ks.length) return def;
  if (local <= ks[0].t) return ks[0].v; const L = ks[ks.length - 1]; if (local >= L.t) return L.v;
  for (let i = 0; i < ks.length - 1; i++) { const a = ks[i], b = ks[i + 1]; if (local >= a.t && local <= b.t) { if (a.h) return local >= b.t ? b.v : a.v; const u = (local - a.t) / Math.max(1e-6, b.t - a.t); return a.v + (b.v - a.v) * bez(a.e, u); } }
  return def;
}
function expr(c, k, v, local) {
  const x = c.ex && c.ex[k]; if (!x || !x.t || x.t === 'none' || x.off) return v; const a = +x.a || 0, f = +x.f || 1;
  switch (x.t) {
    case 'wiggle': return v + a * nz(local * f, seedOf(c.id + k) * 10 + 1);
    case 'loop': case 'pingpong': { const ks = c.kf && c.kf[k]; if (!ks || ks.length < 2) return v; const t0 = ks[0].t, t1 = ks[ks.length - 1].t, d = t1 - t0; if (local <= t1 || d <= 0) return v; const n = Math.floor((local - t0) / d); let u = local - t0 - n * d; if (x.t === 'pingpong' && n % 2) u = d - u; return interp(ks, t0 + u, c[k]); }
    case 'bounce': { const ks = c.kf && c.kf[k]; if (!ks || ks.length < 2) return v; let i = -1; for (let j = 0; j < ks.length; j++) if (ks[j].t <= local) i = j; if (i < 1) return v; const kt = ks[i].t, dt = local - kt; if (dt <= 0) return v;
      const e = .004, vel = (interp(ks, kt - e, c[k]) - interp(ks, kt - 2 * e, c[k])) / e; return v + vel * (a || .05) * Math.sin((f || 3) * dt * 2 * Math.PI) / Math.exp(6 * dt); }
    case 'music': return v + a * (DT.music ? DT.music(c.start + local, +x.b || 0) : 0);
    case 'beat': return v + a * (DT.music ? DT.music(c.start + local, 4) : 0);
    case 'time': return v + a * local;
  }
  return v;
}
const val = (c, k, local) => expr(c, k, interp(c.kf && c.kf[k], local, c[k]), local);
const pv = (f, k, local) => interp(f.kf && f.kf[k], local, f.p[k]);
function lastBeat(P, t) { let lo = 0, hi = P.markers.length - 1, r = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (P.markers[m].t <= t + 1e-4) { r = P.markers[m].t; lo = m + 1; } else hi = m - 1; } return r; }
function beatEnv(P, t, decay) { const b = lastBeat(P, t); return b == null ? 0 : Math.exp(-(t - b) * decay); }
function h1(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
function nz(x, s) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (h1(i + s * 57.3) * (1 - u) + h1(i + 1 + s * 57.3) * u) * 2 - 1; }
function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
const seedOf = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h / 9973; };
function drive(P, f, local, T, len) {
  const d = +f.p.drive || 0, r = +(f.p.rate ?? 2);
  // with no beat markers or no song yet, beat and music effects follow a steady 120 BPM pulse so they still move
  const beats = P && P.markers && P.markers.some(m => m.k === 'beat'), tempo = () => { const bps = (P && P.bpm || 120) / 60; return Math.exp(-((T * bps) % 1) / bps * r); };
  switch (d) {
    case 1: return beats ? beatEnv(P, T, r) : tempo();
    case 2: return .5 + .5 * Math.sin(T * r * .25 * Math.PI * 2);
    case 3: return h1(Math.floor(T * r * 2) + 3.1) > .45 ? 1 : .15;
    case 4: return clamp(local / len, 0, 1);
    case 5: return 1 - clamp(local / len, 0, 1);
    case 6: return Math.exp(-local * r);
    case 7: case 8: case 9: case 10: { const hasSound = P && P.tracks && P.tracks.some(t => !t.mute && t.clips.some(c => c.type === 'audio' || c.type === 'video')); return DT.music && hasSound ? Math.min(1, DT.music(T, d - 7) * (r > 0 ? r / 2 : 1)) : tempo(); }
    default: return 1;
  }
}
const easeOut = q => 1 - Math.pow(1 - q, 3), easeIn = q => q * q * q;
const backOut = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const bounceOut = x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + .75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + .9375; return n * (x -= 2.625 / d) * x + .984375; };
DT.fxu = {clamp, clen, cend, fxDef, trDef, xtDef, txPairs, txExt, srcAtX, lookDef, fxDefaults, curveVal, cumTable, srcAt, rateAt, bez, val, pv, interp, expr, lastBeat, beatEnv, nz, rng, drive, seedOf};

/* ---------- text and shapes drawn on 2D canvases ---------- */
const MC = document.createElement('canvas').getContext('2d');
const loadingFonts = new Set(), loadedFonts = new Set();
function wantFont(t, cb) {
  const key = t.weight + ' ' + t.font; if (loadedFonts.has(key) || !document.fonts) return;
  if (!DT.textFontsReady && DT.loadTextFonts) { DT.loadTextFonts(); return; }
  if (document.fonts.check(`${t.weight} 20px "${t.font}"`)) { loadedFonts.add(key); return; }
  if (loadingFonts.has(key)) return; loadingFonts.add(key);
  document.fonts.load(`${t.weight} 40px "${t.font}"`).then(() => { loadedFonts.add(key); cb && cb(); }).catch(() => {});
}
const fontStr = (t, size) => `${t.italic ? 'italic ' : ''}${t.weight || 700} ${size}px "${t.font}", Manrope, sans-serif`;
function textLines(t) { return String(t.upper ? (t.s || '').toUpperCase() : (t.s || '')).split('\n'); }
function measureText(t) {
  const lines = textLines(t); MC.font = fontStr(t, t.size); const ls = t.ls || 0;
  let w = 0; lines.forEach(l => { w = Math.max(w, MC.measureText(l).width + ls * Math.max(0, [...l].length - 1)); });
  const h = lines.length * t.size * (t.lh || 1.1); const pad = t.bg ? t.size * .3 : 0;
  return {w: Math.max(4, w + pad * 2), h: Math.max(4, h + pad * 2), lines, pad};
}
// keep text inside the frame: wrap long lines on words, shrink only if one word is still too wide
const fitCache = new Map();
function fitText(t, maxW) {
  if (!t || t.wrap === false || !(maxW > 40)) return t;
  const key = JSON.stringify(t) + '|' + Math.round(maxW); const hit = fitCache.get(key); if (hit) return hit;
  MC.font = fontStr(t, t.size); const ls = t.ls || 0, pad = t.bg ? t.size * .6 : 0, room = maxW - pad - (t.sw || 0) * 2;
  const wOf = l => MC.measureText(l).width + ls * Math.max(0, [...l].length - 1);
  let changed = false; const out = [];
  textLines(t).forEach(line => {
    if (wOf(line) <= room) { out.push(line); return; }
    const words = line.split(/\s+/).filter(Boolean); let cur = '';
    words.forEach(w => { const nx = cur ? cur + ' ' + w : w; if (cur && wOf(nx) > room) { out.push(cur); cur = w; changed = true; } else cur = nx; });
    if (cur) out.push(cur);
  });
  let size = t.size; const widest = Math.max(...out.map(wOf)); if (widest > room) { size = Math.max(8, Math.floor(t.size * room / widest)); changed = true; }
  const r = changed ? Object.assign({}, t, {s:out.join('\n'), upper:false, size}) : t;
  if (fitCache.size > 300) fitCache.clear(); fitCache.set(key, r); return r;
}
const PER_IN = ['type','rise','bounce','wave','drop','charpop','flipchar','slidechar','scatter','scramble','elastic','wordpop','zoomchar','cursor','cascade','blurchar'];
const PER_OUT = ['fadechars','dropout','scatterout','typeback','riseout'];
const PER_LOOP = ['wave','jitter','rainbow','floatchars','neonchars','scramblel'];
const elasticOut = x => x === 0 || x === 1 ? x : Math.pow(2, -10 * x) * Math.sin((x * 10 - .75) * 2.0944) + 1;
const SCR = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@$';
function letterState(t, local, len) {
  const i = PER_IN.includes(t.anim) ? t.anim : null, o = PER_OUT.includes(t.animOut) ? t.animOut : null, l = PER_LOOP.includes(t.loop) ? t.loop : (t.anim === 'wave' ? 'wave' : null);
  if (!i && !o && !l) return null;
  return {i, o, l, t:local, len};
}
// per character state: alpha, offsets, scale, rotation, replacement character and colour
function charFx(L, t, ci, total, wi, ch) {
  const r = {a:1, dx:0, dy:0, sc:1, sy:1, rot:0, ch, col:null};
  const S = t.size, tt = L.t, st = t.stagger ?? .035;
  if (L.i) {
    const p = m => clamp((tt - ci * st) / m, 0, 1);
    switch (L.i) {
      case 'type': r.a = ci < Math.floor(tt / .05) ? 1 : 0; break;
      case 'cursor': r.a = ci < Math.floor(tt / .06) ? 1 : 0; break;
      case 'rise': { const q = p(.4); r.a = clamp(q * 2, 0, 1); r.dy = (1 - easeOut(q)) * S * .7; break; }
      case 'bounce': { const q = p(.4); r.a = clamp(q * 2, 0, 1); r.dy = (1 - backOut(q)) * S * .7; r.sc = .6 + .4 * backOut(q); break; }
      case 'drop': { const q = p(.5); r.a = clamp(q * 3, 0, 1); r.dy = -(1 - elasticOut(q)) * S * 1.4; break; }
      case 'charpop': { const q = p(.35); r.a = clamp(q * 3, 0, 1); r.sc = Math.max(.01, backOut(q)); break; }
      case 'flipchar': { const q = p(.4); r.a = clamp(q * 2, 0, 1); r.sy = Math.max(.01, easeOut(q)); break; }
      case 'slidechar': { const q = p(.4); r.a = q; r.dx = -(1 - easeOut(q)) * S * 1.2; break; }
      case 'scatter': { const q = clamp((tt - h1(ci + 3) * .3) / .6, 0, 1), e = 1 - easeOut(q); r.a = clamp(q * 2, 0, 1); r.dx = (h1(ci * 7.1) - .5) * S * 6 * e; r.dy = (h1(ci * 3.3) - .5) * S * 5 * e; r.rot = (h1(ci) - .5) * 4 * e; r.sc = 1 + e; break; }
      case 'scramble': { const done = tt > ci * .045 + .25; if (!done && ch.trim()) r.ch = SCR[Math.floor(h1(ci + Math.floor(tt * 24)) * SCR.length)]; r.a = tt > ci * .02 ? 1 : 0; break; }
      case 'elastic': { const q = p(.7); r.a = clamp(q * 3, 0, 1); r.sc = Math.max(.01, elasticOut(q)); break; }
      case 'wordpop': { const q = clamp((tt - wi * .12) / .3, 0, 1); r.a = clamp(q * 3, 0, 1); r.sc = Math.max(.01, backOut(q)); break; }
      case 'zoomchar': { const q = p(.35); r.a = q; r.sc = 1 + (1 - easeOut(q)) * 3; break; }
      case 'cascade': { const q = p(.45); r.a = q; r.dy = (1 - easeOut(q)) * S * .5; r.rot = (1 - easeOut(q)) * -.6; break; }
      case 'blurchar': { const q = p(.5); r.a = easeOut(q); r.sc = 1 + (1 - q) * .3; r.dx = (1 - q) * S * .1 * (h1(ci) - .5); break; }
    }
  }
  if (L.o) {
    const rem = L.len - tt, d = .45 + total * .02;
    if (rem < d) {
      const q = m => clamp(((d - rem) - (total - 1 - ci) * .02) / m, 0, 1);
      switch (L.o) {
        case 'fadechars': r.a *= 1 - q(.3); break;
        case 'dropout': { const k = q(.4); r.a *= 1 - k; r.dy += easeIn(k) * S * 1.5; r.rot += k * .8; break; }
        case 'scatterout': { const k = clamp((d - rem) / .5, 0, 1), e = easeIn(k); r.a *= 1 - k; r.dx += (h1(ci * 7.1) - .5) * S * 6 * e; r.dy += (h1(ci * 3.3) - .5) * S * 5 * e; r.rot += (h1(ci) - .5) * 4 * e; break; }
        case 'typeback': r.a *= ci < total - Math.floor((d - rem) / .03) ? 1 : 0; break;
        case 'riseout': { const k = q(.35); r.a *= 1 - k; r.dy -= easeIn(k) * S * .8; break; }
      }
    }
  }
  if (L.l) switch (L.l) {
    case 'wave': r.dy += Math.sin(tt * 6 + ci * .55) * S * .12; break;
    case 'jitter': r.dx += (h1(ci + Math.floor(tt * 14)) - .5) * S * .06; r.dy += (h1(ci * 2.7 + Math.floor(tt * 14)) - .5) * S * .06; break;
    case 'rainbow': r.col = `hsl(${(ci * 28 + tt * 160) % 360} 95% 62%)`; break;
    case 'floatchars': r.dy += Math.sin(tt * 2.4 + ci * .9) * S * .08; r.rot += Math.sin(tt * 1.7 + ci) * .06; break;
    case 'neonchars': r.a *= h1(ci * 5 + Math.floor(tt * 12)) > .08 ? 1 : .25; break;
    case 'scramblel': if (ch.trim() && h1(ci + Math.floor(tt * 8)) > .9) r.ch = SCR[Math.floor(h1(ci + tt) * SCR.length)]; break;
  }
  return r;
}
// a gradient laid over the whole text block, at any angle; x0 and y0 move it into the current drawing space
function blockGrad(g, spec, base, W, H, x0, y0) {
  const cols = [base, spec.c2 || '#ff8fa3']; if (spec.c3) cols.push(spec.c3);
  let gr;
  if (spec.type === 'radial') { const r = Math.hypot(W, H) / 2 * (spec.spread || 1); gr = g.createRadialGradient(W / 2 - x0, H / 2 - y0, 0, W / 2 - x0, H / 2 - y0, Math.max(1, r)); }
  else { const a = (spec.angle ?? 90) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), L = (Math.abs(dx) * W + Math.abs(dy) * H) / 2 * (spec.spread || 1), cx = W / 2 + (spec.shift || 0) * W * dx, cy = H / 2 + (spec.shift || 0) * H * dy; gr = g.createLinearGradient(cx - dx * L - x0, cy - dy * L - y0, cx + dx * L - x0, cy + dy * L - y0); }
  const mid = spec.mid ?? .5;
  if (cols.length === 3) { gr.addColorStop(0, cols[0]); gr.addColorStop(clamp(mid, .01, .99), cols[1]); gr.addColorStop(1, cols[2]); }
  else { gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[1]); }
  return gr;
}
function rgbaHex(h, a) { const c = (h || '#000000').replace('#', ''); const v = c.length === 3 ? c.split('').map(x => parseInt(x + x, 16)) : [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); return `rgba(${v[0] || 0},${v[1] || 0},${v[2] || 0},${a})`; }
function mixHex(a, b, k) { const p = h => { const c = (h || '#000').replace('#', ''); return c.length === 3 ? c.split('').map(x => parseInt(x + x, 16)) : [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) || 0); }; const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`; }
function drawText(cv, t, scale, local, len) {
  const M = measureText(t), ex = t.extrude || 0, shD = t.shadow ? (t.shDist ?? t.shadow / 3) : 0;
  const pad = (t.sw || 0) + (t.sw2 || 0) + (t.glow || 0) * .8 + (t.shadow || 0) + shD + ex + t.size * .25, s = Math.min(scale, 4096 / (M.w + pad * 2), 4096 / (M.h + pad * 2));
  const W = Math.ceil((M.w + pad * 2) * s), H = Math.ceil((M.h + pad * 2) * s);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(s, 0, 0, s, pad * s, pad * s);
  if (t.bg) { g.save(); g.globalAlpha = t.bga ?? .8; g.fillStyle = t.bgGrad && t.bgGrad.on ? blockGrad(g, t.bgGrad, t.bg, M.w, M.h, 0, 0) : t.bg; const r = t.size * (t.bgr ?? .2); g.beginPath(); g.roundRect ? g.roundRect(0, 0, M.w, M.h, r) : g.rect(0, 0, M.w, M.h); g.fill(); g.restore(); }
  g.font = fontStr(t, t.size); g.textBaseline = 'middle'; g.lineJoin = 'round'; g.miterLimit = 2;
  const ls = t.ls || 0, lh = t.size * (t.lh || 1.1), L = letterState(t, local, len);
  const shA = (t.shAngle ?? 90) * Math.PI / 180, exA = (t.exAngle ?? 45) * Math.PI / 180;
  const grad = t.grad && t.grad.on, sgrad = t.strokeGrad && t.strokeGrad.on;
  let ci = 0; const total = M.lines.reduce((a, l) => a + [...l].length, 0);
  const passes = [];
  M.lines.forEach((line, li) => {
    const chars = [...line], lw = g.measureText(line).width + ls * Math.max(0, chars.length - 1);
    let x = M.pad + (t.align === 'left' ? 0 : t.align === 'right' ? (M.w - M.pad * 2 - lw) : (M.w - M.pad * 2 - lw) / 2);
    const y = M.pad + lh * (li + .5);
    if (!L && ls === 0) { passes.push({str:line, x, y, a:1, sc:1, sy:1, rot:0, col:null}); ci += chars.length; return; }
    let wi = 0;
    chars.forEach(ch => {
      const cw = g.measureText(ch).width; if (ch === ' ') wi++;
      const f = L ? charFx(L, t, ci, total, wi, ch) : {a:1, dx:0, dy:0, sc:1, sy:1, rot:0, ch, col:null};
      if (f.a > 0) passes.push({str:f.ch, x:x + f.dx + cw / 2, y:y + f.dy, a:f.a, sc:f.sc, sy:f.sy, rot:f.rot, col:f.col, center:true, cw});
      x += cw + ls; ci++;
    });
    if (L && L.i === 'cursor') { const n = Math.floor(L.t / .06); if (n <= total && Math.floor(L.t * 2.2) % 2 === 0) passes.push({str:'|', x:x + 2, y, a:1, sc:1, sy:1, rot:0, col:null}); }
  });
  const each = (fn) => passes.forEach(p => { g.save(); g.globalAlpha = p.a; g.translate(p.x, p.y); if (p.rot) g.rotate(p.rot); if (p.sc !== 1 || p.sy !== 1) g.scale(p.sc, p.sc * p.sy); if (p.center) g.translate(-p.cw / 2, 0); fn(p); g.restore(); });
  const fillOf = p => p.col || (grad ? blockGrad(g, t.grad, t.color, M.w, M.h, p.x - (p.center ? p.cw / 2 : 0), p.y) : t.color);
  // 3D depth: copies pushed back along an angle, shaded from one colour to another
  if (ex > 0) {
    const steps = Math.min(60, Math.ceil(ex)), c1 = t.exColor || '#3a1020', c2 = t.exColor2 || c1;
    for (let k = steps; k >= 1; k--) { const off = ex * k / steps, col = mixHex(c1, c2, k / steps); each(p => { g.fillStyle = col; g.fillText(p.str, Math.cos(exA) * off, Math.sin(exA) * off); if (t.sw) { g.strokeStyle = col; g.lineWidth = t.sw * 2; g.strokeText(p.str, Math.cos(exA) * off, Math.sin(exA) * off); } }); }
  }
  // drop shadow with its own colour, angle and distance
  if (t.shadow) each(p => { g.shadowColor = rgbaHex(t.shColor || '#000000', t.shOpacity ?? .6); g.shadowBlur = t.shadow * s; g.shadowOffsetX = Math.cos(shA) * shD * s; g.shadowOffsetY = Math.sin(shA) * shD * s; if (t.hollow) { g.strokeStyle = fillOf(p); g.lineWidth = Math.max(2, t.sw || t.size * .04); g.strokeText(p.str, 0, 0); } else { g.fillStyle = fillOf(p); g.fillText(p.str, 0, 0); } });
  // second, outer outline
  if (t.sw2) each(p => { g.strokeStyle = t.stroke2 || '#ffffff'; g.lineWidth = (t.sw + t.sw2) * 2; g.strokeText(p.str, 0, 0); });
  // glow
  if (t.glow) each(p => { g.shadowColor = t.glowColor || '#fff'; g.shadowBlur = t.glow * s; g.fillStyle = p.col || t.glowColor || t.color; g.globalAlpha *= .9; g.fillText(p.str, 0, 0); if (t.glow2) { g.shadowColor = t.glow2; g.shadowBlur = t.glow * 2 * s; g.fillText(p.str, 0, 0); } });
  if (t.sw && !t.hollow) each(p => { g.strokeStyle = sgrad ? blockGrad(g, t.strokeGrad, t.stroke || '#000', M.w, M.h, p.x - (p.center ? p.cw / 2 : 0), p.y) : (t.stroke || '#000'); g.lineWidth = t.sw * 2; g.strokeText(p.str, 0, 0); });
  if (t.hollow) each(p => { g.strokeStyle = fillOf(p); g.lineWidth = Math.max(2, t.sw || t.size * .04); g.strokeText(p.str, 0, 0); });
  else each(p => { g.fillStyle = fillOf(p); g.fillText(p.str, 0, 0); });
  // lighting: a soft light from one side and shade on the other, kept inside what is drawn
  if (t.light && t.light.on) {
    const a = (t.light.angle ?? 270) * Math.PI / 180, amt = t.light.amt ?? .5, dx = Math.cos(a), dy = Math.sin(a), Lr = (Math.abs(dx) * M.w + Math.abs(dy) * M.h) / 2;
    const gr = g.createLinearGradient(M.w / 2 + dx * Lr, M.h / 2 + dy * Lr, M.w / 2 - dx * Lr, M.h / 2 - dy * Lr);
    gr.addColorStop(0, rgbaHex(t.light.color || '#ffffff', .85 * amt)); gr.addColorStop(.45, rgbaHex(t.light.color || '#ffffff', 0)); gr.addColorStop(1, `rgba(0,0,0,${.55 * amt})`);
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(-pad, -pad, M.w + pad * 2, M.h + pad * 2); g.restore();
  }
  return {w:M.w, h:M.h, pad, s, W, H};
}
const P2C = new Map();
function shapeP2(kind, w, h) { // outline shapes from the library, as a path at this size
  const d = DT.data.SHAPE_PATHS && DT.data.SHAPE_PATHS[kind]; if (!d) return null;
  const key = kind + '|' + w + '|' + h; let p = P2C.get(key); if (p) return p;
  if (P2C.size > 200) P2C.clear();
  p = new Path2D(); p.addPath(new Path2D(d[1]), new DOMMatrix().scale(w / 100, h / 100)); p.rule = d[2] ? 'evenodd' : 'nonzero'; P2C.set(key, p); return p;
}
function shapePath(g, kind, w, h, r) {
  g.beginPath();
  if (kind === 'circle') g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (kind === 'arrow') { const hh = h * .32; g.moveTo(0, h / 2 - hh / 2); g.lineTo(w * .62, h / 2 - hh / 2); g.lineTo(w * .62, 0); g.lineTo(w, h / 2); g.lineTo(w * .62, h); g.lineTo(w * .62, h / 2 + hh / 2); g.lineTo(0, h / 2 + hh / 2); g.closePath(); }
  else if (kind === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? .4 : 1; g.lineTo(w / 2 + Math.cos(a) * w / 2 * rr, h / 2 + Math.sin(a) * h / 2 * rr); } g.closePath(); }
  else if (kind === 'heart') { g.moveTo(w / 2, h * .95); g.bezierCurveTo(-w * .15, h * .5, w * .15, -h * .15, w / 2, h * .25); g.bezierCurveTo(w * .85, -h * .15, w * 1.15, h * .5, w / 2, h * .95); g.closePath(); }
  else if (kind === 'bubble') { const bh = h * .78, rr = Math.min(w, bh) * .2; g.roundRect ? g.roundRect(0, 0, w, bh, rr) : g.rect(0, 0, w, bh); g.moveTo(w * .2, bh - 1); g.lineTo(w * .16, h); g.lineTo(w * .36, bh - 1); }
  else { g.roundRect ? g.roundRect(0, 0, w, h, Math.min(r || 0, w / 2, h / 2)) : g.rect(0, 0, w, h); }
}
function drawShape(cv, s, scale, prog, CW, CH) {
  const full = ['fill','gradient','frame','radial','stripes'].includes(s.kind), w = full ? CW : s.w, h = full ? CH : s.h, pad = (s.sw || 0) + 2;
  const k = Math.min(scale, 4096 / (w + pad * 2), 4096 / (h + pad * 2)), W = Math.ceil((w + pad * 2) * k), H = Math.ceil((h + pad * 2) * k);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, pad * k, pad * k);
  if (s.kind === 'fill') { g.fillStyle = s.color; g.fillRect(0, 0, w, h); }
  else if (s.kind === 'gradient') { const gr = g.createLinearGradient(0, 0, w * .3, h); gr.addColorStop(0, s.color); gr.addColorStop(1, s.color2 || '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  else if (s.kind === 'frame') { g.strokeStyle = s.color; g.lineWidth = (s.sw || 24) * 2; g.strokeRect(0, 0, w, h); }
  else if (s.kind === 'radial') { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2); gr.addColorStop(0, s.color); gr.addColorStop(1, s.color2 || '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  else if (s.kind === 'stripes') { g.fillStyle = s.color2 || '#111'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 4); g.fillStyle = s.color; const st = Math.max(20, (s.sw || 60)), R = Math.hypot(w, h); for (let x = -R; x < R; x += st * 2) g.fillRect(x, -R, st, R * 2); g.restore(); }
  else if (s.kind === 'progress') { g.fillStyle = s.color2 || 'rgba(255,255,255,.25)'; shapePath(g, 'rect', w, h, s.radius); g.fill(); g.save(); g.beginPath(); g.rect(0, 0, w * clamp(prog, 0, 1), h); g.clip(); g.fillStyle = s.color; shapePath(g, 'rect', w, h, s.radius); g.fill(); g.restore(); }
  else {
    const p2 = shapeP2(s.kind, w, h);
    if (!p2) shapePath(g, s.kind === 'button' ? 'rect' : s.kind, w, h, s.radius);
    if (s.grad && s.color2) { const a = (s.ga || 0) * Math.PI / 180, dx = Math.cos(a) * w / 2, dy = Math.sin(a) * h / 2, gr = g.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy); gr.addColorStop(0, s.color); gr.addColorStop(1, s.color2); g.fillStyle = gr; } else g.fillStyle = s.color;
    if (s.shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = Math.min(w, h) * .08; g.shadowOffsetY = Math.min(w, h) * .04; }
    if (p2) g.fill(p2, p2.rule); else g.fill();
    g.shadowColor = 'transparent';
    if (s.sw) { g.strokeStyle = s.stroke || '#000'; g.lineWidth = s.sw; g.lineJoin = 'round'; if (p2) g.stroke(p2); else g.stroke(); }
    if (s.text) { const th = s.kind === 'bubble' ? h * .78 : ['ovalbubble','callout','thought'].includes(s.kind) ? h * .72 : h; g.fillStyle = s.tcolor || '#fff'; let fs = Math.round(th * .36); g.font = `800 ${fs}px Montserrat, sans-serif`; const mw = g.measureText(s.text).width; if (mw > w * .72) { fs = Math.floor(fs * w * .72 / mw); g.font = `800 ${fs}px Montserrat, sans-serif`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.text, w / 2, th / 2); }
  }
  return {w, h, pad, k};
}

/* ---------- renderer ---------- */
DT.makeRenderer = function (env) {
  const G = env.gl || DT.makeGL();
  if (!G) return null;
  const canvases = new Map(), holds = new Map(), echoes = new Map(), subs = new Map();
  let lastT = -1;
  const P = () => env.P();
  // parenting: a linked clip moves, scales and turns with the clip it follows
  let ids = new Map();
  const byId = id => { let c = ids.get(id); if (!c) { ids = new Map(); P().tracks.forEach(t => t.clips.forEach(x => ids.set(x.id, x))); c = ids.get(id); } return c; };
  function world(c, local, depth = 0) {
    let x = val(c, 'x', local), y = val(c, 'y', local), s = val(c, 'scale', local), r = val(c, 'rot', local);
    const pc = c.link && depth < 8 ? byId(c.link) : null;
    if (pc && pc !== c) { const W = world(pc, clamp(c.start + local - pc.start, 0, clen(pc)), depth + 1), a = W.r * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), nx = x * W.s, ny = y * W.s; x = W.x + nx * cs - ny * sn; y = W.y + nx * sn + ny * cs; s *= W.s; r += W.r; }
    return {x, y, s, r};
  }
  const wv = (c, k, local) => c.link ? world(c, local)[k === 'scale' ? 's' : k === 'rot' ? 'r' : k] : val(c, k, local);
  function gradeOf(c) {
    const col = c.color || {}, L = c.look && c.look !== 'none' ? lookDef(c.look) : null;
    const cc = [(col.brightness ?? 100) / 100, (col.contrast ?? 100) / 100, (col.saturate ?? 100) / 100, (col.temp || 0) / 100, col.hue || 0, (col.fade || 0) / 100, (col.sepia || 0) / 100, (col.grayscale || 0) / 100, (col.invert || 0) / 100, 0];
    const dflt = cc[0] === 1 && cc[1] === 1 && cc[2] === 1 && !cc[3] && !cc[4] && !cc[5] && !cc[6] && !cc[7] && !cc[8];
    if (dflt && !L) return null;
    if (L && (L.t || L.f)) { const am = c.lookAmt ?? 1; cc[3] += (L.t || 0) * am; cc[5] += (L.f || 0) * am; }
    const g = L ? L.g : [1,1,1,0,0,0], tint = L && L.tint;
    return {cc:new Float32Array(cc), lk:new Float32Array([g[0], g[1], g[2], g[3], g[4], g[5], tint ? tint[2] : 0]), lkm:tint ? tint[1] : 0, lka:L ? (c.lookAmt ?? 1) : 0, lkc:new Float32Array(tint ? G.hex3(tint[0]) : [1,1,1])};
  }
  function textAnim(c, local, len, r) {
    if (c.type !== 'text') return; const t = c.text, dIn = .45, dOut = .4;
    if (local < dIn && t.anim && t.anim !== 'none' && !PER_IN.includes(t.anim)) {
      const q = 1 - clamp(local / dIn, 0, 1), e = 1 - easeOut(1 - q);
      switch (t.anim) {
        case 'fade': r.a *= 1 - q; break;
        case 'pop': r.ds *= backOut(1 - q) * .6 + .4 * (1 - q) + 0 || .01; r.a *= clamp((1 - q) * 3, 0, 1); break;
        case 'slideup': r.dy += e * t.size * 1.2; r.a *= 1 - q; break;
        case 'blurin': r.post.push(['gblur', {radius:q * 30, dir:0}]); r.a *= 1 - q * .7; break;
        case 'zoom': r.ds *= 1 + e * .8; r.a *= 1 - q; break;
        case 'scaleup': r.ds *= Math.max(.01, 1 - e); break;
        case 'spinin': r.dr -= e * 120; r.ds *= Math.max(.01, 1 - e * .8); r.a *= 1 - q * .5; break;
        case 'glitch': r.post.push(['rgb', {amount:q * 24, angle:0}], ['glitch', {amount:q, block:30, speed:20}]); r.dx += (h1(Math.floor(local * 30)) - .5) * q * 40; break;
        case 'flicker': r.a *= h1(Math.floor(local * 25) + 1.7) > q * .8 ? 1 : 0; break;
        case 'flip3d': r.rx += e * 90; r.a *= 1 - q * .6; break;
        case 'swing3d': r.ry += e * -100; r.a *= 1 - q * .5; break;
        case 'dropin': { const k = clamp(local / dIn, 0, 1), b = 1 - Math.abs(Math.cos(k * Math.PI * 1.5)) * (1 - k); r.dy -= (1 - easeOut(k)) * t.size * 3 * (k < .6 ? 1 : b); r.a *= clamp(k * 4, 0, 1); break; }
        case 'whip': r.dx -= e * t.size * 6; r.post.push(['gblur', {radius:q * 60, dir:1}]); r.a *= 1 - q * .4; break;
        case 'stretch': r.sx *= 1 + e * 2.2; r.sy *= Math.max(.05, 1 - e * .8); r.a *= 1 - q; break;
        case 'rollin': r.dx -= e * t.size * 4; r.dr -= e * 360; r.a *= 1 - q * .5; break;
        case 'rise3d': r.rx -= e * 70; r.dy += e * t.size; r.a *= 1 - q; break;
        case 'shine': r.a *= 1 - q; r.post.push(['glow', {amount:q * 2, radius:20, thr:.2, color:'#ffffff'}]); break;
        case 'unfold': r.sy *= Math.max(.01, 1 - e); r.a *= 1 - q * .5; break;
      }
    }
    if (t.animOut && t.animOut !== 'none' && local > len - dOut) {
      const q = clamp((local - (len - dOut)) / dOut, 0, 1), e = easeIn(q);
      switch (t.animOut) {
        case 'fade': r.a *= 1 - q; break;
        case 'pop': r.ds *= 1 + e * .4; r.a *= 1 - q; break;
        case 'slidedown': r.dy += e * t.size * 1.2; r.a *= 1 - q; break;
        case 'blurout': r.post.push(['gblur', {radius:q * 30, dir:0}]); r.a *= 1 - q; break;
        case 'glitch': r.post.push(['rgb', {amount:q * 24, angle:0}], ['glitch', {amount:q, block:30, speed:20}]); r.a *= 1 - q * q; break;
        case 'zoomout': r.ds *= Math.max(.01, 1 - e); r.a *= 1 - q * .5; break;
        case 'zoomin': r.ds *= 1 + e * 1.5; r.a *= 1 - q; break;
        case 'spinout': r.dr += e * 180; r.ds *= Math.max(.01, 1 - e); break;
        case 'flip3d': r.rx -= e * 90; r.a *= 1 - q * .6; break;
        case 'whipout': r.dx += e * t.size * 6; r.post.push(['gblur', {radius:q * 60, dir:1}]); r.a *= 1 - q * .4; break;
        case 'sink': r.dy += e * t.size * 2; r.sy *= 1 - e * .5; r.a *= 1 - q; break;
        case 'flickerout': r.a *= h1(Math.floor(local * 25) + 3.1) > q ? 1 : 0; break;
      }
    }
    if (t.loop && t.loop !== 'none' && !PER_LOOP.includes(t.loop)) {
      const tt = local, sp = t.loopSpeed || 1;
      switch (t.loop) {
        case 'pulse': r.ds *= 1 + Math.sin(tt * 6 * sp) * .06; break;
        case 'heartbeat': { const ph = (tt * sp) % 1; r.ds *= 1 + (ph < .12 ? Math.sin(ph / .12 * Math.PI) * .12 : ph > .2 && ph < .32 ? Math.sin((ph - .2) / .12 * Math.PI) * .07 : 0); break; }
        case 'float': r.dy += Math.sin(tt * 2 * sp) * t.size * .12; break;
        case 'swing': r.dr += Math.sin(tt * 2.5 * sp) * 8; break;
        case 'sway3d': r.ry += Math.sin(tt * 1.6 * sp) * 25; r.rx += Math.cos(tt * 1.3 * sp) * 8; break;
        case 'spin3d': r.ry += tt * 120 * sp; break;
        case 'shake': r.dx += (h1(Math.floor(tt * 30)) - .5) * t.size * .12; r.dy += (h1(Math.floor(tt * 30) + 9) - .5) * t.size * .12; break;
        case 'breathe': r.a *= .7 + .3 * (Math.sin(tt * 2 * sp) * .5 + .5); r.ds *= 1 + Math.sin(tt * 2 * sp) * .02; break;
        case 'glitch': if (h1(Math.floor(tt * 10)) > .75) { r.post.push(['rgb', {amount:18, angle:0}], ['glitch', {amount:.6, block:30, speed:20}]); r.dx += (h1(Math.floor(tt * 30)) - .5) * 20; } break;
        case 'flicker': r.a *= h1(Math.floor(tt * 18) + .3) > .12 ? 1 : .3; break;
      }
    }
  }
  function trans(c, local, len, T, k) {
    const p = P(), CW = p.w, CH = p.h;
    const r = {a:1, dx:0, dy:0, ds:1, dr:0, rx:0, ry:0, sx:1, sy:1, ov:null, tm:null, post:[]};
    const ends = [];
    if (local < 0 || local > len) return r;
    if (c.tin && c.tin.type !== 'none') { const d = Math.min(c.tin.d || .4, len / 2); if (local < d) ends.push([c.tin.type, 1 - clamp(local / d, 0, 1), 1]); }
    if (c.tout && c.tout.type !== 'none') { const d = Math.min(c.tout.d || .4, len / 2); if (local > len - d) ends.push([c.tout.type, 1 - clamp((len - local) / d, 0, 1), -1]); }
    ends.forEach(([type, q, dir]) => {
      const e = easeOut(q) , eq = 1 - easeOut(1 - q);
      switch (type) {
        case 'fade': r.a *= 1 - q; break;
        case 'dark': r.ov = [0, 0, 0, q]; break;
        case 'white': r.ov = [1, 1, 1, q]; break;
        case 'flash': r.ov = [1, 1, 1, Math.min(1, q * 1.3)]; r.post.push(['expulse', {amount:q * 2}]); break;
        case 'zoomin': r.ds *= 1 + eq * .7; r.a *= 1 - q * .6; r.post.push(['zoomblur', {amount:q * .45, cx:.5, cy:.5}]); break;
        case 'zoomout': r.ds *= Math.max(.01, 1 - eq * .6); r.a *= 1 - q; break;
        case 'bounce': r.ds *= Math.max(.01, dir > 0 ? backOut(1 - q) : 1 - eq); r.a *= clamp((1 - q) * 3, 0, 1); break;
        case 'drop': if (dir > 0) r.dy -= CH * (1 - bounceOut(1 - q)); else r.dy += CH * q * q; break;
        case 'slideL': r.dx += (dir > 0 ? 1 : -1) * CW * eq; break;
        case 'slideR': r.dx -= (dir > 0 ? 1 : -1) * CW * eq; break;
        case 'slideU': r.dy += (dir > 0 ? 1 : -1) * CH * eq; break;
        case 'slideD': r.dy -= (dir > 0 ? 1 : -1) * CH * eq; break;
        case 'whipL': case 'whipR': case 'whipU': case 'whipD': {
          const h = type === 'whipL' || type === 'whipR', s = (type === 'whipL' || type === 'whipU') ? 1 : -1, m = q * q * (dir > 0 ? 1 : -1) * s;
          if (h) r.dx += CW * m; else r.dy += CH * m;
          r.post.push(['dirblur', {len:q * 260, angle:h ? 0 : 90}]); break;
        }
        case 'blur': r.post.push(['gblur', {radius:q * 50, dir:0}]); r.a *= 1 - q * .4; break;
        case 'zoomblur': r.post.push(['zoomblur', {amount:q * .7, cx:.5, cy:.5}]); r.ds *= 1 + q * .25; break;
        case 'spin': r.dr += dir * eq * 180; r.ds *= Math.max(.01, 1 - eq * .6); r.a *= 1 - q * .7; break;
        case 'spinzoom': r.dr += dir * eq * 360; r.ds *= 1 + eq * 1.6; r.post.push(['zoomblur', {amount:q * .55, cx:.5, cy:.5}]); r.a *= 1 - q * .3; break;
        case 'flip': r.ry += dir * eq * 90; break;
        case 'flipx': r.rx += dir * eq * 90; break;
        case 'squeeze': r.sx *= Math.max(.005, 1 - eq); break;
        case 'tvoff': if (q < .6) r.sy *= Math.max(.006, 1 - q / .6); else { r.sy *= .006; r.sx *= Math.max(.005, 1 - (q - .6) / .4); } r.ov = [1, 1, 1, q * .6]; break;
        case 'wipeR': r.tm = [1, 1 - q, 0]; break;
        case 'wipeL': r.tm = [1, 1 - q, Math.PI]; break;
        case 'wipeU': r.tm = [1, 1 - q, Math.PI / 2]; break;
        case 'wipeD': r.tm = [1, 1 - q, -Math.PI / 2]; break;
        case 'iris': r.tm = [2, 1 - q, 0]; break;
        case 'barn': r.tm = [3, 1 - q, 0]; break;
        case 'clock': r.tm = [4, 1 - q, 0]; break;
        case 'blinds': r.tm = [5, 1 - q, 8]; break;
        case 'luma': r.tm = [6, 1 - q, 0]; break;
        case 'glitch': r.post.push(['glitch', {amount:q, block:40, speed:24}], ['rgb', {amount:q * 30, angle:0}]); r.dx += (h1(Math.floor(T * 30)) - .5) * q * 60; break;
        case 'rgb': r.post.push(['rgb', {amount:q * 50, angle:0}]); break;
        case 'pixel': r.post.push(['pixelate', {size:1 + q * 70}]); break;
        case 'shake': r.dx += q * 50 * nz(T * 30, 1); r.dy += q * 50 * nz(T * 30, 2); r.post.push(['dirblur', {len:q * 40, angle:30}]); break;
        case 'burn': r.post.push(['filmburn', {amount:Math.min(1, q * 1.4), speed:1.5}]); r.a *= 1 - q * .4; break;
        case 'twirl': r.post.push(['twirl', {angle:q * 540 * dir, radius:.9, cx:.5, cy:.5}]); r.a *= 1 - q * .5; break;
        case 'ripple': r.post.push(['ripple', {amp:q * 40, freq:16, speed:6, cx:.5, cy:.5}]); r.a *= 1 - q * .5; break;
        default: {
          const R = D.TRX && D.TRX[type]; if (!R) break;
          const sg = dir > 0 ? 1 : -1, v = R.e === 'quad' ? q * q : R.e === 'lin' ? q : R.e === 'back' ? (dir > 0 ? 1 - backOut(1 - q) : q * q) : R.e === 'bounce' ? (dir > 0 ? 1 - bounceOut(1 - q) : q * q) : eq;
          if (R.m) { r.dx += R.m[0] * CW * v * sg; r.dy += R.m[1] * CH * v * sg; }
          if (R.z) r.ds *= Math.max(.01, 1 + R.z * v);
          if (R.rot) r.dr += dir * v * R.rot;
          if (R.rx) r.rx += dir * v * R.rx; if (R.ry) r.ry += dir * v * R.ry;
          if (R.sx) r.sx *= Math.max(.005, 1 - R.sx * v); if (R.sy) r.sy *= Math.max(.005, 1 - R.sy * v);
          if (R.a) r.a *= 1 - R.a * q;
          if (R.shk) { r.dx += q * R.shk * nz(T * 30, 1); r.dy += q * R.shk * nz(T * 30, 2); }
          if (R.ov) { let al = R.ov[3] * (R.fl ? Math.min(1, q * 1.3) : q); if (R.st) al *= Math.floor(T * 24) % 2; r.ov = [R.ov[0], R.ov[1], R.ov[2], al]; }
          if (R.fl) r.post.push(['expulse', {amount:q * 2}]);
          if (R.tm) r.tm = [R.tm[0], 1 - q, R.tm[1]];
          if (R.blur) r.post.push(['gblur', {radius:q * R.blur, dir:0}]);
          if (R.zb) r.post.push(['zoomblur', {amount:q * R.zb, cx:.5, cy:.5}]);
          if (R.db) r.post.push(['dirblur', {len:q * R.db[0], angle:R.db[1]}]);
          if (R.rgb) r.post.push(['rgb', {amount:q * R.rgb, angle:0}]);
          if (R.gl) r.post.push(['glitch', {amount:q * R.gl, block:40, speed:24}]);
          if (R.px) r.post.push(['pixelate', {size:1 + q * R.px}]);
          if (R.tw) r.post.push(['twirl', {angle:q * R.tw * dir, radius:.9, cx:.5, cy:.5}]);
          if (R.rip) r.post.push(['ripple', {amp:q * R.rip, freq:16, speed:6, cx:.5, cy:.5}]);
          if (R.burn) r.post.push(['filmburn', {amount:Math.min(1, q * 1.4 * R.burn), speed:1.5}]);
        }
      }
    });
    return r;
  }
  /* 2D motion from effects */
  function motion(c, lt, T, len, k) {
    const p = P(), m = {dx:0, dy:0, ds:1, dr:0, sx:1, sy:1, a:1, rx:0, ry:0, z:0, persp:1, blur:0, rgbJ:0, blurJ:0, any:false, any3:false};
    const s0 = seedOf(c.id);
    (c.fx || []).forEach(f => {
      if (f.off) return; const d = fxDef(f.id); if (!d || (d.kind !== 'move' && d.kind !== 'move3d')) return;
      const g = key => pv(f, key, lt), dr = d.main ? drive(p, f, lt, T, len) : 1, amt = d.main ? g(d.main) * dr : 1;
      const tt = T + s0 * 10;
      if (d.kind === 'move') m.any = true; else m.any3 = true;
      switch (f.id) {
        case 'shake': { const fr = g('freq'); m.dx += g('ampX') * amt * nz(tt * fr, 1); m.dy += g('ampY') * amt * nz(tt * fr, 2); m.dr += g('rot') * amt * nz(tt * fr, 3); m.ds *= 1 + g('zoom') * amt * (.6 + .4 * nz(tt * fr * .7, 4)); m.blur = Math.max(m.blur, g('blur')); break; }
        case 'handheld': m.dx += amt * nz(tt * g('speed'), 5); m.dy += amt * nz(tt * g('speed') * .8, 6) * .8; m.dr += g('rot') * dr * nz(tt * g('speed') * .6, 7); m.ds *= 1 + amt / Math.max(p.w, p.h) * 2.2; break;
        case 'jitter': { const i = Math.floor(tt * g('fps')), a = g('amount') * dr; m.dx += (h1(i + 1.1) - .5) * 2 * a * p.w * .06; m.dy += (h1(i + 2.3) - .5) * 2 * a * p.h * .04; m.ds *= 1 + h1(i + 3.7) * a * .12; m.dr += (h1(i + 4.1) - .5) * a * 4; if (g('rgb')) m.rgbJ = Math.max(m.rgbJ, h1(i + 5.5) * a * 22); if (g('blur')) m.blurJ = Math.max(m.blurJ, h1(i + 6.6) * a * 18); break; }
        case 'twitch': { const u = tt * g('hits'), i = Math.floor(u), env = Math.exp(-(u - i) * 5), a = amt * env, dir = h1(i + .7) > .5 ? 1 : -1; if (h1(i + 3.1) > .5) m.dx += dir * g('slide') * a; else m.dy += dir * g('slide') * a * .7; m.ds *= 1 + g('scale') * a * h1(i + 5.3); m.dr += (h1(i + 8.9) - .5) * 2 * g('rot') * a; if (+g('rgb')) m.rgbJ = Math.max(m.rgbJ, a * 26); if (+g('blur')) m.blurJ = Math.max(m.blurJ, a * 30); break; }
        case 'tumble': m.ry += amt * lt; m.rx += Math.sin(lt * 1.3) * g('tilt') * 40; break;
        case 'float3d': m.rx += amt * nz(tt * g('speed'), 11); m.ry += amt * nz(tt * g('speed'), 12); m.ds *= 1 + amt * .002; break;
        case 'zoompulse': m.ds *= 1 + amt; break;
        case 'zoombounce': { const b = p.markers.some(m => m.k === 'beat') ? lastBeat(p, T) : null, bps = (p.bpm || 120) / 60; const x = b == null ? ((T * bps) % 1) / bps : T - b; m.ds *= 1 + g('amount') * Math.exp(-x * g('spring') * .35) * Math.cos(x * g('spring')); break; }
        case 'push': { const u = clamp(lt / len, 0, 1), e = u * u * (3 - 2 * u); m.ds *= 1 + g('amount') * (+g('dir') ? 1 - e : e); break; }
        case 'pan': { const u = clamp(lt / len, 0, 1) - .5, a = g('amount'), dir = +g('dir'); m.ds *= 1 + a * 1.05; if (dir < 2) m.dx += (dir ? 1 : -1) * u * a * p.w; else m.dy += (dir === 3 ? 1 : -1) * u * a * p.h; break; }
        case 'swing': m.dr += amt * Math.sin(tt * g('speed') * Math.PI * 2); break;
        case 'wobble': m.dx += amt * nz(tt * g('speed'), 8); m.dy += amt * nz(tt * g('speed'), 9) * .8; break;
        case 'orbit': m.dx += amt * Math.cos(tt * g('speed') * Math.PI * 2); m.dy += amt * Math.sin(tt * g('speed') * Math.PI * 2); break;
        case 'breathe': m.ds *= 1 + amt * (.5 - .5 * Math.cos(tt * g('speed') * Math.PI * 2)); break;
        case 'spin': m.dr += amt * lt; break;
        case 'squash': m.sx *= 1 + amt; m.sy *= Math.max(.05, 1 - amt); break;
        case 'bounce': m.dy -= amt; break;
        case 'drift': m.dx += g('vx') * lt; m.dy += g('vy') * lt; break;
        case 'tilt': m.dr += g('angle'); break;
        case 'punchin': if (lt >= g('at')) m.ds *= 1 + g('amount'); break;
        case 'weave': m.dx += amt * (h1(Math.floor(tt * 24) + 1.3) - .5) * 2; m.dy += amt * (h1(Math.floor(tt * 24) + 2.9) - .5) * 1.4; break;
        case 'transform': m.dx += g('px'); m.dy += g('py'); m.ds *= g('scale'); m.dr += g('rotation'); m.a *= g('opacity'); break;
        case 'flip3d': if (+g('axis')) m.rx += amt * lt; else m.ry += amt * lt; break;
        case 'rotate3d': m.rx += g('rx'); m.ry += g('ry'); m.z += g('z'); m.persp = g('persp'); break;
        case 'orbit3d': m.rx += amt * .6 * Math.sin(tt * g('speed') * Math.PI * 2); m.ry += amt * Math.cos(tt * g('speed') * Math.PI * 2); break;
        case 'swing3d': m.ry += amt * Math.sin(tt * g('speed') * Math.PI * 2); break;
        case 'cardtilt': m.rx += g('rx'); m.ry += g('ry'); break;
      }
    });
    return m;
  }
  function srcInfo(c, local, k, len) {
    const p = P(), m = env.media.get(c.media);
    if (c.type === 'video') {
      const e = env.els.get(c.id); if (!e || !m) return null; const el = e.el;
      const ready = el.readyState >= 2 && el.videoWidth;
      return cutout(c, {kind:'video', el, w:el.videoWidth || m.w || 16, h:el.videoHeight || m.h || 9, ready});
    }
    if (c.type === 'image') { if (!m || !m.img) return null; return cutout(c, {kind:'image', el:m.img, w:m.w, h:m.h, ready:true}); }
    if (c.type === 'text') {
      let cv = canvases.get(c.id); if (!cv) { cv = document.createElement('canvas'); canvases.set(c.id, cv); }
      wantFont(c.text, env.redraw); const tt = textFit(c);
      const sc = Math.max(.1, k * Math.abs(wv(c, 'scale', local)) * 1.25), L = letterState(tt, local, len);
      const key = JSON.stringify(tt) + '|' + sc.toFixed(2) + (L ? '|' + Math.round(local * 60) : '') + '|' + loadedFonts.size;
      if (cv._key !== key) { cv._info = drawText(cv, tt, sc, local, len); cv._key = key; cv._dirty = true; }
      const I = cv._info; return {kind:'canvas', el:cv, w:I.w + I.pad * 2, h:I.h + I.pad * 2, ready:true, pad:I.pad, inner:[I.w, I.h]};
    }
    if (c.type === 'shape') {
      let cv = canvases.get(c.id); if (!cv) { cv = document.createElement('canvas'); canvases.set(c.id, cv); }
      const sc = Math.max(.1, k * Math.abs(wv(c, 'scale', local)) * 1.25), prog = c.shape.kind === 'progress' ? local / len : 0;
      const key = JSON.stringify(c.shape) + '|' + sc.toFixed(2) + '|' + (prog ? Math.round(prog * 300) : 0);
      if (cv._key !== key) { cv._info = drawShape(cv, c.shape, sc, prog, p.w, p.h); cv._key = key; cv._dirty = true; }
      const I = cv._info; return {kind:'canvas', el:cv, w:I.w + I.pad * 2, h:I.h + I.pad * 2, ready:true, pad:I.pad, inner:[I.w, I.h]};
    }
    if (c.type === 'compound' && c.comp) {
      // a compound clip is a small timeline of its own, rendered as one picture so effects apply to all of it
      let sub = subs.get(c.id);
      if (!sub) { if (subs.size >= 6) { const [k0, v0] = subs.entries().next().value; subs.delete(k0); } const sp = {w:p.w, h:p.h, transparent:true, tracks:c.comp.tracks, bgc:'#000000'}; const R2 = DT.makeRenderer({P:() => sub.p, media:env.media, els:env.els, redraw:env.redraw}); sub = {R:R2, p:sp, cv:document.createElement('canvas')}; subs.set(c.id, sub); }
      sub.p.tracks = c.comp.tracks; sub.p.w = p.w; sub.p.h = p.h;
      if (!sub.R) return null;
      const sc = clamp(k * Math.abs(wv(c, 'scale', local)), .1, 2), W = Math.max(16, Math.round(p.w * sc)), H = Math.max(16, Math.round(p.h * sc));
      if (sub.cv.width !== W || sub.cv.height !== H) { sub.cv.width = W; sub.cv.height = H; sub.ctx = null; }
      sub.ctx ||= sub.cv.getContext('2d');
      sub.R.render(sub.cv, sub.ctx, local * (c.speed || 1) + (c.in || 0)); sub.cv._dirty = true;
      return {kind:'canvas', el:sub.cv, w:p.w, h:p.h, ready:true, pad:0, inner:[p.w, p.h]};
    }
    if (c.type === 'scene3d' && DT.three) {
      let cv = canvases.get(c.id); if (!cv) { cv = document.createElement('canvas'); canvases.set(c.id, cv); }
      const sc = clamp(k * Math.abs(wv(c, 'scale', local)), .1, 4), W = Math.max(16, Math.min(4096, Math.round(p.w * sc))), H = Math.max(16, Math.min(4096, Math.round(p.h * sc)));
      const key = JSON.stringify(c.scene) + '|' + W + 'x' + H + (DT.three.animated(c.scene) ? '|' + Math.round(local * 120) : '');
      if (cv._key !== key) { const ok = DT.three.draw(c, local, len, cv, W, H, env, env.redraw); if (ok) { cv._key = key; cv._dirty = true; } }
      return {kind:'canvas', el:cv, w:p.w, h:p.h, ready:cv.width > 0, pad:0, inner:[p.w, p.h]};
    }
    return null;
  }
  function textFit(c) { const p = P(); return fitText(c.text, p.w * .88 / Math.max(.2, Math.abs(c.scale || 1))); }
  function baseSize(c, S) {
    const p = P();
    if (S.kind === 'canvas' && !S.cut) return [S.w, S.h];
    const f = c.fit === 'contain' ? Math.min(p.w / S.w, p.h / S.h) : Math.max(p.w / S.w, p.h / S.h);
    return [S.w * f, S.h * f];
  }
  function box(c, T) {
    const p = P(), local = clamp(T - c.start, 0, clen(c));
    if (c.type === 'effect' || c.type === 'audio') return {cx:p.w / 2, cy:p.h / 2, w:p.w, h:p.h, r:0};
    let w, h, ox = 0, oy = 0;
    if (c.type === 'text') { const M = measureText(textFit(c)); w = M.w; h = M.h; }
    else if (c.type === 'scene3d' || c.type === 'compound') { w = p.w; h = p.h; }
    else if (c.type === 'shape') { const full = ['fill','gradient','frame','radial','stripes'].includes(c.shape.kind); w = full ? p.w : c.shape.w; h = full ? p.h : c.shape.h; }
    else { const m = env.media.get(c.media); const sw = (m && m.w) || 16, sh = (m && m.h) || 9; [w, h] = baseSize(c, {kind:'x', w:sw, h:sh}); const cr = c.crop || {l:0, r:0, t:0, b:0}; ox = (cr.l - cr.r) / 2 * w; oy = (cr.t - cr.b) / 2 * h; w *= 1 - cr.l - cr.r; h *= 1 - cr.t - cr.b; }
    const s = wv(c, 'scale', local);
    return {cx:p.w / 2 + wv(c, 'x', local) + ox * s, cy:p.h / 2 + wv(c, 'y', local) + oy * s, w:Math.abs(w * s), h:Math.abs(h * s), r:wv(c, 'rot', local)};
  }
  function quad(cx, cy, w, h, sx, sy, rz, rx, ry, z, persp) {
    const p = P(), D0 = p.h * 1.25 * (persp || 1), out = [], a = rz * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const cy3 = Math.cos(ry * Math.PI / 180), sy3 = Math.sin(ry * Math.PI / 180), cx3 = Math.cos(rx * Math.PI / 180), sx3 = Math.sin(rx * Math.PI / 180);
    [[-.5, .5], [.5, .5], [-.5, -.5], [.5, -.5]].forEach(([u, v]) => {
      let X = u * w * sx, Y = v * h * sy, Z = 0;
      const X1 = X * ca - Y * sa, Y1 = X * sa + Y * ca;
      const X2 = X1 * cy3, Z2 = -X1 * sy3;
      const Y3 = Y1 * cx3 - Z2 * sx3, Z3 = Y1 * sx3 + Z2 * cx3 + z;
      const den = Math.max(D0 * .05, D0 + Z3), pr = D0 / den;
      const SX = cx + X2 * pr, SY = cy + Y3 * pr;
      out.push([SX / p.w * 2 - 1, 1 - SY / p.h * 2, den / D0]);
    });
    return out;
  }
  function hold(key, inB, frame) {
    let h = holds.get(key);
    if (!h || h.b.w !== inB.w || h.b.h !== inB.h) { if (h) G.free(h.b); h = {b:G.fb(inB.w, inB.h), f:null}; holds.set(key, h); }
    if (h.f !== frame) { G.copy(inB, h.b); h.f = frame; }
    return h.b;
  }
  function fxParams(f, d, lt, T, len, k) {
    const p = P(), P2 = {}, dr = d.main ? drive(p, f, lt, T, len) : 1;
    d.p.forEach(q => { let v = q.t === 'color' ? (f.p[q.k] ?? q.d) : pv(f, q.k, lt); if (v == null) v = q.d; if (q.t !== 'color') { v = +v; if (q.k === d.main) v *= dr; if (q.u === 'px') v *= k; } P2[q.k] = v; });
    return P2;
  }
  function runStack(c, buf, lt, T, len, k) {
    // effects in stack order on a buffer. Returns the (possibly new) buffer.
    const seed = seedOf(c.id);
    for (const f of (c.fx || [])) {
      if (f.off) continue; const d = fxDef(f.id); if (!d) continue;
      if (d.kind === 'gl') {
        const o = G.fb(buf.w, buf.h); G.effect(f.id, buf, o, fxParams(f, d, lt, T, len, k), T, seed); G.free(buf); buf = o;
      } else if (f.id === 'choppy') {
        const fps = Math.max(1, +pv(f, 'fps', lt) || 8), fr = Math.floor((T - c.start) * fps);
        const hb = hold('chop:' + c.id + ':' + f.id, buf, fr); const o = G.fb(buf.w, buf.h); G.copy(hb, o); G.free(buf); buf = o;
      } else if (f.id === 'echo') {
        let e = echoes.get(c.id);
        if (!e || e.b.w !== buf.w || e.b.h !== buf.h || Math.abs(T - e.t) > .3 || T < e.t) { if (e) G.free(e.b); e = {b:G.fb(buf.w, buf.h), t:T}; echoes.set(c.id, e); G.copy(buf, e.b); }
        const o = G.fb(buf.w, buf.h); G.echo(buf, e.b, o, +pv(f, 'decay', lt), +f.p.mode || 0); G.copy(o, e.b); e.t = T; G.free(buf); buf = o;
      }
    }
    return buf;
  }
  function post(list, buf, k, T, seed) {
    list.forEach(([id, P2]) => { const d = fxDef(id); const vals = Object.assign({}, P2); if (d) d.p.forEach(q => { if (vals[q.k] == null) vals[q.k] = q.d; else if (q.u === 'px') vals[q.k] *= k; }); const o = G.fb(buf.w, buf.h); G.effect(id, buf, o, vals, T, seed); G.free(buf); buf = o; });
    return buf;
  }
  function choppyTime(c, local) { const f = (c.fx || []).find(x => x.id === 'choppy' && !x.off); if (!f) return local; const fps = Math.max(1, +f.p.fps || 8); return Math.floor(local * fps) / fps; }
  function motionPass(c, buf, m, center, edge, k, lt, T, len, fps) {
    if (!m.any) return buf;
    if (Math.abs(m.dx) < .01 && Math.abs(m.dy) < .01 && Math.abs(m.ds - 1) < 1e-4 && Math.abs(m.dr) < .001 && m.sx === 1 && m.sy === 1 && !m.rgbJ && !m.blurJ && m.a === 1) return buf;
    const a = m.dr * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), sx = m.ds * m.sx, sy = m.ds * m.sy;
    const o = G.fb(buf.w, buf.h);
    G.xform(buf, o, new Float32Array([ca / sx, -sa / sy, sa / sx, ca / sy]), center[0] * k, center[1] * k, m.dx * k, m.dy * k, edge);
    G.free(buf); buf = o;
    if (m.blur > 0) {
      const m0 = motion(c, Math.max(0, lt - 1 / 30), T - 1 / 30, len, k), vx = (m.dx - m0.dx) * k, vy = (m.dy - m0.dy) * k, L = Math.hypot(vx, vy) * m.blur * 1.6;
      if (L > 1.5) buf = post([['dirblur', {len:L / k, angle:Math.atan2(-vy, vx) * 180 / Math.PI}]], buf, k, T, 0);
      const dz = Math.abs(m.ds - m0.ds) * m.blur * 3; if (dz > .01) buf = post([['zoomblur', {amount:Math.min(.4, dz), cx:center[0] / P().w, cy:center[1] / P().h}]], buf, k, T, 0);
    }
    if (m.rgbJ > .5) buf = post([['rgb', {amount:m.rgbJ, angle:h1(Math.floor(T * 10)) * 360}]], buf, k, T, 0);
    if (m.blurJ > .5) buf = post([['dirblur', {len:m.blurJ, angle:h1(Math.floor(T * 10) + 9) * 180}]], buf, k, T, 0);
    if (m.a !== 1) { const o2 = G.fb(buf.w, buf.h); G.clear(o2, [0, 0, 0, 0]); const o3 = G.fb(buf.w, buf.h); G.mix(o2, buf, o3, clamp(m.a, 0, 1)); G.free(o2); G.free(buf); buf = o3; }
    return buf;
  }
  function layerBuf(c, T, k) {
    const p = P(), local = T - c.start, len = clen(c), lt = choppyTime(c, local);
    const S = srcInfo(c, lt, k, len); if (!S) return null;
    const key = (c.type === 'image' ? 'm:' + c.media : 'c:' + c.id);
    let tx;
    if (S.kind === 'video') {
      const chop = (c.fx || []).find(x => x.id === 'choppy' && !x.off), fr = chop ? Math.floor(local * Math.max(1, +chop.p.fps || 8)) : null;
      const prev = env.tex ? null : null; const t0 = G.tex(key);
      const need = S.ready && (fr == null || t0._fr !== fr);
      tx = need ? G.tex(key, S.el, true) : t0; if (need) tx._fr = fr;
      if (!tx.ok) return null;
    } else if (S.kind === 'canvas') { tx = G.tex(key, S.el, S.el._dirty); S.el._dirty = false; }
    else tx = G.tex(key, S.el, false);
    const r = trans(c, local, len, T, k); textAnim(c, local, len, r);
    const m = motion(c, lt, T, len, k);
    const [bw0, bh0] = baseSize(c, S);
    const cr = (S.kind === 'canvas' && !S.cut) ? {l:0, r:0, t:0, b:0} : (c.crop || {l:0, r:0, t:0, b:0});
    const s = wv(c, 'scale', lt), w = bw0 * (1 - cr.l - cr.r), h = bh0 * (1 - cr.t - cr.b);
    const ox = (cr.l - cr.r) / 2 * bw0 * s, oy = (cr.t - cr.b) / 2 * bh0 * s;
    const cx = p.w / 2 + wv(c, 'x', lt) + r.dx + ox, cy = p.h / 2 + wv(c, 'y', lt) + r.dy + oy;
    const rot = wv(c, 'rot', lt) + r.dr, sc = s * r.ds;
    const op = clamp(val(c, 'opacity', lt), 0, 1) * clamp(r.a, 0, 1);
    if (op <= .001) return null;
    const q = quad(cx, cy, w * sc, h * sc, r.sx, r.sy, rot, r.rx + m.rx, r.ry + m.ry, m.z, m.persp);
    const buf = G.fb(); G.clear(buf, [0, 0, 0, 0]);
    G.layer(tx.t, buf, {quad:q, crop:[cr.l, cr.r, cr.t, cr.b], size:[Math.abs(w * sc * r.sx) * k, Math.abs(h * sc * r.sy) * k], radius:(c.radius || 0) * Math.abs(sc) * k, bw:(c.bw || 0) * k, bc:G.hex3(c.bc || '#ffffff'), op, grade:(c.type === 'video' || c.type === 'image') ? gradeOf(c) : null, ov:r.ov, tm:r.tm, mask:c.mask && c.mask.type ? c.mask : null});
    let out = buf;
    const full = (c.type === 'video' || c.type === 'image') && c.fit !== 'contain' && Math.abs(s) >= .999 && !cr.l && !cr.r && !cr.t && !cr.b && Math.abs(wv(c, 'rot', lt)) < .01 && Math.abs(wv(c, 'x', lt)) < 1 && Math.abs(wv(c, 'y', lt)) < 1 && !m.any3;
    out = motionPass(c, out, m, [cx, cy], full, k, lt, T, len);
    if (c.color && c.color.blur) out = post([['gblur', {radius:c.color.blur, dir:0}]], out, k, T, 0);
    out = runStack(c, out, lt, T, len, k);
    if (r.post.length) out = post(r.post, out, k, T, seedOf(c.id));
    return out;
  }
  /* motion blur: average the layer over the shutter, like a real camera (Pro) */
  function mbBuf(c, T, k) {
    const n = G.getHQ && G.getHQ() ? 10 : 5, sh = clamp(+(c.mb.sh || 180), 1, 720) / 360 / 30; let out = null, cnt = 0;
    for (let i = 0; i < n; i++) { const b = layerBuf(c, T + (i / (n - 1) - .5) * sh, k); if (!b) continue; cnt++; if (!out) { out = b; continue; } const o = G.fb(); G.mix(out, b, o, 1 / cnt); G.free(out); G.free(b); out = o; }
    return out;
  }
  // person cutout: the frame with everything but the person made see-through (or the reverse)
  function cutout(c, S) {
    const mk = c.mask; if (!mk || mk.type !== 13 || !S.ready || !DT.seg) return S;
    const sg = DT.seg.get(c.media); if (!sg) { if (!DT.seg.busy(c.media) && !cutout.asked?.has(c.media)) { (cutout.asked ||= new Set()).add(c.media); DT.seg.restore(c.media).then(r => { if (r && env.redraw) env.redraw(); }); } return S; }
    const t = S.kind === 'video' ? S.el.currentTime : 0, sc = Math.min(1, 1920 / Math.max(S.w, S.h)), W = Math.max(2, Math.round(S.w * sc)), H = Math.max(2, Math.round(S.h * sc));
    let cv = canvases.get('cut:' + c.id); if (!cv) { cv = document.createElement('canvas'); canvases.set('cut:' + c.id, cv); }
    const key = [t.toFixed(3), mk.inv ? 1 : 0, mk.feather ?? .02, mk.expand || 0, W, H].join('|');
    if (cv._key !== key) {
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d'); g.globalCompositeOperation = 'copy'; g.filter = 'none'; g.drawImage(S.el, 0, 0, W, H);
      g.globalCompositeOperation = mk.inv ? 'destination-out' : 'destination-in';
      const fb = (mk.feather ?? .02) * W * .25; g.filter = fb > .5 ? `blur(${fb.toFixed(1)}px)` : 'none';
      g.drawImage(DT.seg.maskAt(sg, t, mk.expand || 0), 0, 0, W, H); g.filter = 'none'; g.globalCompositeOperation = 'source-over';
      cv._key = key; cv._dirty = true;
    }
    return {kind:'canvas', cut:true, el:cv, w:S.w, h:S.h, ready:true};
  }
  const LB = (c, T, k) => c.mb && +c.mb.on ? mbBuf(c, T, k) : layerBuf(c, T, k);
  const MATTE = {alpha:1, alphainv:2, luma:3, lumainv:4};
  function effectClip(c, acc, T, k) {
    const p = P(), local = T - c.start, len = clen(c), lt = choppyTime(c, local);
    const r = trans(c, local, len, T, k);
    let mixT = clamp(val(c, 'opacity', lt), 0, 1) * clamp(r.a, 0, 1); if (r.ov) mixT *= 1 - r.ov[3] * .5;
    if (mixT <= .001) return acc;
    let buf = G.fb(acc.w, acc.h); G.copy(acc, buf);
    const g = gradeOf(c); if (g) { const o = G.fb(buf.w, buf.h); G.grade(buf, o, g); G.free(buf); buf = o; }
    const m = motion(c, lt, T, len, k);
    m.dx += wv(c, 'x', lt); m.dy += wv(c, 'y', lt); m.ds *= wv(c, 'scale', lt); m.dr += wv(c, 'rot', lt); if (m.dx || m.dy || m.ds !== 1 || m.dr) m.any = true;
    buf = motionPass(c, buf, m, [p.w / 2, p.h / 2], true, k, lt, T, len);
    if (c.color && c.color.blur) buf = post([['gblur', {radius:c.color.blur, dir:0}]], buf, k, T, 0);
    buf = runStack(c, buf, lt, T, len, k);
    if (r.post.length) buf = post(r.post, buf, k, T, seedOf(c.id));
    const o = G.fb(acc.w, acc.h); G.mix(acc, buf, o, mixT, c.mask && c.mask.type ? c.mask : null); G.free(buf); G.free(acc);
    return o;
  }
  function busy(T) {
    const p = P(); if (!p) return false;
    ids = new Map(); p.tracks.forEach(t => t.clips.forEach(x => ids.set(x.id, x)));
    for (const t of p.tracks) { if (t.hide) continue; for (const c of t.clips) { if (c.type !== 'video') continue; const x = txExt(c, t.clips); if (T < c.start - x.pre || T >= cend(c) + x.post) continue; const e = env.els.get(c.id); if (!e || e.el.seeking || e.el.readyState < 2) return true; } }
    return false;
  }
  function render(target, tctx, T, opts = {}) {
    const p = P(); if (!p) return false;
    if (opts.hold && busy(T)) return false;
    const W = target.width, H = target.height, k = W / p.w;
    G.size(W, H); G.setScale(k);
    if (T < lastT - .05 || T > lastT + .5) { echoes.forEach(e => G.free(e.b)); echoes.clear(); }
    lastT = T;
    let acc = G.fb(); const bg = G.hex3(p.bgc || '#000000'); G.clear(acc, p.transparent ? [0, 0, 0, 0] : [bg[0], bg[1], bg[2], 1]);
    // track mattes: a clip uses the clip on the track above as its matte, and that clip is not drawn itself
    const mattes = new Map(), used = new Set(), act = x => x.type !== 'audio' && x.type !== 'effect' && T >= x.start && T < cend(x);
    for (let ti = 1; ti < p.tracks.length; ti++) { const t = p.tracks[ti]; if (t.hide) continue; for (const c of t.clips) { if (!MATTE[c.matte] || !act(c)) continue; const up = p.tracks[ti - 1], src = up && !up.hide && up.clips.find(act); if (src) { mattes.set(c, src); used.add(src); } } }
    for (let ti = p.tracks.length - 1; ti >= 0; ti--) {
      const t = p.tracks[ti]; if (t.hide) continue;
      const pairs = txPairs(t.clips).filter(q => T >= q.t0 && T < q.t1), inPair = new Set(), done = new Set();
      pairs.forEach(q => { inPair.add(q.a); inPair.add(q.b); });
      for (const c of t.clips) {
        if (inPair.has(c)) {
          const q = pairs.find(x => x.a === c || x.b === c); if (done.has(q)) continue; done.add(q);
          const la = LB(q.a, T, k), lb = LB(q.b, T, k), z = () => { const e = G.fb(); G.clear(e, [0, 0, 0, 0]); return e; };
          const A = la || z(), B = lb || z(), mix = G.fb();
          G.setTime(T, seedOf(q.b.id)); G.xt(A, B, mix, q.def.m, clamp((T - q.t0) / q.d, 0, 1), q.def.dir);
          G.free(A); G.free(B);
          const o = G.fb(); G.blend(acc, mix, o, BL[q.b.blend] || 0, 1); G.free(acc); G.free(mix); acc = o; continue;
        }
        if (c.type === 'audio' || T < c.start || T >= cend(c)) continue;
        if (c.type === 'effect') { acc = effectClip(c, acc, T, k); continue; }
        if (used.has(c)) continue;
        let lb = LB(c, T, k); if (!lb) continue;
        if (mattes.has(c)) { const mb = LB(mattes.get(c), T, k); if (mb) { const o2 = G.fb(); G.matte(lb, mb, o2, MATTE[c.matte]); G.free(lb); G.free(mb); lb = o2; } }
        const o = G.fb(); G.blend(acc, lb, o, BL[c.blend] || 0, 1); G.free(acc); G.free(lb); acc = o;
      }
    }
    G.present(acc); G.free(acc);
    tctx.globalCompositeOperation = 'copy'; tctx.drawImage(G.canvas, 0, 0, W, H); tctx.globalCompositeOperation = 'source-over';
    return true;
  }
  const BL = {'source-over':0, lighter:1, screen:2, multiply:3, overlay:4, 'soft-light':5, difference:6, darken:7, lighten:8, 'hard-light':9, exclusion:10, 'color-dodge':11, 'color-burn':12};
  function reset() { holds.forEach(h => G.free(h.b)); holds.clear(); echoes.forEach(e => G.free(e.b)); echoes.clear(); lastT = -1; }
  function forget(id) { canvases.delete(id); G.dropTex('c:' + id); }
  return {render, box, busy, reset, forget, G, measureText, world};
};
})();
