/* DeTrim sound effects: every sound is made here with Web Audio, so there are no samples to license. */
(function () {
  const DT = window.DT;
  // [id, name, group, seconds]
  const LIST = [
    ['whoosh','Whoosh','Transitions',.7],['whooshfast','Fast whoosh','Transitions',.4],['swish','Soft swish','Transitions',.6],['whooshrev','Reverse whoosh','Transitions',.8],
    ['swooshup','Swoosh up','Transitions',.9],['swooshdown','Swoosh down','Transitions',.9],['riser','Riser','Transitions',2.2],['riserlong','Long riser','Transitions',4.2],
    ['downlifter','Downlifter','Transitions',2],['revcymbal','Reverse cymbal','Transitions',2.2],['tapestop','Tape stop','Transitions',1.1],['tapestart','Tape start','Transitions',1.1],
    ['impact','Impact','Hits',1.6],['subboom','Sub boom','Hits',2.4],['cinehit','Cinematic hit','Hits',3],['punch','Punch','Hits',.5],['kick','Kick','Hits',.6],
    ['snare','Snare crack','Hits',.5],['clap','Clap','Hits',.5],['snap','Finger snap','Hits',.3],['glassting','Glass ting','Hits',1.6],['clang','Metal clang','Hits',1.8],
    ['click','Click','Interface',.12],['pop','Pop','Interface',.25],['bubble','Bubble pop','Interface',.3],['ding','Ding','Interface',1.4],['notify','Notification','Interface',.9],
    ['success','Success','Interface',.9],['error','Error buzz','Interface',.6],['shutter','Camera shutter','Interface',.45],['typing','Typing','Interface',1.6],['swipe','Swipe','Interface',.3],
    ['toggle','Toggle','Interface',.15],['coin','Coin','Interface',.7],
    ['laser','Laser','Fun',.5],['zap','Zap','Fun',.4],['boing','Boing','Fun',.9],['scratch','Record scratch','Fun',.7],['heartbeat','Heartbeat','Fun',1.6],['glitch','Glitch burst','Fun',.6],
    ['static','Static burst','Fun',.8],['bassdrop','Bass drop','Fun',2.5],['jump8','8-bit jump','Fun',.35],['power8','8-bit power up','Fun',.9],['siren','Siren sweep','Fun',2],['countdown','Countdown beeps','Fun',4],
    ['wind','Wind','Ambience',6],['rain','Rain','Ambience',6],['vinyl','Vinyl crackle','Ambience',6],['room','Room tone','Ambience',6]
  ].map(([id, n, g, len]) => ({id, n, g, len}));
  const GROUPS = ['Transitions','Hits','Interface','Fun','Ambience'];

  async function render(id) {
    const it = LIST.find(x => x.id === id); if (!it) return null;
    const sr = 44100, len = it.len, N = Math.ceil(sr * len), ctx = new OfflineAudioContext(2, N, sr), t = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination);
    const nb = (() => { const b = ctx.createBuffer(1, N, sr), d = b.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; return b; })();
    const noise = (st = 0, dur = len) => { const s = ctx.createBufferSource(); s.buffer = nb; s.start(st, 0, dur); return s; };
    const osc = (type, f, st = 0, dur = len) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, st); o.start(st); o.stop(st + dur); return o; };
    const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filt = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
    const env = (g, st, a, peak, d, end = .0001) => { g.gain.setValueAtTime(.0001, st); g.gain.exponentialRampToValueAtTime(peak, st + a); g.gain.exponentialRampToValueAtTime(end, st + a + d); };
    const sweep = (p, st, from, to, dur, lin) => { p.setValueAtTime(from, st); lin ? p.linearRampToValueAtTime(to, st + dur) : p.exponentialRampToValueAtTime(to, st + dur); };
    const pan = v => { const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
    const blip = (type, f, st, dur, vol = .3, f2) => { const o = osc(type, f, st, dur + .02), g = gain(); if (f2) sweep(o.frequency, st, f, f2, dur); env(g, st, .005, vol, dur); chain(o, g, out); };
    const nhit = (st, f, q, dur, vol, type = 'bandpass') => { const g = gain(); env(g, st, .002, vol, dur); chain(noise(st, dur + .05), filt(type, f, q), g, out); };
    const W = (dur, f0, f1, pk, q = 1.3, vol = .9, rev) => { const f = filt('bandpass', f0, q), g = gain(), p = pan(0); sweep(f.frequency, 0, f0, f1, dur); if (rev) { g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(vol, dur * .95); g.gain.linearRampToValueAtTime(0, dur); } else env(g, 0, pk, vol, dur - pk); p.pan.setValueAtTime(-.6, 0); p.pan.linearRampToValueAtTime(.6, dur); chain(noise(), f, g, p, out); };
    switch (id) {
      case 'whoosh': W(.7, 300, 3200, .38); break;
      case 'whooshfast': W(.4, 500, 5000, .18, 1.6); break;
      case 'swish': W(.6, 600, 2400, .3, .8, .5); break;
      case 'whooshrev': W(.8, 2600, 400, .7, 1.3, .9, true); break;
      case 'swooshup': { W(.9, 250, 6000, .6, 1.5); blip('sine', 200, 0, .85, .08, 900); break; }
      case 'swooshdown': { W(.9, 5000, 250, .25, 1.5); blip('sine', 900, 0, .85, .08, 160); break; }
      case 'riser': case 'riserlong': { const f = filt('highpass', 400), g = gain(); sweep(f.frequency, 0, 400, 7000, len); g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(.55, len - .03); g.gain.linearRampToValueAtTime(0, len); chain(noise(), f, g, out);
        const o = osc('sawtooth', 180), g1 = gain(); sweep(o.frequency, 0, 160, 1200, len); g1.gain.setValueAtTime(.0001, 0); g1.gain.exponentialRampToValueAtTime(.1, len - .03); g1.gain.linearRampToValueAtTime(0, len); chain(o, filt('lowpass', 3000), g1, out); break; }
      case 'downlifter': { const f = filt('lowpass', 9000), g = gain(); sweep(f.frequency, 0, 9000, 200, len); env(g, 0, .02, .7, len - .02); chain(noise(), f, g, out); const o = osc('sine', 300), g1 = gain(); sweep(o.frequency, 0, 300, 40, len); env(g1, 0, .02, .35, len - .02); chain(o, g1, out); break; }
      case 'revcymbal': { const f = filt('highpass', 5000), g = gain(); g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(.7, len - .05); g.gain.linearRampToValueAtTime(0, len); chain(noise(), f, g, out); break; }
      case 'tapestop': { const o = osc('sawtooth', 220), o2 = osc('square', 110), g = gain(); sweep(o.frequency, 0, 220, 20, len); sweep(o2.frequency, 0, 110, 10, len); env(g, 0, .01, .25, len - .01); const lp = filt('lowpass', 2500); sweep(lp.frequency, 0, 2500, 150, len); o.connect(lp); o2.connect(lp); chain(lp, g, out); break; }
      case 'tapestart': { const o = osc('sawtooth', 20), o2 = osc('square', 10), g = gain(); sweep(o.frequency, 0, 20, 220, len * .9); sweep(o2.frequency, 0, 10, 110, len * .9); g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(.25, len * .9); g.gain.linearRampToValueAtTime(0, len); const lp = filt('lowpass', 200); sweep(lp.frequency, 0, 150, 2500, len); o.connect(lp); o2.connect(lp); chain(lp, g, out); break; }
      case 'impact': { blip('sine', 95, 0, 1.5, 1, 38); nhit(0, 2400, .5, .25, .8, 'lowpass'); break; }
      case 'subboom': { blip('sine', 70, 0, 2.3, 1, 28); blip('triangle', 140, 0, .6, .3, 50); nhit(0, 800, .5, .4, .4, 'lowpass'); break; }
      case 'cinehit': { blip('sine', 80, 0, 2.8, 1, 30); nhit(0, 1800, .4, .5, .9, 'lowpass'); [0, .12].forEach(d => nhit(d, 4200, 2, 1.8, .25)); blip('sawtooth', 55, 0, 2.5, .12, 41); break; }
      case 'punch': { blip('sine', 160, 0, .35, .9, 45); nhit(0, 1200, 1, .12, .7); break; }
      case 'kick': { blip('sine', 150, 0, .5, 1, 42); nhit(0, 3000, 1, .03, .5, 'highpass'); break; }
      case 'snare': { nhit(0, 2200, .7, .25, .8); blip('triangle', 220, 0, .15, .4, 160); break; }
      case 'clap': { [0, .012, .025].forEach(d => nhit(d, 1500, 1.2, .02, .6)); nhit(.035, 1400, 1, .3, .5); break; }
      case 'snap': { nhit(0, 2800, 3, .05, .9); blip('sine', 1800, 0, .04, .2, 900); break; }
      case 'glassting': { [1, 2.76, 5.4, 8.9].forEach((m, i) => blip('sine', 1200 * m, 0, 1.5 / (i + 1), .25 / (i + 1))); nhit(0, 7000, 3, .05, .2); break; }
      case 'clang': { [1, 1.47, 2.09, 2.56, 3.9].forEach((m, i) => blip('square', 310 * m, 0, 1.7 / (1 + i * .4), .08)); nhit(0, 3500, 1, .1, .4); break; }
      case 'click': { nhit(0, 4000, 4, .02, .6); blip('square', 1800, 0, .015, .15); break; }
      case 'pop': { blip('sine', 600, 0, .12, .6, 180); nhit(0, 1500, 2, .03, .3); break; }
      case 'bubble': { blip('sine', 300, 0, .18, .5, 1400); break; }
      case 'ding': { blip('sine', 1318, 0, 1.3, .4); blip('sine', 2636, 0, .6, .12); break; }
      case 'notify': { blip('sine', 880, 0, .3, .35); blip('sine', 1320, .14, .7, .35); break; }
      case 'success': { [523, 659, 784, 1046].forEach((f, i) => blip('triangle', f, i * .09, .5, .3)); break; }
      case 'error': { blip('square', 160, 0, .22, .25); blip('square', 120, .26, .3, .25); break; }
      case 'shutter': { nhit(0, 3000, 1.5, .04, .8); nhit(.12, 2200, 1.5, .06, .7); blip('square', 90, .12, .05, .2); break; }
      case 'typing': { for (let i = 0; i < 11; i++) { const st = i * .13 + Math.random() * .05; nhit(st, 2500 + Math.random() * 1500, 4, .03, .5); } break; }
      case 'swipe': W(.3, 1200, 4500, .1, 2, .5); break;
      case 'toggle': { blip('square', 1500, 0, .03, .15); nhit(0, 5000, 5, .02, .3); break; }
      case 'coin': { blip('square', 988, 0, .08, .2); blip('square', 1319, .08, .55, .2); break; }
      case 'laser': { blip('sawtooth', 1800, 0, .45, .3, 120); break; }
      case 'zap': { const o = osc('sawtooth', 120), m = osc('square', 37), mg = gain(400), g = gain(); m.connect(mg); mg.connect(o.frequency); env(g, 0, .005, .4, .38); chain(o, filt('bandpass', 1500, .7), g, out); nhit(0, 6000, 1, .3, .3, 'highpass'); break; }
      case 'boing': { const o = osc('sine', 200), l = osc('sine', 14), lg = gain(80), g = gain(); l.connect(lg); lg.connect(o.frequency); sweep(o.frequency, 0, 200, 420, .85); env(g, 0, .01, .5, .85); chain(o, g, out); break; }
      case 'scratch': { const f = filt('bandpass', 900, 3), g = gain(.0001); [[0, 400, 2200], [.25, 2200, 300], [.45, 300, 1800]].forEach(([st, a, b]) => { sweep(f.frequency, st, a, b, .2); g.gain.setValueAtTime(.0001, st); g.gain.exponentialRampToValueAtTime(.8, st + .03); g.gain.exponentialRampToValueAtTime(.0001, st + .2); }); chain(noise(), f, g, out); break; }
      case 'heartbeat': { [0, .28, .8, 1.08].forEach((st, i) => blip('sine', i % 2 ? 50 : 60, st, .25, i % 2 ? .6 : .9, 35)); break; }
      case 'glitch': { for (let i = 0; i < 9; i++) { const st = i * .06, f = 200 + Math.random() * 3000; Math.random() > .4 ? blip('square', f, st, .05, .2) : nhit(st, f, 2, .05, .5); } break; }
      case 'static': { const f = filt('highpass', 1500), g = gain(); env(g, 0, .01, .5, .75); const a = gain(1), lfo = osc('square', 23), lg = gain(.6); lfo.connect(lg); lg.connect(a.gain); chain(noise(), f, a, g, out); break; }
      case 'bassdrop': { const o = osc('sawtooth', 110), g = gain(); sweep(o.frequency, 0, 120, 28, 2.3); env(g, 0, .02, .55, 2.3); chain(o, filt('lowpass', 500, 4), g, out); blip('sine', 60, 0, 2.4, .8, 30); break; }
      case 'jump8': { blip('square', 300, 0, .3, .18, 900); break; }
      case 'power8': { [262, 330, 392, 523, 659, 784, 1046].forEach((f, i) => blip('square', f, i * .07, .12, .15)); blip('square', 1046, .5, .35, .12); break; }
      case 'siren': { const o = osc('sawtooth', 600), l = osc('sine', 1.2), lg = gain(250), g = gain(); l.connect(lg); lg.connect(o.frequency); env(g, 0, .1, .2, 1.85); chain(o, filt('lowpass', 2500), g, out); break; }
      case 'countdown': { [0, 1, 2].forEach(i => blip('sine', 880, i, .18, .35)); blip('sine', 1760, 3, .7, .4); break; }
      case 'wind': { const f = filt('bandpass', 500, .6), g = gain(.5), l = osc('sine', .25), lg = gain(350); l.connect(lg); lg.connect(f.frequency); env(g, 0, 1.2, .5, len - 1.3); chain(noise(), filt('lowpass', 1600), f, g, out); break; }
      case 'rain': { const g = gain(); env(g, 0, .8, .35, len - .9); chain(noise(), filt('highpass', 900), filt('lowpass', 7000), g, out); for (let i = 0; i < 160; i++) nhit(Math.random() * (len - .2), 2000 + Math.random() * 5000, 6, .015, .12); break; }
      case 'vinyl': { const g = gain(); env(g, 0, .3, .05, len - .4); chain(noise(), filt('lowpass', 3000), g, out); for (let i = 0; i < 220; i++) nhit(Math.random() * (len - .05), 1500 + Math.random() * 6000, 3, .006, .1 + Math.random() * .3); break; }
      case 'room': { const g = gain(); env(g, 0, .5, .06, len - .6); chain(noise(), filt('lowpass', 500), g, out); break; }
    }
    return ctx.startRendering();
  }
  let pv = null;
  async function preview(id) {
    try { const b = await render(id); if (!b) return; const ac = pv && pv.ctx.state !== 'closed' ? pv.ctx : new AudioContext(); if (pv && pv.src) try { pv.src.stop(); } catch (e) {}
      const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(); pv = {ctx:ac, src:s}; } catch (e) {}
  }
  DT.sfx = {LIST, GROUPS, render, preview};
})();
