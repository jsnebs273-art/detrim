/* DeTrim 0.4: Music studio. Browser, channel rack, piano roll, playlist, mixer. */
(() => {
const DT = window.DT, {$, $$, esc, toast} = DT, st = DT.st;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = p => (p || 'x') + Math.random().toString(36).slice(2, 9);
const SR = 48000;
let ac = null, G = null, S = null, playing = false, posStep = 0, startStep = 0, t0 = 0, nextStep = 0, timer = 0, raf = 0, metro = false;
let dock = 'rack', rollCh = null, selIns = 1, hist = [], fut = [], saveT = 0, uiReady = false, prevVoice = new Map();
let rollSnap = 1, rollLen = 1, plZoom = 22, scaleKey = 0, scaleType = 'none', chordType = 'none';
const samples = new Map();
const audio = () => { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive'}); return ac; };
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const noteName = n => NOTE[n % 12] + (Math.floor(n / 12) - 1);
const SCALES = {none:null, major:[0,2,4,5,7,9,11], minor:[0,2,3,5,7,8,10], harmonic:[0,2,3,5,7,8,11], phrygian:[0,1,3,5,7,8,10], dorian:[0,2,3,5,7,9,10], penta:[0,3,5,7,10]};
const CHORDS = {none:null, maj:[0,4,7], min:[0,3,7], maj7:[0,4,7,11], min7:[0,3,7,10], dim:[0,3,6], sus2:[0,2,7], sus4:[0,5,7], power:[0,7,12]};
const COLORS = ['#ff6b8a','#ffb454','#ffe066','#6bdc8a','#4fd1c5','#5b9dff','#9b7bff','#e070ff'];

/* ---------- built-in kit: synthesized at load ---------- */
function biquad(d, type, f, q, sr) {
  const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w); let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; } else { b0 = al; b1 = 0; b2 = -al; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; } return d;
}
function kitSounds(sr) {
  const K = [], N = () => Math.random() * 2 - 1;
  const mk = (g, key, n, secs, fn, root = 60, extra = {}) => { const len = Math.floor(secs * sr), d = new Float32Array(len); fn(d, len); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < len; i++) d[i] *= .92 / m; K.push(Object.assign({id:'kit:' + key, name:n, folder:'DeTrim Kits', path:'DeTrim Kits/' + g + '/' + n, group:g, data:d, root}, extra)); };
  const kick = (f0, f1, dec, len, click, drive) => (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t * dec); ph += 2 * Math.PI * f / sr; let v = Math.sin(ph) * Math.exp(-t * 4 / len); if (t < .005) v += N() * click * (1 - t / .005); if (drive) v = Math.tanh(v * drive); d[i] = v; } };
  mk('Kicks', 'kick1', 'Kick Punch', .45, kick(220, 52, 32, .45, .5, 1.6));
  mk('Kicks', 'kick2', 'Kick Trap', .6, kick(160, 45, 22, .6, .35, 2.2));
  mk('Kicks', 'kick3', 'Kick Boom', .9, kick(130, 40, 14, .9, .2, 1.3));
  mk('Kicks', 'kick4', 'Kick House', .35, kick(260, 58, 45, .35, .7, 2.6));
  const snare = (tone, nDec, tDec, hp, len) => (d, n) => { const nz = new Float32Array(n); for (let i = 0; i < n; i++) nz[i] = N(); biquad(nz, 'hp', hp, .7, sr); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * (tone * (1 + .4 * Math.exp(-t * 60))) / sr; d[i] = Math.sin(ph) * Math.exp(-t * tDec) * .7 + nz[i] * Math.exp(-t * nDec); } };
  mk('Snares', 'snare1', 'Snare Tight', .25, snare(190, 22, 30, 1200));
  mk('Snares', 'snare2', 'Snare Trap', .35, snare(170, 13, 25, 900));
  mk('Snares', 'snare3', 'Snare Lofi', .3, (d, n) => { snare(160, 16, 28, 700)(d, n); biquad(d, 'lp', 3500, .7, sr); });
  const clap = (bp, tail) => (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr; let e = 0; [0, .011, .022, .034].forEach((o, k) => { if (t >= o) e = Math.max(e, Math.exp(-(t - o) * (k < 3 ? 180 : tail))); }); d[i] = N() * e; } biquad(d, 'bp', bp, 1.2, sr); };
  mk('Claps', 'clap1', 'Clap', .4, clap(1300, 18)); mk('Claps', 'clap2', 'Clap Wide', .6, clap(1000, 10)); mk('Claps', 'snap', 'Snap', .15, (d, n) => { for (let i = 0; i < n; i++) d[i] = N() * Math.exp(-i / sr * 70); biquad(d, 'bp', 2400, 2, sr); });
  const metal = (dec, n2) => (d, n) => { const fs = [205.3, 304.4, 369.6, 522.7, 540, 800]; for (let i = 0; i < n; i++) { const t = i / sr; let v = 0; fs.forEach(f => v += Math.sign(Math.sin(2 * Math.PI * f * 4 * t))); d[i] = (v / 6 * .6 + N() * .4 * n2) * Math.exp(-t * dec); } biquad(d, 'hp', 7000, .7, sr); };
  mk('Hats', 'hat1', 'Hat Closed', .09, metal(55, 1)); mk('Hats', 'hat2', 'Hat Open', .5, metal(7, 1), 60, {choke:1}); mk('Hats', 'hat3', 'Hat Tick', .04, metal(120, 1.4));
  mk('Hats', 'shaker', 'Shaker', .12, (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = N() * Math.min(1, t / .012) * Math.exp(-t * 35); } biquad(d, 'bp', 6500, 1.4, sr); });
  mk('Percs', 'rim', 'Rim', .08, (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.sin(2 * Math.PI * 1700 * t) * .6 + N() * .4) * Math.exp(-t * 70); } });
  mk('Percs', 'cowbell', 'Cowbell', .35, (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.sign(Math.sin(2 * Math.PI * 540 * t)) + Math.sign(Math.sin(2 * Math.PI * 800 * t))) * .5 * Math.exp(-t * 11); } biquad(d, 'bp', 700, 1.5, sr); });
  const tom = (f0, f1) => (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * 18)) / sr; d[i] = Math.sin(ph) * Math.exp(-t * 7); } };
  mk('Percs', 'tomlo', 'Tom Low', .5, tom(190, 95)); mk('Percs', 'tomhi', 'Tom High', .4, tom(300, 160)); mk('Percs', 'conga', 'Conga', .3, tom(420, 330));
  const e808 = (dec, drive, slide) => (d, n) => { let ph = 0; const f = 65.41; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * f * (1 + slide * Math.exp(-t * 30)) / sr; let v = Math.sin(ph) * Math.exp(-t * dec); v = Math.tanh(v * drive); d[i] = v * Math.min(1, t / .002); } };
  mk('808s', '808a', '808 Long', 2.2, e808(1.3, 1.6, 1.2), 36); mk('808s', '808b', '808 Short', .8, e808(4.5, 1.8, 1), 36); mk('808s', '808c', '808 Distorted', 1.8, e808(1.6, 4.5, 1.4), 36);
  mk('FX', 'crash', 'Crash', 2, (d, n) => { metal(1.8, 2)(d, n); }); mk('FX', 'ride', 'Ride', 1.2, metal(3.2, .5));
  mk('FX', 'riser', 'Riser', 2.5, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, u = t / 2.5; ph += 2 * Math.PI * (200 + 1800 * u * u) / sr; d[i] = (N() * .6 * u + Math.sin(ph) * .3 * u) * Math.min(1, (2.5 - t) * 20); } biquad(d, 'hp', 400, .7, sr); });
  mk('FX', 'impact', 'Impact', 2.5, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * (30 + 50 * Math.exp(-t * 6)) / sr; d[i] = Math.tanh((Math.sin(ph) * Math.exp(-t * 1.6) + N() * Math.exp(-t * 9) * .7) * 1.5); } });
  mk('FX', 'revcym', 'Reverse Cymbal', 2, (d, n) => { metal(1.8, 2)(d, n); d.reverse(); });
  return K;
}
let kitReady = false;
function loadKit() {
  if (kitReady) return; kitReady = true;
  kitSounds(SR).forEach(k => { const b = audio().createBuffer(1, k.data.length, SR); b.copyToChannel(k.data, 0); samples.set(k.id, {id:k.id, name:k.name, folder:k.folder, path:k.path, group:k.group, buf:b, kit:1, root:k.root, choke:k.choke}); });
}
async function loadUserSamples() {
  try { const all = await DT.idb.all('samples'); all.forEach(r => { if (!samples.has(r.id)) samples.set(r.id, {id:r.id, name:r.name, folder:r.folder, path:r.path, blob:r.blob, buf:null}); }); } catch (e) {}
}
async function bufOf(id) {
  const s = samples.get(id); if (!s) return null; if (s.buf) return s.buf; if (!s.blob) return null;
  try { s.buf = await audio().decodeAudioData(await s.blob.arrayBuffer()); } catch (e) { s.buf = null; s.bad = 1; }
  return s.buf;
}

/* ---------- synth ---------- */
const SYNTHS = {
  pluck:{n:'Pluck', wave:'sawtooth', uni:2, det:12, cut:1800, res:2, a:.002, d:.28, s:0, r:.15, fenv:3, sub:0, glide:0, drive:0, gain:.5},
  keys:{n:'Keys', wave:'triangle', uni:1, det:0, cut:3200, res:1, a:.004, d:.9, s:.3, r:.4, fenv:1, sub:.3, glide:0, drive:0, gain:.6},
  bell:{n:'Bell', wave:'sine', uni:2, det:1200, cut:7000, res:1, a:.002, d:1.4, s:0, r:1, fenv:0, sub:0, glide:0, drive:0, gain:.45},
  pad:{n:'Pad', wave:'sawtooth', uni:5, det:25, cut:1300, res:1, a:.6, d:1, s:.7, r:1.2, fenv:.5, sub:0, glide:0, drive:0, gain:.28},
  lead:{n:'Lead', wave:'square', uni:2, det:8, cut:3500, res:4, a:.01, d:.2, s:.7, r:.2, fenv:1, sub:0, glide:.05, drive:.3, gain:.35},
  supersaw:{n:'Supersaw', wave:'sawtooth', uni:7, det:35, cut:5200, res:1, a:.01, d:.3, s:.8, r:.3, fenv:.5, sub:0, glide:0, drive:0, gain:.2},
  bass:{n:'Bass', wave:'sawtooth', uni:1, det:0, cut:600, res:6, a:.005, d:.2, s:.6, r:.1, fenv:2, sub:.6, glide:0, drive:.4, gain:.5},
  b808:{n:'808 Glide', wave:'sine', uni:1, det:0, cut:9000, res:.7, a:.002, d:2.4, s:0, r:.25, fenv:0, sub:0, glide:.09, drive:2, gain:.7, penv:2.2},
  brass:{n:'Brass', wave:'sawtooth', uni:3, det:10, cut:900, res:2, a:.05, d:.4, s:.7, r:.25, fenv:2.5, sub:0, glide:0, drive:0, gain:.35},
  chip:{n:'Chip arp', wave:'square', uni:1, det:0, cut:9000, res:1, a:.001, d:.1, s:.5, r:.05, fenv:0, sub:0, glide:0, drive:0, gain:.3},
  reese:{n:'Reese bass', wave:'sawtooth', uni:4, det:22, cut:700, res:2, a:.01, d:.4, s:.9, r:.2, fenv:.6, sub:.5, glide:0, drive:.6, gain:.32},
  acid:{n:'Acid 303', wave:'sawtooth', uni:1, det:0, cut:450, res:14, a:.002, d:.18, s:.25, r:.08, fenv:5, sub:0, glide:.06, drive:.5, gain:.4},
  sub:{n:'Sub bass', wave:'sine', uni:1, det:0, cut:400, res:.7, a:.005, d:.5, s:.9, r:.15, fenv:0, sub:0, glide:.03, drive:.2, gain:.75},
  wobble:{n:'Growl bass', wave:'sawtooth', uni:3, det:15, cut:350, res:9, a:.005, d:.12, s:.4, r:.1, fenv:6, sub:.4, glide:0, drive:1.2, gain:.3},
  strings:{n:'Strings', wave:'sawtooth', uni:6, det:14, cut:2200, res:.8, a:.35, d:.8, s:.85, r:.9, fenv:.2, sub:0, glide:0, drive:0, gain:.22},
  choir:{n:'Choir pad', wave:'triangle', uni:6, det:18, cut:1500, res:3, a:.5, d:1, s:.8, r:1.4, fenv:.3, sub:0, glide:0, drive:0, gain:.3},
  organ:{n:'Organ', wave:'square', uni:2, det:1200, cut:3000, res:.7, a:.01, d:.1, s:1, r:.08, fenv:0, sub:.5, glide:0, drive:.2, gain:.25},
  flute:{n:'Flute', wave:'sine', uni:1, det:0, cut:5000, res:1, a:.08, d:.3, s:.8, r:.2, fenv:0, sub:0, glide:.02, drive:.1, gain:.5},
  kalimba:{n:'Kalimba', wave:'sine', uni:2, det:900, cut:8000, res:1, a:.001, d:.6, s:0, r:.5, fenv:0, sub:0, glide:0, drive:0, gain:.5},
  marimba:{n:'Marimba', wave:'triangle', uni:1, det:0, cut:4000, res:1, a:.001, d:.35, s:0, r:.25, fenv:1, sub:.2, glide:0, drive:0, gain:.6},
  hoover:{n:'Hoover', wave:'sawtooth', uni:7, det:45, cut:2400, res:3, a:.02, d:.3, s:.8, r:.3, fenv:1, sub:.3, glide:.12, drive:.6, gain:.2},
  futurebass:{n:'Future chords', wave:'sawtooth', uni:7, det:28, cut:4200, res:1, a:.03, d:.5, s:.6, r:.35, fenv:1.5, sub:0, glide:0, drive:0, gain:.18},
  trap:{n:'Trap lead', wave:'square', uni:3, det:12, cut:4800, res:2, a:.003, d:.25, s:.5, r:.2, fenv:1, sub:0, glide:.04, drive:.3, gain:.28},
  hardsaw:{n:'Hardstyle lead', wave:'sawtooth', uni:7, det:30, cut:6000, res:2, a:.005, d:.3, s:.9, r:.2, fenv:.4, sub:0, glide:0, drive:1.5, gain:.18},
  glass:{n:'Glass keys', wave:'sine', uni:2, det:1900, cut:9000, res:1, a:.002, d:1.2, s:.1, r:.9, fenv:0, sub:0, glide:0, drive:0, gain:.4},
  ep:{n:'Electric piano', wave:'triangle', uni:2, det:6, cut:2600, res:1.5, a:.003, d:1.1, s:.25, r:.5, fenv:1.2, sub:.2, glide:0, drive:.15, gain:.5},
  vox:{n:'Vocal chop', wave:'sawtooth', uni:2, det:5, cut:1100, res:12, a:.01, d:.2, s:.4, r:.12, fenv:2, sub:0, glide:.03, drive:0, gain:.35},
  lofi:{n:'Lo-fi keys', wave:'triangle', uni:2, det:9, cut:1400, res:1, a:.008, d:.8, s:.3, r:.4, fenv:.4, sub:.2, glide:0, drive:.3, gain:.5},
  stab:{n:'House stab', wave:'square', uni:4, det:18, cut:1800, res:4, a:.002, d:.16, s:0, r:.1, fenv:3, sub:0, glide:0, drive:.2, gain:.3}
};
function shaperCurve(k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * (1 + k * 4)) / Math.tanh(1 + k * 4); } return c; }
function synthVoice(ctx, dest, P, when, note, vel, dur, from) {
  const f = 440 * Math.pow(2, (note - 69) / 12), out = ctx.createGain(), fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = P.res || 1;
  const end = when + Math.max(.02, dur), U = Math.max(1, P.uni | 0), oscs = [];
  for (let u = 0; u < U; u++) {
    const o = ctx.createOscillator(); o.type = P.wave; const ff = P.wave === 'sine' && P.det >= 600 && u ? f * (u === 1 ? 2.76 : 5.4) : f;
    if (from && P.glide) { o.frequency.setValueAtTime(440 * Math.pow(2, (from - 69) / 12), when); o.frequency.exponentialRampToValueAtTime(ff, when + P.glide); } else o.frequency.setValueAtTime(ff * (P.penv || 1), when);
    if (P.penv && !(from && P.glide)) o.frequency.exponentialRampToValueAtTime(ff, when + .045);
    if (U > 1 && !(P.wave === 'sine' && P.det >= 600)) o.detune.value = (u - (U - 1) / 2) / ((U - 1) / 2) * P.det;
    const og = ctx.createGain(); og.gain.value = (P.wave === 'sine' && P.det >= 600 && u) ? .25 : 1 / Math.sqrt(U); o.connect(og); og.connect(fl); oscs.push(o);
  }
  if (P.sub) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f / 2; const g = ctx.createGain(); g.gain.value = P.sub; o.connect(g); g.connect(fl); oscs.push(o); }
  const cut = Math.min(18000, P.cut); fl.frequency.setValueAtTime(Math.min(18000, cut * (1 + (P.fenv || 0) * 3)), when); fl.frequency.exponentialRampToValueAtTime(Math.max(40, cut), when + Math.max(.02, P.d));
  let last = fl; if (P.drive) { const sh = ctx.createWaveShaper(); sh.curve = shaperCurve(P.drive); last.connect(sh); last = sh; }
  last.connect(out); out.connect(dest);
  const pk = vel * (P.gain ?? .5), sus = pk * (P.s ?? 0), g = out.gain;
  g.setValueAtTime(0, when); g.linearRampToValueAtTime(pk, when + Math.max(.001, P.a)); g.setTargetAtTime(sus, when + Math.max(.001, P.a), Math.max(.01, P.d / 3));
  g.cancelScheduledValues(end); g.setValueAtTime(P.s ? sus : pk * Math.exp(-(dur - P.a) / Math.max(.01, P.d / 3)), end); g.setTargetAtTime(0, end, Math.max(.005, P.r / 3));
  oscs.forEach(o => { o.start(when); o.stop(end + P.r * 2 + .05); });
  return out;
}

/* ---------- mixer effects ---------- */
const FXT = {
  eq:{n:'EQ', p:[['low','Low',-18,18,0],['mid','Mid',-18,18,0],['high','High',-18,18,0],['midf','Mid freq',200,5000,1000]]},
  filter:{n:'Filter', p:[['type','Type (0 LP, 1 HP, 2 BP)',0,2,0],['freq','Cutoff',40,18000,2500],['q','Resonance',.3,18,1]]},
  comp:{n:'Compressor', p:[['thr','Threshold',-60,0,-18],['ratio','Ratio',1,20,4],['att','Attack',.001,.3,.01],['rel','Release',.02,1,.2],['make','Makeup',0,4,1.4]]},
  dist:{n:'Distortion', p:[['drive','Drive',0,1,.4],['mix','Mix',0,1,.6]]},
  crush:{n:'Bitcrusher', p:[['bits','Bits',2,12,6],['mix','Mix',0,1,.7]]},
  delay:{n:'Delay', p:[['time','Time (beats)',.125,1,.375],['fb','Feedback',0,.92,.35],['mix','Mix',0,1,.3]]},
  reverb:{n:'Reverb', p:[['size','Size (s)',.2,6,2.2],['mix','Mix',0,1,.3]]},
  chorus:{n:'Chorus', p:[['rate','Rate',.05,5,.8],['depth','Depth',0,1,.5],['mix','Mix',0,1,.5]]},
  limiter:{n:'Limiter', p:[['ceil','Ceiling',-12,0,-.8],['gain','Input gain',0,4,1.2]]},
  pump:{n:'Sidechain pump', p:[['depth','Depth',0,1,.8],['rel','Release (beat)',.1,1,.55],['curve','Curve',.5,4,2]]},
  phaser:{n:'Phaser', p:[['rate','Rate',.05,8,.5],['depth','Depth',0,1,.7],['fb','Feedback',0,.9,.5],['mix','Mix',0,1,.5]]},
  flanger:{n:'Flanger', p:[['rate','Rate',.05,5,.25],['depth','Depth',0,1,.6],['fb','Feedback',0,.9,.6],['mix','Mix',0,1,.5]]},
  tremolo:{n:'Tremolo', p:[['rate','Rate (per beat)',.25,8,2],['depth','Depth',0,1,.6]]},
  autopan:{n:'Auto pan', p:[['rate','Rate (per beat)',.125,4,.5],['depth','Width',0,1,.8]]},
  wide:{n:'Stereo widener', p:[['width','Width',0,1,.6]]},
  gate:{n:'Trance gate', p:[['rate','Steps per beat',1,8,4],['depth','Depth',0,1,.9],['duty','Length',.1,.9,.5]]}
};
const beatS = () => 60 / (S ? S.bpm : 120);
// a looping shape, one cycle long, that drives a gain or pan, kept in step with the song when it plays
function shapeLoop(ctx, target, len, fn) {
  let src = null;
  const make = () => { const n = Math.max(32, Math.round(ctx.sampleRate * len())), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = fn(i / n); return b; };
  const sync = t => { try { src && src.stop(); } catch (e) {} src = ctx.createBufferSource(); src.buffer = make(); src.loop = true; src.connect(target); const L = len(), now = ctx.currentTime; if (t >= now) src.start(t); else src.start(now, ((now - t) % L + L) % L); };
  return {sync};
}
function impulse(ctx, secs) { const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); } return b; }
function makeFx(ctx, f) {
  const p = f.p, input = ctx.createGain(), output = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain();
  const wire = (mix, first, lastNode) => { input.connect(dry); dry.connect(output); input.connect(first); lastNode.connect(wet); wet.connect(output); dry.gain.value = 1 - mix; wet.gain.value = mix; };
  let set = () => {};
  switch (f.type) {
    case 'eq': { const l = ctx.createBiquadFilter(), m = ctx.createBiquadFilter(), h = ctx.createBiquadFilter(); l.type = 'lowshelf'; l.frequency.value = 180; m.type = 'peaking'; m.Q.value = .9; h.type = 'highshelf'; h.frequency.value = 5000; input.connect(l); l.connect(m); m.connect(h); h.connect(output); set = q => { l.gain.value = q.low; m.gain.value = q.mid; m.frequency.value = q.midf; h.gain.value = q.high; }; break; }
    case 'filter': { const b = ctx.createBiquadFilter(); input.connect(b); b.connect(output); set = q => { b.type = ['lowpass','highpass','bandpass'][Math.round(q.type)] || 'lowpass'; b.frequency.value = q.freq; b.Q.value = q.q; }; break; }
    case 'comp': { const c = ctx.createDynamicsCompressor(), mk = ctx.createGain(); input.connect(c); c.connect(mk); mk.connect(output); set = q => { c.threshold.value = q.thr; c.ratio.value = q.ratio; c.attack.value = q.att; c.release.value = q.rel; mk.gain.value = q.make; }; break; }
    case 'dist': { const s = ctx.createWaveShaper(); s.oversample = '2x'; wire(p.mix, s, s); set = q => { s.curve = shaperCurve(q.drive * 3); dry.gain.value = 1 - q.mix; wet.gain.value = q.mix; }; break; }
    case 'crush': { const s = ctx.createWaveShaper(); wire(p.mix, s, s); set = q => { const n = 4096, c = new Float32Array(n), steps = Math.pow(2, Math.round(q.bits)); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.round(x * steps / 2) / (steps / 2); } s.curve = c; dry.gain.value = 1 - q.mix; wet.gain.value = q.mix; }; break; }
    case 'delay': { const d = ctx.createDelay(4), fb = ctx.createGain(); d.connect(fb); fb.connect(d); wire(p.mix, d, d); set = q => { d.delayTime.value = q.time * 60 / (S ? S.bpm : 120); fb.gain.value = q.fb; dry.gain.value = 1; wet.gain.value = q.mix; }; break; }
    case 'reverb': { const cv = ctx.createConvolver(); let sz = 0; wire(p.mix, cv, cv); set = q => { if (Math.abs(sz - q.size) > .05) { cv.buffer = impulse(ctx, q.size); sz = q.size; } dry.gain.value = 1 - q.mix * .5; wet.gain.value = q.mix; }; break; }
    case 'chorus': { const d = ctx.createDelay(.1), lfo = ctx.createOscillator(), dg = ctx.createGain(); d.delayTime.value = .02; lfo.connect(dg); dg.connect(d.delayTime); lfo.start(); wire(p.mix, d, d); set = q => { lfo.frequency.value = q.rate; dg.gain.value = .008 * q.depth; dry.gain.value = 1 - q.mix * .5; wet.gain.value = q.mix; }; break; }
    case 'limiter': { const g = ctx.createGain(), c = ctx.createDynamicsCompressor(), o2 = ctx.createGain(); c.knee.value = 0; c.ratio.value = 20; c.attack.value = .002; c.release.value = .08; input.connect(g); g.connect(c); c.connect(o2); o2.connect(output); set = q => { g.gain.value = q.gain; c.threshold.value = q.ceil - 2; o2.gain.value = Math.pow(10, q.ceil / 20) / Math.pow(10, (q.ceil - 2) / 20) * .98; }; break; }
    case 'pump': case 'tremolo': case 'gate': {
      const vca = ctx.createGain(); vca.gain.value = 0; input.connect(vca); vca.connect(output); let q0 = p;
      const shape = x => { const q = q0; if (f.type === 'pump') { const r = clamp(x / q.rel, 0, 1); return 1 - q.depth * (1 - Math.pow(r, 1 / q.curve)); } if (f.type === 'tremolo') { const ph = (x * q.rate) % 1; return 1 - q.depth * (.5 - .5 * Math.cos(ph * 2 * Math.PI)); } const ph = (x * q.rate) % 1; return ph < q.duty ? 1 : 1 - q.depth; };
      const L = shapeLoop(ctx, vca.gain, beatS, shape); let last = ctx.currentTime;
      set = q => { q0 = q; L.sync(last); }; L.sync(last);
      return {input, output, set, sync:t => { last = t; L.sync(t); }};
    }
    case 'autopan': {
      const pn = ctx.createStereoPanner(); pn.pan.value = 0; input.connect(pn); pn.connect(output); let q0 = p, last = ctx.currentTime;
      const L = shapeLoop(ctx, pn.pan, () => beatS() / q0.rate, x => Math.sin(x * 2 * Math.PI) * q0.depth);
      set = q => { q0 = q; L.sync(last); }; L.sync(last);
      return {input, output, set, sync:t => { last = t; L.sync(t); }};
    }
    case 'phaser': {
      const ap = [0, 1, 2, 3].map(() => { const b = ctx.createBiquadFilter(); b.type = 'allpass'; b.Q.value = .7; return b; }), fb = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      ap.reduce((a, b) => (a.connect(b), b)); ap[3].connect(fb); fb.connect(ap[0]); lfo.connect(lg); ap.forEach(b => { b.frequency.value = 900; lg.connect(b.frequency); }); lfo.start(); wire(p.mix, ap[0], ap[3]);
      set = q => { lfo.frequency.value = q.rate; lg.gain.value = 800 * q.depth; fb.gain.value = q.fb; dry.gain.value = 1 - q.mix * .5; wet.gain.value = q.mix; }; break;
    }
    case 'flanger': {
      const d = ctx.createDelay(.05), fb = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); d.delayTime.value = .004; d.connect(fb); fb.connect(d); lfo.connect(lg); lg.connect(d.delayTime); lfo.start(); wire(p.mix, d, d);
      set = q => { lfo.frequency.value = q.rate; lg.gain.value = .003 * q.depth; fb.gain.value = q.fb; dry.gain.value = 1 - q.mix * .5; wet.gain.value = q.mix; }; break;
    }
    case 'wide': {
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2), dl = ctx.createDelay(.05), side = ctx.createGain();
      input.connect(dry); dry.connect(output); input.connect(sp); sp.connect(mg, 0, 0); sp.connect(dl, 1); dl.connect(mg, 0, 1); mg.connect(side); side.connect(output);
      set = q => { dl.delayTime.value = .004 + q.width * .014; dry.gain.value = 1 - q.width * .5; side.gain.value = q.width * .6; }; break;
    }
    default: input.connect(output);
  }
  set(p); return {input, output, set};
}
const fxDefaults = t => Object.fromEntries(FXT[t].p.map(([k,, , , d]) => [k, d]));

/* ---------- song ---------- */
function newChannel(name, sid, extra) { return Object.assign({id:uid('ch'), name, kind:'sample', sid, synth:null, vol:.8, pan:0, pitch:0, mute:false, solo:false, mix:0, root:60, oneshot:true}, extra || {}); }
function synthChannel(key) { const P = SYNTHS[key]; return newChannel(P.n, null, {kind:'synth', synth:Object.assign({}, P), preset:key, root:60, oneshot:false}); }
function blankSong() {
  const k = newChannel('Kick', 'kit:kick2', {mix:1}), c = newChannel('Clap', 'kit:clap1', {mix:2}), h = newChannel('Hat', 'kit:hat1', {mix:3, vol:.55}), b = newChannel('808', 'kit:808a', {mix:4, root:36, oneshot:false, choke:1}), m = synthChannel('pluck'); m.mix = 5; m.vol = .6;
  const p1 = {id:uid('pt'), name:'Drums', len:16, color:COLORS[0], steps:{}, notes:{}}, p2 = {id:uid('pt'), name:'Melody', len:32, color:COLORS[5], steps:{}, notes:{}};
  const S16 = a => a.split('').map(x => x === 'x' ? 1 : x === 'o' ? .6 : 0);
  p1.steps[k.id] = S16('x.....x...x.....'); p1.steps[c.id] = S16('....x.......x...'); p1.steps[h.id] = S16('x.x.xoxox.x.xxxo');
  p1.notes[b.id] = [{s:0, n:36, l:6, v:1}, {s:6, n:36, l:4, v:.9}, {s:10, n:39, l:6, v:1}];
  const mel = [[0,63],[3,67],[6,70],[8,72],[11,70],[14,67],[16,63],[19,65],[22,67],[24,70],[27,67],[30,65]];
  p2.notes[m.id] = mel.map(([s, n]) => ({s, n, l:2, v:.85}));
  const mixer = [{name:'Master', vol:.9, pan:0, mute:false, fx:[{type:'limiter', p:fxDefaults('limiter')}]}];
  for (let i = 1; i <= 8; i++) mixer.push({name:'Insert ' + i, vol:.85, pan:0, mute:false, fx:[]});
  mixer[1].name = 'Kick'; mixer[2].name = 'Clap'; mixer[3].name = 'Hats'; mixer[4].name = '808'; mixer[5].name = 'Melody'; mixer[5].fx.push({type:'reverb', p:fxDefaults('reverb')}, {type:'delay', p:fxDefaults('delay')});
  mixer[4].fx.push({type:'dist', p:{drive:.25, mix:.4}});
  return {id:'s' + Date.now(), name:'First beat', bpm:140, swing:0, created:Date.now(), updated:Date.now(), ver:1, channels:[k, c, h, b, m], patterns:[p1, p2], cur:p1.id, mode:'song',
    playlist:{tracks:Array.from({length:8}, (_, i) => ({id:'pl' + i, name:'Track ' + (i + 1), mute:false})), clips:[{id:uid('cl'), t:0, k:'pat', ref:p1.id, s:0, l:64}, {id:uid('cl'), t:1, k:'pat', ref:p2.id, s:32, l:32}]}, mixer};
}
const pat = () => S.patterns.find(p => p.id === S.cur) || S.patterns[0];
const chan = id => S.channels.find(c => c.id === id);
const sd = () => 60 / S.bpm / 4;
const songLen = () => Math.max(16, ...S.playlist.clips.map(c => c.s + c.l));
const swOff = k => (k % 2 === 1 ? S.swing * sd() * .5 : 0);

/* ---------- history, saving ---------- */
const snap = () => JSON.stringify(S);
function push() { hist.push(snap()); if (hist.length > 80) hist.shift(); fut.length = 0; }
function undo() { if (!hist.length) { toast('Nothing to undo.'); return; } fut.push(snap()); S = JSON.parse(hist.pop()); rebuild(); renderAll(); dirty(); }
function redo() { if (!fut.length) { toast('Nothing to redo.'); return; } hist.push(snap()); S = JSON.parse(fut.pop()); rebuild(); renderAll(); dirty(); }
function dirty() { S.updated = Date.now(); const t = $('#muSaved'); if (t) t.textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(saveSong, 600); }
async function saveSong() { clearTimeout(saveT); if (!S) return; try { await DT.idb.put('songs', JSON.parse(snap())); const t = $('#muSaved'); if (t) t.textContent = 'Saved'; } catch (e) { const t = $('#muSaved'); if (t) t.textContent = 'Not saved'; } }

/* ---------- audio graph ---------- */
function buildGraph(ctx, dest, offline) {
  const g = {ins:[], ch:new Map(), an:[]};
  S.mixer.forEach((m, i) => {
    const input = ctx.createGain(); let node = input; const fx = [];
    m.fx.forEach(f => { if (f.off) { fx.push(null); return; } const x = makeFx(ctx, f); node.connect(x.input); node = x.output; fx.push(x); });
    const pan = ctx.createStereoPanner(); pan.pan.value = m.pan; const fader = ctx.createGain(); fader.gain.value = m.mute ? 0 : m.vol; node.connect(pan); pan.connect(fader);
    let an = null; if (!offline) { an = ctx.createAnalyser(); an.fftSize = 512; fader.connect(an); }
    g.ins[i] = {input, pan, fader, fx, an};
  });
  g.ins.forEach((s, i) => { if (i === 0) s.fader.connect(dest); else s.fader.connect(g.ins[0].input); });
  const anySolo = S.channels.some(c => c.solo);
  S.channels.forEach(c => { const v = ctx.createGain(); v.gain.value = (c.mute || (anySolo && !c.solo)) ? 0 : c.vol; const p = ctx.createStereoPanner(); p.pan.value = c.pan; v.connect(p); p.connect((g.ins[c.mix] || g.ins[0]).input); g.ch.set(c.id, {v, p}); });
  return g;
}
function rebuild() {
  if (!ac || !S) return; if (G) { G.ins.forEach(s => { try { s.fader.disconnect(); } catch (e) {} }); G.ch.forEach(c => { try { c.p.disconnect(); } catch (e) {} }); }
  G = buildGraph(ac, ac.destination, false);
}
function chGains() { if (!G) return; const anySolo = S.channels.some(c => c.solo); S.channels.forEach(c => { const n = G.ch.get(c.id); if (n) { n.v.gain.value = (c.mute || (anySolo && !c.solo)) ? 0 : c.vol; n.p.pan.value = c.pan; } }); S.mixer.forEach((m, i) => { const s = G.ins[i]; if (s) { s.fader.gain.value = m.mute ? 0 : m.vol; s.pan.pan.value = m.pan; } }); }
function trigger(ctx, g, ch, when, note, vel, dur, live) {
  const n = g.ch.get(ch.id); if (!n) return;
  if (ch.kind === 'synth') { const last = live ? prevVoice.get(ch.id) : null; synthVoice(ctx, n.v, ch.synth, when, note, vel, dur, ch.synth.glide && last && last.end > when - .02 ? last.note : null); if (live) prevVoice.set(ch.id, {note, end:when + dur}); return; }
  const s = samples.get(ch.sid); if (!s || !s.buf) return;
  const src = ctx.createBufferSource(), vg = ctx.createGain(); src.buffer = s.buf; src.playbackRate.value = Math.pow(2, (note - ch.root + ch.pitch) / 12);
  vg.gain.value = vel; src.connect(vg); vg.connect(n.v); src.start(when);
  if (!ch.oneshot) { vg.gain.setValueAtTime(vel, when + dur); vg.gain.linearRampToValueAtTime(0, when + dur + .04); src.stop(when + dur + .06); }
  if (ch.choke && live) { const pv = prevVoice.get(ch.id); if (pv && pv.vg && pv.when < when) { try { pv.vg.gain.setValueAtTime(pv.vel, when - .004); pv.vg.gain.linearRampToValueAtTime(0, when); pv.src.stop(when + .01); } catch (e) {} } prevVoice.set(ch.id, {vg, src, vel, when}); }
}
function patStep(ctx, g, P, k, when, live, trackMute) {
  if (trackMute) return; const D = sd();
  S.channels.forEach(ch => {
    const v = P.steps[ch.id] && P.steps[ch.id][k]; if (v) trigger(ctx, g, ch, when, ch.root, v, D * (ch.kind === 'synth' ? 2 : 4), live);
    const ns = P.notes[ch.id]; if (ns) ns.forEach(nt => { if (nt.s >= k && nt.s < k + 1) trigger(ctx, g, ch, when + (nt.s - k) * D, nt.n, nt.v, nt.l * D, live); });
  });
}
function schedule(ctx, g, kAbs, when, mode, live, first) {
  if (mode === 'pat') { const P = pat(); patStep(ctx, g, P, kAbs % P.len, when, live); }
  else {
    const L = songLen(), k = kAbs % L;
    S.playlist.clips.forEach(c => {
      const tm = (S.playlist.tracks[c.t] || {}).mute; if (tm || k < c.s || k >= c.s + c.l) return;
      if (c.k === 'pat') { const P = S.patterns.find(p => p.id === c.ref); if (P) patStep(ctx, g, P, (k - c.s) % P.len, when, live); }
      else if (c.k === 'audio' && (k === c.s || (first && k > c.s))) { const s = samples.get(c.ref); if (!s || !s.buf) return; const src = ctx.createBufferSource(), vg = ctx.createGain(); src.buffer = s.buf; vg.gain.value = c.vol ?? 1; src.connect(vg); vg.connect(g.ins[c.mix || 0].input); const off = (k - c.s + (c.o || 0)) * sd(); const len = (c.s + c.l - k) * sd(); if (off < s.buf.duration) { src.start(when, off, Math.min(len, s.buf.duration - off)); } }
    });
  }
  if (live && metro && kAbs % 4 === 0) { const o = ctx.createOscillator(), gg = ctx.createGain(); o.frequency.value = kAbs % 16 === 0 ? 1600 : 1100; gg.gain.setValueAtTime(.25, when); gg.gain.exponentialRampToValueAtTime(.001, when + .05); o.connect(gg); gg.connect(ctx.destination); o.start(when); o.stop(when + .06); }
}
async function prepare() { loadKit(); const ids = new Set(S.channels.filter(c => c.kind === 'sample' && c.sid).map(c => c.sid)); S.playlist.clips.filter(c => c.k === 'audio').forEach(c => ids.add(c.ref)); await Promise.all([...ids].map(bufOf)); }
function loopLen() { return S.mode === 'pat' ? pat().len : songLen(); }
async function play() {
  if (playing || !S) return; audio().resume(); await prepare(); if (!G) rebuild();
  playing = true; startStep = Math.floor(posStep) % loopLen(); nextStep = startStep; t0 = ac.currentTime + .06; prevVoice.clear();
  G.ins.forEach(s2 => s2.fx.forEach(x => x && x.sync && x.sync(t0 - startStep * sd())));
  let first = true;
  const tick = () => { if (!playing) return; const D = sd(); while (t0 + (nextStep - startStep) * D + swOff(nextStep) < ac.currentTime + .14) { schedule(ac, G, nextStep, t0 + (nextStep - startStep) * D + swOff(nextStep), S.mode, true, first); first = false; nextStep++; } };
  tick(); timer = setInterval(tick, 25); setPlayUI(); raf = requestAnimationFrame(frame);
}
function stop(reset) { if (!playing && !reset) return; playing = false; clearInterval(timer); cancelAnimationFrame(raf); if (G) { const old = G; old.ins.forEach(s => { try { s.fader.gain.setTargetAtTime(0, ac.currentTime, .01); } catch (e) {} }); setTimeout(() => { try { old.ins.forEach(s => s.fader.disconnect()); } catch (e) {} }, 120); G = null; rebuild(); } if (reset) posStep = 0; setPlayUI(); drawHeads(); }
function restartIfPlaying() { if (playing) { const p = curPos(); stop(); posStep = p; play(); } }
function curPos() { if (!playing) return posStep; return startStep + (ac.currentTime - t0) / sd(); }
function setPlayUI() { const b = $('#muPlay'); if (b) { b.innerHTML = `<svg class="i"><use href="#${playing ? 'pause' : 'play'}"/></svg>`; b.setAttribute('aria-label', playing ? 'Pause' : 'Play'); } }
function frame() { if (!playing) return; drawHeads(); meters(); raf = requestAnimationFrame(frame); }
function drawHeads() {
  const p = curPos(), L = loopLen(), k = ((p % L) + L) % L, bar = Math.floor(k / 16) + 1, beat = Math.floor((k % 16) / 4) + 1, s16 = Math.floor(k % 4) + 1;
  const tt = $('#muTime'); if (tt) tt.innerHTML = `<b>${bar}:${beat}:${s16}</b>`;
  const P = pat(), pk = Math.floor((S.mode === 'pat' ? k : patPosInSong(k)) ?? -1);
  $$('#rack .step.now').forEach(e => e.classList.remove('now')); if (pk >= 0) $$(`#rack .step[data-s="${pk}"]`).forEach(e => e.classList.add('now'));
  const ph = $('#plHead'); if (ph) ph.style.transform = `translateX(${(S.mode === 'song' ? k : -99) * plZoom / 4}px)`;
  const rh = $('#prHead'); if (rh) { const rp = S.mode === 'pat' ? k : patPosInSong(k); rh.style.transform = `translateX(${rp == null ? -99 : rp * CW()}px)`; }
}
function patPosInSong(k) { const c = S.playlist.clips.find(c => c.k === 'pat' && c.ref === S.cur && k >= c.s && k < c.s + c.l); if (!c) return null; return (k - c.s) % pat().len; }
function meters() {
  if (!G || dock !== 'mixer') return; const buf = new Float32Array(512);
  $$('#mixer canvas.meter').forEach(cv => { const s = G.ins[+cv.dataset.i]; if (!s || !s.an) return; s.an.getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v)); const g = cv.getContext('2d'), h = cv.height, w = cv.width; g.clearRect(0, 0, w, h); const lv = Math.min(1, pk); const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#3ddc84'); gr.addColorStop(.7, '#ffd166'); gr.addColorStop(1, '#ff4f6e'); g.fillStyle = gr; g.fillRect(0, h * (1 - lv), w, h * lv); });
}

/* ---------- offline render and export ---------- */
async function renderAudio(which, loops) {
  await prepare(); const D = sd(), L = which === 'song' ? songLen() : pat().len * (loops || 4), tail = 2.5;
  const ctx = new OfflineAudioContext(2, Math.ceil((L * D + tail) * SR), SR); const g = buildGraph(ctx, ctx.destination, true);
  const save = new Map(prevVoice); prevVoice.clear();
  for (let k = 0; k < L; k++) schedule(ctx, g, k, k * D + swOff(k) + .01, which === 'song' ? 'song' : 'pat', false, k === 0);
  prevVoice.clear(); save.forEach((v, k) => prevVoice.set(k, v));
  return ctx.startRendering();
}
const safe = () => (S.name || 'beat').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'beat';
async function exportDlg() {
  stop(); const caps = await DT.exp.caps(); const hasSong = S.playlist.clips.length > 0;
  DT.openDlg(`<div class="head"><div><h2>Export audio</h2><p class="lede">Renders offline at 48 kHz, faster than real time, with every mixer effect.</p></div><button class="btn sm" data-close>Close</button></div>
  <div class="expbox" id="mxbox"><div class="frow4" style="grid-template-columns:repeat(3,minmax(0,1fr))">
  <label class="ffield"><span>What</span><select class="sel2" id="mxW">${hasSong ? '<option value="song">Whole song (playlist)</option>' : ''}<option value="pat">Current pattern, looped</option></select></label>
  <label class="ffield"><span>Loops</span><select class="sel2" id="mxL"><option>1</option><option>2</option><option selected>4</option><option>8</option></select></label>
  <label class="ffield"><span>Format</span><select class="sel2" id="mxF"><option value="wav">WAV 16-bit</option>${caps.aac ? '<option value="m4a">AAC (MP4 audio)</option>' : ''}</select></label></div>
  <div class="row"><button class="btn pri" id="mxGo"><svg class="i"><use href="#download"/></svg>Export</button></div></div>`);
  $('#mxGo').onclick = async () => {
    const w = $('#mxW').value, l = +$('#mxL').value, f = $('#mxF').value; $('#mxbox').innerHTML = '<p class="k">Rendering…</p><div class="prog"><i style="width:40%"></i></div>';
    try {
      const buf = await renderAudio(w, l); let blob, name;
      if (f === 'm4a') { const r = await DT.exp.audioFile(buf); blob = r.blob; name = safe() + '.m4a'; } else { blob = DT.exp.wav(buf); name = safe() + '.wav'; }
      $('#mxbox').innerHTML = `<p><b>Your beat is ready.</b> ${esc(name)}, ${(blob.size / 1e6).toFixed(1)} MB, ${buf.duration.toFixed(1)} seconds.</p><div class="row"><button class="btn pri" id="mxSave"><svg class="i"><use href="#download"/></svg>Save</button></div>${f === 'wav' && !window.detrimDesktop ? '<p class="k">In the browser the WAV comes inside a .zip. The desktop app saves the .wav directly.</p>' : ''}`;
      $('#mxSave').onclick = () => DT.saveFile(name, blob);
    } catch (e) { $('#mxbox').innerHTML = `<p class="lockline">Export failed: ${esc(e.message || e)}</p>`; }
  };
}
async function sendToVideo() {
  stop(); toast('Rendering your beat…', 6000);
  try { const buf = await renderAudio(S.playlist.clips.length ? 'song' : 'pat', 4); const blob = DT.exp.wav(buf); await saveSong(); DT.ed.addAudioBlob(blob, safe() + '.wav'); }
  catch (e) { toast('Could not render the beat: ' + (e.message || e)); }
}

/* ---------- import samples ---------- */
const AUD = /\.(wav|mp3|ogg|flac|aif|aiff|m4a|aac|webm)$/i;
async function importFiles(files, folderName) {
  const list = [...files].filter(f => AUD.test(f.name) || (f.type || '').startsWith('audio')); if (!list.length) { toast('No audio files found there.'); return; }
  let n = 0; toast(`Importing ${list.length} sounds…`, 15000);
  for (const f of list) {
    const rel = f.webkitRelativePath || f._path || ((folderName || 'Imported') + '/' + f.name), parts = rel.split('/'), id = 'u:' + uid('');
    const rec = {id, name:f.name.replace(/\.\w+$/, ''), folder:parts[0], path:rel.replace(/\/[^/]+$/, '') + '/' + f.name.replace(/\.\w+$/, ''), blob:f};
    try { await DT.idb.put('samples', rec); } catch (e) {}
    samples.set(id, Object.assign({buf:null}, rec)); n++;
  }
  openFolders.add(list[0] && (list[0].webkitRelativePath || list[0]._path || '').split('/')[0]);
  renderBrowser(); toast(`${n} sound${n === 1 ? "" : "s"} imported. Drag them into the Channel rack or the Playlist.`);
}
async function readEntries(entry, path, out) {
  if (entry.isFile) { await new Promise(r => entry.file(f => { f._path = path + f.name; out.push(f); r(); }, r)); return; }
  if (entry.isDirectory) { const rd = entry.createReader(); let batch; do { batch = await new Promise(r => rd.readEntries(r, () => r([]))); for (const e of batch) await readEntries(e, path + entry.name + '/', out); } while (batch.length); }
}

/* ---------- UI: shell ---------- */
const CW = () => 26;
function knob(attr, v, min, max, title) { const t = clamp((v - min) / (max - min), 0, 1); return `<span class="knob" ${attr} data-min="${min}" data-max="${max}" data-v="${v}" title="${esc(title)}: ${Math.round(v * 100) / 100}" style="--v:${t}" tabindex="0" role="slider" aria-label="${esc(title)}" aria-valuenow="${v}"></span>`; }
function shell() {
  $('#mu').innerHTML = `<header class="edtop mutop">
    <button class="ib" id="muBack" title="Back to launcher" aria-label="Back to launcher"><svg class="i"><use href="#home"/></svg></button>
    <svg class="mark sm"><use href="#mark"/></svg>
    <select id="muSong" class="sel2 songsel" aria-label="Song"></select>
    <input id="muName" class="pname" aria-label="Song name">
    <span class="saved" id="muSaved">Saved</span>
    <span class="sp"></span>
    <div class="seg modeseg" role="group" aria-label="Play mode"><button data-mode="pat" title="Pattern mode (L)">Pattern</button><button data-mode="song" title="Song mode (L)">Song</button></div>
    <button class="ib" id="muStop" title="Stop and go to start" aria-label="Stop"><svg class="i"><use href="#stop"/></svg></button>
    <button class="ib play" id="muPlay" title="Play (Space)" aria-label="Play"><svg class="i"><use href="#play"/></svg></button>
    <span class="lcd" id="muTime"><b>1:1:1</b></span>
    <label class="lcd bpm" title="Tempo. Drag or type."><input id="muBpm" type="number" min="40" max="240" aria-label="Tempo in BPM"><span>BPM</span></label>
    <label class="mini2" title="Swing">Swing<input type="range" id="muSwing" min="0" max=".7" step=".01" aria-label="Swing"></label>
    <button class="ib" id="muMetro" title="Metronome" aria-label="Metronome" aria-pressed="false"><svg class="i"><use href="#target"/></svg></button>
    <span class="sp"></span>
    <button class="ib" id="muUndo" title="Undo (Ctrl+Z)" aria-label="Undo"><svg class="i"><use href="#undo"/></svg></button>
    <button class="ib" id="muRedo" title="Redo (Ctrl+Y)" aria-label="Redo"><svg class="i"><use href="#redo"/></svg></button>
    <button class="btn sm" id="muExport"><svg class="i"><use href="#download"/></svg>Export</button>
    <button class="btn pri sm" id="muSend"><svg class="i"><use href="#film"/></svg>Send to video</button>
  </header>
  <div class="dawbody">
    <aside class="brow"><div class="libhead"><label class="lsearch"><svg class="i"><use href="#search"/></svg><input id="brQ" type="search" placeholder="Search sounds" aria-label="Search sounds"></label></div>
      <div class="brbtns"><button class="btn sm" id="brFolder"><svg class="i"><use href="#folder"/></svg>Import folder</button><button class="btn sm" id="brFiles"><svg class="i"><use href="#upload"/></svg>Files</button></div>
      <div class="brtree" id="brTree"></div>
      <input type="file" id="brFolderIn" webkitdirectory directory multiple hidden><input type="file" id="brFilesIn" accept="audio/*,.wav,.mp3,.ogg,.flac,.aif,.aiff" multiple hidden></aside>
    <section class="dawmain">
      <div class="playlist" id="playlist"></div>
      <div class="split" id="muSplit" title="Drag to resize"></div>
      <div class="dock"><nav class="docktabs" id="dockTabs"><button data-dock="rack">Channel rack<kbd>F6</kbd></button><button data-dock="roll">Piano roll<kbd>F7</kbd></button><button data-dock="mixer">Mixer<kbd>F9</kbd></button><span class="sp"></span><span class="hint" id="dockHint"></span></nav><div class="dockbody" id="dockBody"></div></div>
    </section>
  </div>`;
}

/* ---------- browser ---------- */
const openFolders = new Set(['DeTrim Kits']);
function renderBrowser() {
  const q = ($('#brQ').value || '').trim().toLowerCase(), all = [...samples.values()].filter(s => !q || (s.path + ' ' + s.name).toLowerCase().includes(q));
  const tree = {}; all.forEach(s => { const parts = s.path.split('/'); parts.pop(); let node = tree; parts.forEach(p => { node[p] = node[p] || {}; node = node[p]; }); (node._ = node._ || []).push(s); });
  const walk = (node, path, depth) => Object.keys(node).filter(k => k !== '_').sort((a, b) => a === 'DeTrim Kits' ? -1 : b === 'DeTrim Kits' ? 1 : a.localeCompare(b)).map(k => {
    const p = path ? path + '/' + k : k, open = q || openFolders.has(p), kids = node[k];
    return `<div class="bf"><button class="bfh" data-fold="${esc(p)}" style="padding-left:${8 + depth * 12}px" aria-expanded="${!!open}"><svg class="i"><use href="#${open ? 'folder' : 'folder'}"/></svg>${esc(k)}<span>${countIn(kids)}</span></button>${open ? walk(kids, p, depth + 1) + (kids._ || []).map(s => `<div class="bs" draggable="true" data-sid="${esc(s.id)}" style="padding-left:${22 + depth * 12}px" title="Click to hear. Drag to the Channel rack or Playlist. Double-click to add a channel."><svg class="i"><use href="#wave"/></svg><span>${esc(s.name)}</span></div>`).join('') : ''}</div>`;
  }).join('');
  const countIn = n => (n._ ? n._.length : 0) + Object.keys(n).filter(k => k !== '_').reduce((a, k) => a + countIn(n[k]), 0);
  $('#brTree').innerHTML = walk(tree, '', 0) + (![...samples.values()].some(s => !s.kit) ? '<p class="k brempty">Import a folder of your own kicks, snares and loops. Subfolders stay organised.</p>' : '');
}
async function preview(sid) { audio().resume(); const b = await bufOf(sid); if (!b) { toast('That file could not be read.'); return; } const s = ac.createBufferSource(); s.buffer = b; const g = ac.createGain(); g.gain.value = .8; s.connect(g); g.connect(ac.destination); s.start(); }
function addSampleChannel(sid, at) { const s = samples.get(sid); if (!s) return; push(); const ch = newChannel(s.name, sid, {root:s.root || 60, choke:s.choke ? 1 : 0, oneshot:true, mix:0}); if (at != null) S.channels.splice(at, 0, ch); else S.channels.push(ch); rebuild(); renderRack(); dirty(); toast(s.name + ' added to the Channel rack.'); }

/* ---------- channel rack ---------- */
function renderRack() {
  const P = pat(), anySolo = S.channels.some(c => c.solo);
  const opts = S.patterns.map(p => `<option value="${p.id}"${p.id === P.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  let h = `<div class="rackbar"><label class="ffield inl"><span>Pattern</span><select class="sel2" id="patSel">${opts}</select></label><button class="btn xs" data-pa="new"><svg class="i"><use href="#plus"/></svg>New</button><button class="btn xs" data-pa="clone">Clone</button><button class="btn xs" data-pa="rename">Rename</button><button class="btn xs" data-pa="del">Delete</button><label class="ffield inl"><span>Steps</span><select class="sel2" id="patLen">${[16,32,64].map(n => `<option${P.len === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label><span class="sp"></span><button class="btn xs" data-pa="addch"><svg class="i"><use href="#plus"/></svg>Add channel</button><button class="btn xs" data-pa="clear">Clear pattern</button></div><div class="rack" id="rack">`;
  S.channels.forEach((c, i) => {
    const steps = P.steps[c.id] || [], notes = P.notes[c.id] || [], s = c.kind === 'sample' ? samples.get(c.sid) : null, miss = c.kind === 'sample' && (!s || s.bad);
    h += `<div class="crow${rollCh === c.id ? ' sel' : ''}${c.mute || (anySolo && !c.solo) ? ' muted' : ''}" data-ch="${c.id}" draggable="false">
      <button class="led${c.mute ? '' : ' on'}" data-cm="${c.id}" title="Mute (right-click: solo)" aria-label="Mute ${esc(c.name)}"></button>
      ${knob(`data-kc="pan" data-id="${c.id}"`, c.pan, -1, 1, 'Pan')}${knob(`data-kc="vol" data-id="${c.id}"`, c.vol, 0, 1.2, 'Volume')}
      <select class="ins" data-cmix="${c.id}" title="Mixer insert" aria-label="Mixer insert">${S.mixer.map((m, j) => `<option value="${j}"${c.mix === j ? ' selected' : ''}>${j ? j : 'M'}</option>`).join('')}</select>
      <button class="cname${miss ? ' miss' : ''}" data-cn="${c.id}" title="${c.kind === 'synth' ? 'Synth: ' + esc(c.synth.n) : esc(s ? s.path : 'Missing sample')}. Click for settings, double-click for piano roll.">${c.kind === 'synth' ? '<svg class="i"><use href="#wave"/></svg>' : ''}${esc(c.name)}</button>
      <div class="steps" style="--n:${P.len}">${notes.length ? `<canvas class="mini" data-mini="${c.id}" width="${P.len * 8}" height="22"></canvas>` : Array.from({length:P.len}, (_, k) => `<button class="step${steps[k] ? ' on' : ''}${steps[k] && steps[k] < .8 ? ' soft' : ''}${Math.floor(k / 4) % 2 ? ' alt' : ''}" data-s="${k}" data-sc="${c.id}" aria-label="Step ${k + 1}"></button>`).join('')}</div>
      <button class="ib xs" data-croll="${c.id}" title="Open in piano roll" aria-label="Piano roll"><svg class="i"><use href="#note"/></svg></button></div>`;
  });
  h += `<div class="crow add" data-dropch="1"><span class="k">Drop a sound here to add a channel, or</span><button class="btn xs" data-pa="addch"><svg class="i"><use href="#plus"/></svg>Add channel</button></div></div>`;
  $('#dockBody').innerHTML = h;
  $$('#rack canvas.mini').forEach(cv => { const ns = P.notes[cv.dataset.mini] || []; const g = cv.getContext('2d'); if (!ns.length) return; let lo = 127, hi = 0; ns.forEach(n => { lo = Math.min(lo, n.n); hi = Math.max(hi, n.n); }); const r = Math.max(1, hi - lo); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--p'); ns.forEach(n => g.fillRect(n.s * 8, 18 - (n.n - lo) / r * 16, Math.max(2, n.l * 8 - 1), 3)); });
  $('#dockHint').textContent = 'Click steps to toggle, Shift-click for a soft hit, drag to paint. Drop sounds from the browser.';
}
function addChannelMenu(x, y) {
  const m = $('#ctx'); m.onclick = null;
  m.innerHTML = '<p class="cmh">Synths</p>' + Object.entries(SYNTHS).map(([k, s]) => `<button data-addsyn="${k}"><span>${s.n}</span><kbd></kbd></button>`).join('') + '<hr><p class="cmh">Sounds</p>' + [...samples.values()].filter(s => s.kit).map(s => `<button data-addsmp="${s.id}"><span>${s.name}</span><kbd>${s.group}</kbd></button>`).join('');
  m.hidden = false; m.classList.add('tall'); const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  m.onclick = e => { const b = e.target.closest('[data-addsyn],[data-addsmp]'); if (!b) return; m.hidden = true; m.classList.remove('tall'); m.onclick = null; if (b.dataset.addsyn) { push(); const c = synthChannel(b.dataset.addsyn); S.channels.push(c); rebuild(); rollCh = c.id; renderRack(); dirty(); toast(c.name + ' synth added. Open the piano roll to write notes.'); } else addSampleChannel(b.dataset.addsmp); };
}
function channelDlg(id) {
  const c = chan(id); if (!c) return;
  const sy = c.synth, P = (k, n, min, max, step) => `<div class="prop"><div class="pr"><label>${n}</label><input type="number" data-sy="${k}" min="${min}" max="${max}" step="${step}" value="${sy[k]}"><span></span><span></span></div><input type="range" data-sy="${k}" min="${min}" max="${max}" step="${step}" value="${sy[k]}" aria-label="${n}"></div>`;
  DT.openDlg(`<div class="head"><div><h2>${esc(c.name)}</h2><p class="lede">${c.kind === 'synth' ? 'Built-in synth' : esc((samples.get(c.sid) || {}).path || 'Missing sample')}</p></div><button class="btn sm" data-close>Done</button></div>
  <div class="frow"><label class="ffield"><span>Name</span><input class="inp" id="chName" value="${esc(c.name)}"></label><label class="ffield"><span>Pitch (semitones)</span><input class="inp" type="number" id="chPitch" min="-24" max="24" value="${c.pitch}"></label></div>
  ${c.kind === 'synth' ? `<label class="ffield"><span>Preset</span><select class="sel2" id="chPreset">${Object.entries(SYNTHS).map(([k, s]) => `<option value="${k}"${c.preset === k ? ' selected' : ''}>${s.n}</option>`).join('')}</select></label>
   <div class="frow"><label class="ffield"><span>Wave</span><select class="sel2" data-sy="wave">${['sawtooth','square','triangle','sine'].map(w => `<option${sy.wave === w ? ' selected' : ''}>${w}</option>`).join('')}</select></label><span></span></div>
   <div class="syn">${P('uni','Voices',1,8,1)}${P('det','Detune (cents)',0,1200,1)}${P('cut','Cutoff (Hz)',60,18000,10)}${P('res','Resonance',.2,20,.1)}${P('fenv','Filter envelope',0,6,.05)}${P('a','Attack',.001,3,.001)}${P('d','Decay',.01,4,.01)}${P('s','Sustain',0,1,.01)}${P('r','Release',.01,4,.01)}${P('sub','Sub',0,1,.01)}${P('glide','Glide',0,.5,.005)}${P('drive','Drive',0,5,.05)}${P('gain','Gain',0,1,.01)}</div>`
   : `<label class="chk"><input type="checkbox" id="chOne"${c.oneshot ? ' checked' : ''}>Play the whole sound (one shot). Off: note length cuts it.</label><label class="chk"><input type="checkbox" id="chChoke"${c.choke ? ' checked' : ''}>Each hit cuts the previous one (good for 808s and open hats)</label><div class="frow"><label class="ffield"><span>Root note</span><input class="inp" type="number" id="chRoot" min="0" max="127" value="${c.root}"></label><span></span></div><div class="row"><button class="btn sm" id="chPrev"><svg class="i"><use href="#play"/></svg>Hear it</button></div>`}
  <div class="row"><button class="btn sm" id="chDup"><svg class="i"><use href="#copy"/></svg>Duplicate channel</button><button class="btn sm" id="chDel"><svg class="i"><use href="#trash"/></svg>Delete channel</button></div>`);
  let armed = true;
  const arm = () => { if (armed) { push(); armed = false; } };
  $('#chName').onchange = e => { arm(); c.name = e.target.value.trim() || c.name; renderRack(); dirty(); };
  $('#chPitch').onchange = e => { arm(); c.pitch = clamp(+e.target.value || 0, -24, 24); dirty(); };
  if (c.kind === 'synth') {
    $('#chPreset').onchange = e => { arm(); c.preset = e.target.value; c.synth = Object.assign({}, SYNTHS[c.preset]); if (c.name in Object.fromEntries(Object.values(SYNTHS).map(s => [s.n, 1]))) c.name = c.synth.n; dirty(); channelDlg(id); renderRack(); };
    $$('#dlg [data-sy]').forEach(i => i.oninput = e => { arm(); const k = e.target.dataset.sy; sy[k] = k === 'wave' ? e.target.value : +e.target.value; $$(`#dlg [data-sy="${k}"]`).forEach(x => { if (x !== e.target) x.value = sy[k]; }); dirty(); });
  } else {
    $('#chOne').onchange = e => { arm(); c.oneshot = e.target.checked; dirty(); }; $('#chChoke').onchange = e => { arm(); c.choke = e.target.checked ? 1 : 0; dirty(); };
    $('#chRoot').onchange = e => { arm(); c.root = clamp(+e.target.value || 60, 0, 127); dirty(); }; $('#chPrev').onclick = () => preview(c.sid);
  }
  $('#chDup').onclick = () => { push(); const n = JSON.parse(JSON.stringify(c)); n.id = uid('ch'); n.name += ' 2'; S.channels.splice(S.channels.indexOf(c) + 1, 0, n); S.patterns.forEach(p => { if (p.steps[c.id]) p.steps[n.id] = p.steps[c.id].slice(); if (p.notes[c.id]) p.notes[n.id] = JSON.parse(JSON.stringify(p.notes[c.id])); }); rebuild(); DT.closeDlg(); renderRack(); dirty(); };
  $('#chDel').onclick = () => { push(); S.channels = S.channels.filter(x => x !== c); S.patterns.forEach(p => { delete p.steps[c.id]; delete p.notes[c.id]; }); if (rollCh === c.id) rollCh = null; rebuild(); DT.closeDlg(); renderAll(); dirty(); };
}

/* ---------- piano roll ---------- */
const LO = 24, HI = 107, RH = 14;
function rollChannel() { let c = chan(rollCh); if (!c) { c = S.channels.find(x => x.kind === 'synth') || S.channels[0]; rollCh = c && c.id; } return c; }
function inScale(n) { const sc = SCALES[scaleType]; return !sc || sc.includes(((n - scaleKey) % 12 + 12) % 12); }
const GS = P => Math.max(P.len, 64);
const fitLen = P => { let end = 0; Object.values(P.notes || {}).forEach(ns => ns.forEach(n => { end = Math.max(end, n.s + n.l); })); const need = end > 32 ? 64 : end > 16 ? 32 : 16; if (need > P.len) P.len = need; };
function renderRoll() {
  let c = rollChannel(), P = pat();
  if (c && !(P.notes[c.id] || []).length) { const o = S.patterns.find(q => (q.notes[c.id] || []).length); if (o && o !== P) { S.cur = o.id; P = o; renderPlaylist(); } }
  if (!c) { $('#dockBody').innerHTML = '<p class="empty">Add a channel first.</p>'; return; }
  $('#dockBody').innerHTML = `<div class="rackbar"><label class="ffield inl"><span>Channel</span><select class="sel2" id="prCh">${S.channels.map(x => `<option value="${x.id}"${x.id === c.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label class="ffield inl"><span>Pattern</span><select class="sel2" id="patSel">${S.patterns.map(p => `<option value="${p.id}"${p.id === P.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="ffield inl"><span>Snap</span><select class="sel2" id="prSnap">${[[.25,'1/64'],[.5,'1/32'],[1,'1/16'],[2,'1/8'],[4,'1/4']].map(([v, n]) => `<option value="${v}"${rollSnap === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="ffield inl"><span>Scale</span><select class="sel2" id="prKey">${NOTE.map((n, i) => `<option value="${i}"${scaleKey === i ? ' selected' : ''}>${n}</option>`).join('')}</select><select class="sel2" id="prScale">${Object.keys(SCALES).map(k => `<option value="${k}"${scaleType === k ? ' selected' : ''}>${k === 'none' ? 'No scale' : k === 'penta' ? 'Minor pentatonic' : k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select></label>
    <label class="ffield inl"><span>Chord</span><select class="sel2" id="prChord">${Object.keys(CHORDS).map(k => `<option value="${k}"${chordType === k ? ' selected' : ''}>${k === 'none' ? 'Single notes' : k}</option>`).join('')}</select></label>
    <span class="sp"></span><button class="btn xs" data-pr="down12">-12</button><button class="btn xs" data-pr="down">-1</button><button class="btn xs" data-pr="up">+1</button><button class="btn xs" data-pr="up12">+12</button><button class="btn xs" data-pr="quant">Quantize</button><button class="btn xs" data-pr="clear">Clear</button></div>
  <div class="roll"><div class="prscroll" id="prScroll"><div class="prin" style="width:${GS(P) * CW() + 46}px;height:${(HI - LO + 1) * RH}px"><canvas id="prKeys" width="46" height="${(HI - LO + 1) * RH}"></canvas><canvas id="prGrid" width="${GS(P) * CW()}" height="${(HI - LO + 1) * RH}"></canvas><i class="prhead" id="prHead"></i></div></div><div class="vel"><span class="k">Velocity</span><div class="velsc" id="velSc"><canvas id="prVel" width="${GS(P) * CW()}" height="54"></canvas></div></div></div>`;
  drawRoll();
  const sc = $('#prScroll'); if (!sc._init) { const rows = HI - LO + 1, ns = (P.notes[c.id] || []); const mid = ns.length ? ns.reduce((a, n) => a + n.n, 0) / ns.length : 60; sc.scrollTop = Math.max(0, (HI - mid) * RH - sc.clientHeight / 2); }
  sc.onscroll = () => { $('#velSc').scrollLeft = sc.scrollLeft; };
  $('#dockHint').textContent = 'Click to draw a note, drag to move, drag the right edge to resize, right-click to delete. Keys Z to M play notes.';
}
function drawRoll() {
  const c = rollChannel(), P = pat(), g = $('#prGrid'), k = $('#prKeys'); if (!g || !c) return;
  const x = g.getContext('2d'), W = g.width, H = g.height, cw = CW(), css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const ink = css('--ink'), pc = css('--p'), dark = !document.body.classList.contains('light');
  x.clearRect(0, 0, W, H);
  for (let n = HI; n >= LO; n--) { const y = (HI - n) * RH, black = [1,3,6,8,10].includes(n % 12); x.fillStyle = black ? (dark ? 'rgba(0,0,0,.22)' : 'rgba(0,0,0,.06)') : (dark ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.01)'); x.fillRect(0, y, W, RH); if (scaleType !== 'none' && inScale(n)) { x.fillStyle = dark ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.04)'; x.fillRect(0, y, W, RH); } if (n % 12 === 0) { x.fillStyle = dark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.14)'; x.fillRect(0, y + RH - 1, W, 1); } }
  const gs = GS(P); if (gs > P.len) { x.fillStyle = dark ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.05)'; x.fillRect(P.len * cw, 0, W - P.len * cw, H); }
  for (let s = 0; s <= gs; s++) { x.fillStyle = s % 16 === 0 ? (dark ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.3)') : s % 4 === 0 ? (dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.14)') : (dark ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'); x.fillRect(s * cw, 0, 1, H); }
  S.channels.forEach(o => { if (o.id === c.id) return; (P.notes[o.id] || []).forEach(n => { if (n.n < LO || n.n > HI) return; x.fillStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)'; x.fillRect(n.s * cw + 1, (HI - n.n) * RH + 2, n.l * cw - 2, RH - 4); }); });
  (P.notes[c.id] || []).forEach(n => { if (n.n < LO || n.n > HI) return; const nx = n.s * cw, ny = (HI - n.n) * RH, nw = Math.max(4, n.l * cw - 1); x.globalAlpha = .55 + .45 * n.v; x.fillStyle = pc; x.beginPath(); x.roundRect ? x.roundRect(nx + .5, ny + 1, nw, RH - 2, 3) : x.rect(nx, ny + 1, nw, RH - 2); x.fill(); x.globalAlpha = 1; x.fillStyle = 'rgba(0,0,0,.55)'; x.font = '600 9px Inter, sans-serif'; if (nw > 24) x.fillText(noteName(n.n), nx + 4, ny + RH - 4); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(nx + nw - 3, ny + 3, 1.5, RH - 6); });
  const kx = k.getContext('2d'); kx.clearRect(0, 0, 46, H);
  for (let n = HI; n >= LO; n--) { const y = (HI - n) * RH, black = [1,3,6,8,10].includes(n % 12); kx.fillStyle = black ? '#1b1c20' : '#e9e9ee'; kx.fillRect(0, y, black ? 30 : 46, RH - 1); if (n % 12 === 0) { kx.fillStyle = '#555'; kx.font = '600 9px Inter, sans-serif'; kx.fillText(noteName(n), 30, y + RH - 4); } if (scaleType !== 'none' && inScale(n)) { kx.fillStyle = pc; kx.fillRect(43, y + 2, 3, RH - 5); } }
  const v = $('#prVel'); if (v) { const vx = v.getContext('2d'); vx.clearRect(0, 0, v.width, v.height); vx.fillStyle = pc; (P.notes[c.id] || []).forEach(n => { const h = n.v * 50; vx.fillRect(n.s * cw + 2, 54 - h, 4, h); vx.fillRect(n.s * cw, 54 - h, 8, 2); }); }
}
function noteAt(x, y) { const c = rollChannel(), P = pat(), cw = CW(), ns = P.notes[c.id] || []; const n = HI - Math.floor(y / RH), s = x / cw; for (let i = ns.length - 1; i >= 0; i--) { const q = ns[i]; if (q.n === n && s >= q.s && s <= q.s + q.l) return {q, i, edge:(q.s + q.l - s) * cw < 7}; } return null; }
function previewNote(c, n, v = .8) { audio().resume(); if (!G) rebuild(); const t = ac.currentTime + .01; if (c.kind === 'sample') bufOf(c.sid).then(() => trigger(ac, G, c, t, n, v, .4, false)); else trigger(ac, G, c, t, n, v, .35, false); }
function rollDown(e) {
  const g = $('#prGrid'), r = g.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, c = rollChannel(), P = pat(), cw = CW();
  P.notes[c.id] = P.notes[c.id] || []; const hit = noteAt(x, y);
  if (e.button === 2) { if (hit) { push(); P.notes[c.id].splice(hit.i, 1); drawRoll(); dirty(); } return; }
  push(); let q, mode;
  if (hit) { q = hit.q; mode = hit.edge ? 'len' : 'move'; previewNote(c, q.n, q.v); }
  else {
    const n = HI - Math.floor(y / RH), s = Math.floor(x / cw / rollSnap) * rollSnap; if (n < LO || n > HI || s >= GS(P)) { hist.pop(); return; }
    const chord = CHORDS[chordType] || [0]; const made = chord.map(iv => ({s, n:n + iv, l:rollLen, v:.85})).filter(z => z.n <= HI);
    P.notes[c.id].push(...made); q = made[0]; mode = 'len'; previewNote(c, n);
    made.forEach((z, i) => { if (i) z._grp = q; });
  }
  const x0 = e.clientX, y0 = e.clientY, os = q.s, on = q.n, ol = q.l, grp = (P.notes[c.id] || []).filter(z => z._grp === q);
  const mv = ev => {
    const ds = (ev.clientX - x0) / cw, dn = -Math.round((ev.clientY - y0) / RH);
    if (mode === 'move') { const ns = clamp(Math.round((os + ds) / rollSnap) * rollSnap, 0, GS(P) - q.l); const nn = clamp(on + dn, LO, HI); if (nn !== q.n) previewNote(c, nn, q.v); q.s = ns; q.n = nn; }
    else { q.l = clamp(Math.round((ol + ds) / rollSnap) * rollSnap, rollSnap, GS(P) - q.s); rollLen = q.l; grp.forEach(z => z.l = q.l); }
    drawRoll();
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); (P.notes[c.id] || []).forEach(z => delete z._grp); P.notes[c.id].sort((a, b) => a.s - b.s); const before = P.len; fitLen(P); if (P.len !== before) { toast(`Pattern is now ${P.len / 16} bar${P.len > 16 ? 's' : ''} long.`); renderPlaylist(); } dirty(); if (dock === 'roll') drawRoll(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
function velDown(e) {
  const v = $('#prVel'), r = v.getBoundingClientRect(), c = rollChannel(), P = pat(), ns = P.notes[c.id] || []; if (!ns.length) return; push();
  const set = ev => { const x = ev.clientX - r.left, val = clamp(1 - (ev.clientY - r.top) / 54, .05, 1); ns.forEach(n => { if (Math.abs(n.s * CW() + 4 - x) < 6) n.v = val; }); drawRoll(); };
  set(e); const up = () => { removeEventListener('pointermove', set); removeEventListener('pointerup', up); dirty(); }; addEventListener('pointermove', set); addEventListener('pointerup', up);
}

/* ---------- playlist ---------- */
function renderPlaylist() {
  const L = Math.max(songLen() + 64, 512), W = L * plZoom / 4, tracks = S.playlist.tracks;
  let ruler = ''; for (let b = 0; b * 16 < L; b++) ruler += `<i style="left:${b * 4 * plZoom}px">${b + 1}</i>`;
  $('#playlist').innerHTML = `<div class="plbar"><b>Playlist</b><span class="k">Song mode plays this. Click empty space to place the selected pattern.</span><span class="sp"></span><div class="patlist" id="patList">${S.patterns.map(p => `<button class="patchip${p.id === S.cur ? ' on' : ''}" data-pp="${p.id}" draggable="true" style="--c:${p.color}">${esc(p.name)}</button>`).join('')}<button class="patchip add" data-pa="new" title="New pattern">+</button></div><button class="ib" data-plz="-" aria-label="Zoom out"><svg class="i"><use href="#minus"/></svg></button><button class="ib" data-plz="+" aria-label="Zoom in"><svg class="i"><use href="#plus"/></svg></button></div>
  <div class="plgrid"><div class="plheads">${tracks.map((t, i) => `<div class="plh${t.mute ? ' muted' : ''}"><button class="led${t.mute ? '' : ' on'}" data-tm="${i}" aria-label="Mute ${esc(t.name)}"></button><span>${esc(t.name)}</span></div>`).join('')}</div>
  <div class="plscroll" id="plScroll"><div class="plin" style="width:${W}px"><div class="plruler" id="plRuler">${ruler}</div><div class="pllanes" id="plLanes" style="background-size:${plZoom * 4}px 100%,${plZoom * 16}px 100%">${tracks.map((t, i) => `<div class="pll" data-lane="${i}"></div>`).join('')}${S.playlist.clips.map(clipEl).join('')}</div><i class="plhead" id="plHead"></i></div></div></div>`;
  $$('#plLanes canvas.aw').forEach(drawAudioClip);
  const ps = $('#plScroll'), ph = $('#playlist .plheads'); if (ps && ph) { ps.onscroll = () => { ph.scrollTop = ps.scrollTop; }; ph.scrollTop = ps.scrollTop; }
}
function clipEl(c) {
  const P = c.k === 'pat' ? S.patterns.find(p => p.id === c.ref) : null, s = c.k === 'audio' ? samples.get(c.ref) : null;
  const name = P ? P.name : s ? s.name : 'Missing', col = P ? P.color : '#7a8699';
  return `<div class="plc ${c.k}" data-pc="${c.id}" style="left:${c.s * plZoom / 4}px;top:${c.t * 40 + 2}px;width:${Math.max(6, c.l * plZoom / 4)}px;--c:${col}">${c.k === 'audio' ? `<canvas class="aw" data-aw="${c.id}"></canvas>` : P ? patMini(P, c) : ''}<span>${esc(name)}</span><b class="rz" data-rz="${c.id}"></b></div>`;
}
function patMini(P, c) { const reps = Math.ceil(c.l / P.len), w = P.len * plZoom / 4; let marks = ''; for (let r = 0; r < reps; r++) marks += `<i class="rep" style="left:${r * w}px"></i>`; return marks; }
function drawAudioClip(cv) { const c = S.playlist.clips.find(x => x.id === cv.dataset.aw), s = c && samples.get(c.ref); if (!s || !s.buf) return; const w = cv.clientWidth, h = cv.clientHeight; if (!w) return; cv.width = w; cv.height = h; const g = cv.getContext('2d'), d = s.buf.getChannelData(0), spp = (sd() * 4 / plZoom) * s.buf.sampleRate; g.fillStyle = 'rgba(255,255,255,.75)'; for (let x = 0; x < w; x++) { const a = Math.floor((x * spp) + (c.o || 0) * sd() * s.buf.sampleRate); if (a >= d.length) break; let m = 0; for (let i = a; i < Math.min(d.length, a + spp); i += 8) m = Math.max(m, Math.abs(d[i])); g.fillRect(x, h / 2 - m * h / 2, 1, m * h); } }
function plDown(e) {
  const cl = e.target.closest('.plc'), lanes = $('#plLanes'), r = lanes.getBoundingClientRect();
  const toStep = cx => Math.max(0, Math.round((cx - r.left) / (plZoom / 4) / 4) * 4), toTrack = cy => clamp(Math.floor((cy - r.top) / 40), 0, S.playlist.tracks.length - 1);
  if (e.button === 2) { if (cl) { push(); S.playlist.clips = S.playlist.clips.filter(x => x.id !== cl.dataset.pc); renderPlaylist(); dirty(); } return; }
  if (!cl) { push(); const P = pat(); S.playlist.clips.push({id:uid('cl'), t:toTrack(e.clientY), k:'pat', ref:P.id, s:toStep(e.clientX), l:P.len}); renderPlaylist(); dirty(); return; }
  const c = S.playlist.clips.find(x => x.id === cl.dataset.pc); if (!c) return; push();
  const rz = !!e.target.closest('.rz'), x0 = e.clientX, os = c.s, ol = c.l, ot = c.t; let moved = false;
  if (c.k === 'pat' && !rz) { S.cur = c.ref; }
  const mv = ev => { moved = true; const ds = Math.round((ev.clientX - x0) / (plZoom / 4) / (ev.altKey ? 1 : 4)) * (ev.altKey ? 1 : 4); if (rz) c.l = Math.max(1, ol + ds); else { c.s = Math.max(0, os + ds); c.t = toTrack(ev.clientY); } const el = $(`#plLanes [data-pc="${c.id}"]`); if (el) { el.style.left = c.s * plZoom / 4 + 'px'; el.style.top = c.t * 40 + 2 + 'px'; el.style.width = Math.max(6, c.l * plZoom / 4) + 'px'; } };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (!moved) { hist.pop(); renderPlaylist(); if (c.k === 'pat') { if (dock === 'rack') renderRack(); else if (dock === 'roll') renderRoll(); } return; } renderPlaylist(); dirty(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}

/* ---------- mixer ---------- */
function renderMixer() {
  const m = S.mixer[selIns] || S.mixer[0];
  let h = '<div class="mixer" id="mixer"><div class="strips">';
  S.mixer.forEach((s, i) => { h += `<div class="strip${i === selIns ? ' sel' : ''}${i === 0 ? ' master' : ''}" data-ins="${i}"><input class="sname" data-sn="${i}" value="${esc(s.name)}" aria-label="Insert name"><div class="sfx">${s.fx.length ? s.fx.map(f => `<i${f.off ? ' class="off"' : ''}>${FXT[f.type].n}</i>`).join('') : '<i class="none">No effects</i>'}</div>${knob(`data-km="pan" data-i="${i}"`, s.pan, -1, 1, 'Pan')}<div class="fader"><canvas class="meter" data-i="${i}" width="6" height="140"></canvas><input type="range" class="vfader" data-mv="${i}" min="0" max="1.25" step=".01" value="${s.vol}" aria-label="${esc(s.name)} volume" orient="vertical"></div><button class="led${s.mute ? '' : ' on'}" data-mm="${i}" aria-label="Mute ${esc(s.name)}"></button><span class="snum">${i ? i : 'Master'}</span></div>`; });
  h += `</div><div class="fxrack"><div class="fxhead"><b>${esc(m.name)}</b><span class="k">Effects run top to bottom</span><span class="sp"></span><select class="sel2" id="fxAdd" aria-label="Add effect"><option value="">Add effect…</option>${Object.entries(FXT).map(([k, f]) => `<option value="${k}">${f.n}</option>`).join('')}</select></div>`;
  h += m.fx.length ? m.fx.map((f, j) => `<div class="fxslot${f.off ? ' off' : ''}"><div class="fsh"><input type="checkbox" data-fon="${j}"${f.off ? '' : ' checked'} aria-label="Turn ${FXT[f.type].n} on or off"><b>${FXT[f.type].n}</b><span class="sp"></span><button class="ib xs" data-fup="${j}"${j ? '' : ' disabled'} aria-label="Move up"><svg class="i"><use href="#up"/></svg></button><button class="ib xs" data-fdel="${j}" aria-label="Remove"><svg class="i"><use href="#x"/></svg></button></div><div class="fknobs">${FXT[f.type].p.map(([k, n, min, max]) => `<label class="kn">${knob(`data-kf="${k}" data-j="${j}"`, f.p[k], min, max, n)}<span>${n}</span><em>${fmtv(f.p[k])}</em></label>`).join('')}</div></div>`).join('') : '<p class="empty">No effects on this insert. Add EQ, compressor, reverb, delay and more.</p>';
  h += '</div></div>';
  $('#dockBody').innerHTML = h; $('#dockHint').textContent = 'Route channels to inserts with the number box in the Channel rack. Every insert feeds the Master.';
}
const fmtv = v => Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100;

/* ---------- render all ---------- */
function renderDock() { $$('#dockTabs [data-dock]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dock === dock))); if (dock === 'rack') renderRack(); else if (dock === 'roll') renderRoll(); else renderMixer(); }
async function renderSongSel() { let list = []; try { list = await DT.idb.all('songs'); } catch (e) {} list.sort((a, b) => (b.updated || 0) - (a.updated || 0)); if (!list.find(x => x.id === S.id)) list.unshift(S); $('#muSong').innerHTML = list.map(s => `<option value="${s.id}"${s.id === S.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('') + '<option value="__new">New song…</option>'; }
function renderAll() {
  if (!S) return; $('#muName').value = S.name; $('#muBpm').value = S.bpm; $('#muSwing').value = S.swing;
  $$('.modeseg [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)));
  renderBrowser(); renderPlaylist(); renderDock(); drawHeads(); renderSongSel();
}

/* ---------- wiring ---------- */
function knobDrag(e, el) {
  e.preventDefault(); const min = +el.dataset.min, max = +el.dataset.max, y0 = e.clientY; let v0 = +el.dataset.v; push();
  const apply = v => {
    v = clamp(v, min, max); el.dataset.v = v; el.style.setProperty('--v', (v - min) / (max - min)); el.title = el.title.replace(/: .*$/, ': ' + fmtv(v));
    if (el.dataset.kc) { const c = chan(el.dataset.id); c[el.dataset.kc] = v; chGains(); }
    else if (el.dataset.km) { S.mixer[+el.dataset.i].pan = v; chGains(); }
    else if (el.dataset.kf) { const f = S.mixer[selIns].fx[+el.dataset.j]; f.p[el.dataset.kf] = el.dataset.kf === 'type' || el.dataset.kf === 'bits' ? Math.round(v) : v; const x = G && G.ins[selIns] && G.ins[selIns].fx[+el.dataset.j]; if (x) x.set(f.p); const em = el.parentElement.querySelector('em'); if (em) em.textContent = fmtv(f.p[el.dataset.kf]); }
  };
  if (e.detail === 2) { const d = el.dataset.kc === 'vol' ? .8 : el.dataset.kf ? (FXT[S.mixer[selIns].fx[+el.dataset.j].type].p.find(p => p[0] === el.dataset.kf) || [])[4] : 0; apply(d ?? 0); dirty(); return; }
  const mv = ev => apply(v0 + (y0 - ev.clientY) / 160 * (max - min) * (ev.shiftKey ? .2 : 1));
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); dirty(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
function wire() {
  if (uiReady) return; uiReady = true; shell();
  const mu = $('#mu');
  $('#muBack').onclick = async () => { stop(); await saveSong(); DT.leaveStudio('mu'); };
  $('#muPlay').onclick = () => playing ? stop() : play();
  $('#muStop').onclick = () => stop(true);
  $('#muMetro').onclick = e => { metro = !metro; e.currentTarget.setAttribute('aria-pressed', String(metro)); };
  $('#muUndo').onclick = undo; $('#muRedo').onclick = redo; $('#muExport').onclick = exportDlg; $('#muSend').onclick = sendToVideo;
  $('#muName').onchange = e => { push(); S.name = e.target.value.trim() || 'Untitled beat'; dirty(); renderSongSel(); };
  $('#muBpm').onchange = e => { push(); S.bpm = clamp(+e.target.value || 120, 40, 240); e.target.value = S.bpm; rebuild(); restartIfPlaying(); dirty(); };
  $('#muBpm').addEventListener('wheel', e => { e.preventDefault(); S.bpm = clamp(S.bpm + (e.deltaY < 0 ? 1 : -1), 40, 240); $('#muBpm').value = S.bpm; restartIfPlaying(); dirty(); }, {passive:false});
  $('#muSwing').oninput = e => { S.swing = +e.target.value; dirty(); };
  $('#muSong').onchange = async e => { const v = e.target.value; stop(); await saveSong(); if (v === '__new') { S = blankSong(); S.name = 'Untitled beat'; S.channels.forEach(c => { S.patterns.forEach(p => { p.steps[c.id] = []; p.notes[c.id] = []; }); }); S.playlist.clips = []; } else { try { S = await DT.idb.get('songs', v) || S; } catch (er) {} } hist = []; fut = []; rebuild(); renderAll(); dirty(); };
  mu.addEventListener('click', e => {
    const t = e.target; let b;
    if (b = t.closest('[data-mode]')) { S.mode = b.dataset.mode; $$('.modeseg [data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); restartIfPlaying(); dirty(); return; }
    if (b = t.closest('[data-dock]')) { dock = b.dataset.dock; renderDock(); return; }
    if (b = t.closest('[data-fold]')) { const p = b.dataset.fold; openFolders.has(p) ? openFolders.delete(p) : openFolders.add(p); renderBrowser(); return; }
    if (b = t.closest('.bs')) { preview(b.dataset.sid); return; }
    if (b = t.closest('[data-sc]')) { const P = pat(), id = b.dataset.sc, k = +b.dataset.s; push(); P.steps[id] = P.steps[id] || []; const cur = P.steps[id][k]; P.steps[id][k] = cur ? 0 : (e.shiftKey ? .55 : 1); b.classList.toggle('on', !!P.steps[id][k]); b.classList.toggle('soft', !!P.steps[id][k] && P.steps[id][k] < .8); if (!cur) { const c = chan(id); if (c) previewNote(c, c.root, P.steps[id][k]); } dirty(); return; }
    if (b = t.closest('[data-cm]')) { push(); const c = chan(b.dataset.cm); c.mute = !c.mute; chGains(); renderRack(); dirty(); return; }
    if (b = t.closest('[data-cn]')) { channelDlg(b.dataset.cn); return; }
    if (b = t.closest('[data-croll]')) { rollCh = b.dataset.croll; dock = 'roll'; renderDock(); return; }
    if (b = t.closest('[data-pp]')) { S.cur = b.dataset.pp; renderPlaylist(); renderDock(); return; }
    if (b = t.closest('[data-tm]')) { push(); const tk = S.playlist.tracks[+b.dataset.tm]; tk.mute = !tk.mute; renderPlaylist(); dirty(); return; }
    if (b = t.closest('[data-plz]')) { plZoom = clamp(plZoom * (b.dataset.plz === '+' ? 1.3 : .77), 6, 80); renderPlaylist(); return; }
    if (b = t.closest('[data-pa]')) {
      const a = b.dataset.pa, P = pat();
      if (a === 'addch') { const r = b.getBoundingClientRect(); addChannelMenu(r.left, r.bottom + 4); return; }
      push();
      if (a === 'new') { const n = {id:uid('pt'), name:'Pattern ' + (S.patterns.length + 1), len:16, color:COLORS[S.patterns.length % COLORS.length], steps:{}, notes:{}}; S.patterns.push(n); S.cur = n.id; toast(n.name + ' created. Place it in the Playlist by clicking an empty spot.'); }
      if (a === 'clone') { const n = JSON.parse(JSON.stringify(P)); n.id = uid('pt'); n.name = P.name + ' copy'; n.color = COLORS[S.patterns.length % COLORS.length]; S.patterns.push(n); S.cur = n.id; }
      if (a === 'rename') { hist.pop(); DT.openDlg(`<h2>Rename pattern</h2><label class="ffield"><span>Name</span><input class="inp" id="pnIn" value="${esc(P.name)}"></label><div class="row"><button class="btn" data-close>Cancel</button><button class="btn pri" id="pnOk">Rename</button></div>`, true); const ok = () => { const v = $('#pnIn').value.trim(); if (v) { push(); P.name = v.slice(0, 30); dirty(); } DT.closeDlg(); renderPlaylist(); renderDock(); }; $('#pnOk').onclick = ok; $('#pnIn').onkeydown = ev => { if (ev.key === 'Enter') ok(); }; return; }
      if (a === 'del') { if (S.patterns.length < 2) { hist.pop(); toast('A song needs at least one pattern.'); return; } S.patterns = S.patterns.filter(p => p !== P); S.playlist.clips = S.playlist.clips.filter(c => c.ref !== P.id); S.cur = S.patterns[0].id; }
      if (a === 'clear') { P.steps = {}; P.notes = {}; }
      renderPlaylist(); renderDock(); dirty(); return;
    }
    if (b = t.closest('[data-pr]')) {
      const a = b.dataset.pr, c = rollChannel(), P = pat(), ns = P.notes[c.id] || []; if (!ns.length && a !== 'clear') return; push();
      if (a === 'up') ns.forEach(n => n.n = Math.min(HI, n.n + 1)); if (a === 'down') ns.forEach(n => n.n = Math.max(LO, n.n - 1)); if (a === 'up12') ns.forEach(n => n.n = Math.min(HI, n.n + 12)); if (a === 'down12') ns.forEach(n => n.n = Math.max(LO, n.n - 12));
      if (a === 'quant') ns.forEach(n => { n.s = Math.round(n.s / rollSnap) * rollSnap; n.l = Math.max(rollSnap, Math.round(n.l / rollSnap) * rollSnap); });
      if (a === 'clear') P.notes[c.id] = [];
      drawRoll(); dirty(); return;
    }
    if (b = t.closest('[data-ins]')) { if (t.closest('input,button,.knob')) { if (!t.closest('[data-mm]')) return; } else { selIns = +b.dataset.ins; renderMixer(); return; } }
    if (b = t.closest('[data-mm]')) { push(); const m = S.mixer[+b.dataset.mm]; m.mute = !m.mute; chGains(); renderMixer(); dirty(); return; }
    if (b = t.closest('[data-fdel]')) { push(); S.mixer[selIns].fx.splice(+b.dataset.fdel, 1); rebuild(); renderMixer(); dirty(); return; }
    if (b = t.closest('[data-fup]')) { const j = +b.dataset.fup, fx = S.mixer[selIns].fx; if (!j) return; push(); [fx[j - 1], fx[j]] = [fx[j], fx[j - 1]]; rebuild(); renderMixer(); dirty(); return; }
  });
  mu.addEventListener('dblclick', e => { const b = e.target.closest('.bs'); if (b) { addSampleChannel(b.dataset.sid); return; } const cn = e.target.closest('[data-cn]'); if (cn) { DT.closeDlg(); rollCh = cn.dataset.cn; dock = 'roll'; renderDock(); return; } const pc = e.target.closest('.plc.pat'); if (pc) { const c = S.playlist.clips.find(x => x.id === pc.dataset.pc); if (c) { S.cur = c.ref; dock = 'roll'; renderAll(); } } });
  mu.addEventListener('contextmenu', e => { if (e.target.closest('#prGrid,#plLanes,.step,[data-cm]')) e.preventDefault(); const cm = e.target.closest('[data-cm]'); if (cm) { push(); const c = chan(cm.dataset.cm); c.solo = !c.solo; chGains(); renderRack(); dirty(); toast(c.solo ? c.name + ' solo.' : 'Solo off.'); } const st2 = e.target.closest('[data-sc]'); if (st2) { const P = pat(); push(); (P.steps[st2.dataset.sc] || [])[+st2.dataset.s] = 0; st2.classList.remove('on', 'soft'); dirty(); } });
  mu.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'patSel') { S.cur = t.value; renderPlaylist(); renderDock(); return; }
    if (t.id === 'patLen') { push(); pat().len = +t.value; renderPlaylist(); renderDock(); dirty(); return; }
    if (t.id === 'prCh') { rollCh = t.value; renderRoll(); return; }
    if (t.id === 'prSnap') { rollSnap = +t.value; rollLen = Math.max(rollLen, rollSnap); return; }
    if (t.id === 'prKey') { scaleKey = +t.value; drawRoll(); return; }
    if (t.id === 'prScale') { scaleType = t.value; drawRoll(); return; }
    if (t.id === 'prChord') { chordType = t.value; return; }
    if (t.dataset.cmix) { push(); chan(t.dataset.cmix).mix = +t.value; rebuild(); dirty(); return; }
    if (t.dataset.sn) { push(); S.mixer[+t.dataset.sn].name = t.value.trim() || S.mixer[+t.dataset.sn].name; dirty(); return; }
    if (t.id === 'fxAdd' && t.value) { push(); S.mixer[selIns].fx.push({type:t.value, p:fxDefaults(t.value)}); rebuild(); renderMixer(); dirty(); return; }
    if (t.dataset.fon != null) { push(); S.mixer[selIns].fx[+t.dataset.fon].off = !t.checked; rebuild(); renderMixer(); dirty(); return; }
  });
  mu.addEventListener('input', e => { const t = e.target; if (t.dataset.mv != null) { S.mixer[+t.dataset.mv].vol = +t.value; chGains(); dirty(); } });
  mu.addEventListener('pointerdown', e => {
    const k = e.target.closest('.knob'); if (k) { knobDrag(e, k); return; }
    if (e.target.id === 'prGrid') { rollDown(e); return; }
    if (e.target.id === 'prVel') { velDown(e); return; }
    if (e.target.id === 'prKeys') { const r = e.target.getBoundingClientRect(), n = HI - Math.floor((e.clientY - r.top) / RH), c = rollChannel(); if (c) previewNote(c, n); return; }
    if (e.target.closest('#plLanes')) { plDown(e); return; }
    if (e.target.closest('#plRuler')) { const r = $('#plLanes').getBoundingClientRect(); posStep = Math.max(0, Math.floor((e.clientX - r.left) / (plZoom / 4))); S.mode = 'song'; $$('.modeseg [data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === 'song'))); restartIfPlaying(); drawHeads(); return; }
    const stp = e.target.closest('[data-sc]'); if (stp && e.buttons === 1) { const P = pat(), id = stp.dataset.sc, on = !(P.steps[id] || [])[+stp.dataset.s]; const paint = ev => { const el = document.elementFromPoint(ev.clientX, ev.clientY), s2 = el && el.closest && el.closest(`[data-sc="${id}"]`); if (s2 && s2 !== stp) { P.steps[id] = P.steps[id] || []; P.steps[id][+s2.dataset.s] = on ? 1 : 0; s2.classList.toggle('on', on); } }; const up = () => { removeEventListener('pointermove', paint); removeEventListener('pointerup', up); }; addEventListener('pointermove', paint); addEventListener('pointerup', up); }
    const sp = e.target.closest('#muSplit'); if (sp) { e.preventDefault(); const pl = $('#playlist'), h0 = pl.offsetHeight, y0 = e.clientY; const mv = ev => { pl.style.height = clamp(h0 + ev.clientY - y0, 90, innerHeight - 260) + 'px'; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); $$('#plLanes canvas.aw').forEach(drawAudioClip); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); }
  });
  document.addEventListener('pointerdown', e => { const m = $('#ctx'); if (m && !m.hidden && !e.target.closest('#ctx')) { m.hidden = true; m.classList.remove('tall'); } });
  // drag and drop from the browser
  mu.addEventListener('dragstart', e => { const s = e.target.closest && e.target.closest('.bs'); if (s) e.dataTransfer.setData('text/detrim-sample', s.dataset.sid); const p = e.target.closest && e.target.closest('[data-pp]'); if (p) e.dataTransfer.setData('text/detrim-pattern', p.dataset.pp); });
  mu.addEventListener('dragover', e => { if ([...e.dataTransfer.types].some(t => t === 'text/detrim-sample' || t === 'text/detrim-pattern' || t === 'Files')) e.preventDefault(); });
  mu.addEventListener('drop', async e => {
    const sid = e.dataTransfer.getData('text/detrim-sample'), pid = e.dataTransfer.getData('text/detrim-pattern');
    if (e.dataTransfer.files.length && !sid && !pid) {
      e.preventDefault(); const items = [...(e.dataTransfer.items || [])], files = [];
      for (const it of items) { const en = it.webkitGetAsEntry && it.webkitGetAsEntry(); if (en) await readEntries(en, '', files); }
      importFiles(files.length ? files : e.dataTransfer.files); return;
    }
    if (!sid && !pid) return; e.preventDefault();
    const lanes = e.target.closest('#plLanes');
    if (lanes) { const r = $('#plLanes').getBoundingClientRect(), s = Math.max(0, Math.round((e.clientX - r.left) / (plZoom / 4) / 4) * 4), t = clamp(Math.floor((e.clientY - r.top) / 40), 0, S.playlist.tracks.length - 1); push();
      if (pid) { const P = S.patterns.find(p => p.id === pid); S.playlist.clips.push({id:uid('cl'), t, k:'pat', ref:pid, s, l:P.len}); }
      else { const b = await bufOf(sid); if (!b) { hist.pop(); toast('That file could not be read.'); return; } S.playlist.clips.push({id:uid('cl'), t, k:'audio', ref:sid, s, l:Math.max(1, Math.round(b.duration / sd())), o:0, mix:0}); }
      renderPlaylist(); dirty(); return; }
    const row = e.target.closest('[data-ch]'); if (sid && row) { push(); const c = chan(row.dataset.ch); const s = samples.get(sid); c.kind = 'sample'; c.sid = sid; c.synth = null; c.name = s.name; c.root = s.root || 60; rebuild(); renderRack(); dirty(); toast(c.name + ' loaded into the channel.'); return; }
    if (sid && e.target.closest('#rack,.dock')) addSampleChannel(sid);
  });
  $('#brQ').addEventListener('input', renderBrowser);
  $('#brFolder').onclick = () => $('#brFolderIn').click(); $('#brFiles').onclick = () => $('#brFilesIn').click();
  $('#brFolderIn').onchange = e => { importFiles(e.target.files); e.target.value = ''; };
  $('#brFilesIn').onchange = e => { importFiles(e.target.files, 'Imported'); e.target.value = ''; };
  const KEYS = 'zsxdcvgbhnjmq2w3er5t6y7ui', held = new Set();
  document.addEventListener('keydown', e => {
    if ($('#mu').hidden || $('#modal').classList.contains('on')) return;
    const tg = e.target, typing = tg && ((tg.tagName === 'INPUT' && !['range','checkbox'].includes(tg.type)) || tg.tagName === 'SELECT' || tg.tagName === 'TEXTAREA');
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); saveSong(); toast('Saved.'); return; }
    if (typing || ctrl) return;
    if (e.key === ' ') { e.preventDefault(); playing ? stop() : play(); return; }
    if (e.key === 'F5') { e.preventDefault(); $('#playlist').classList.toggle('min'); return; }
    if (e.key === 'F6' || e.key === 'F7' || e.key === 'F9') { e.preventDefault(); dock = {F6:'rack', F7:'roll', F9:'mixer'}[e.key]; renderDock(); return; }
    if (e.key === 'l' || e.key === 'L') { S.mode = S.mode === 'pat' ? 'song' : 'pat'; $$('.modeseg [data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === S.mode))); restartIfPlaying(); return; }
    if (e.key === 'Enter') { stop(true); return; }
    const i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0 && !e.repeat && dock === 'roll') { const c = rollChannel(); if (c && !held.has(i)) { held.add(i); previewNote(c, 60 + i - (i > 11 ? 0 : 0)); } }
  });
  document.addEventListener('keyup', e => { const i = KEYS.indexOf((e.key || '').toLowerCase()); if (i >= 0) held.delete(i); });
  addEventListener('resize', () => { if (!$('#mu').hidden && S) $$('#plLanes canvas.aw').forEach(drawAudioClip); });
}
async function open() {
  if (DT.ed) DT.ed.stop(); DT.leaveStudio('ed'); DT.enterStudio('mu'); wire(); loadKit(); await loadUserSamples();
  if (!S) { let list = []; try { list = await DT.idb.all('songs'); } catch (e) {} list.sort((a, b) => (b.updated || 0) - (a.updated || 0)); S = list[0] || blankSong(); if (!list.length) dirty(); }
  audio(); rebuild(); renderAll();
}
DT.mu = {open, stop:() => stop(), song:() => S, render:(w, l) => renderAudio(w, l), fxTypes:() => Object.keys(FXT), fxDefaults, synths:() => Object.keys(SYNTHS)};
})();
