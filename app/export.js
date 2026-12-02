/* DeTrim 0.4: exporters. Real MP4 (H.264 + AAC) with WebCodecs, WebM fallback, WAV, ZIP. */
(() => {
const DT = window.DT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SR = 48000;

async function supported(cfg, kind) { try { const r = await (kind === 'a' ? AudioEncoder : VideoEncoder).isConfigSupported(cfg); return r && r.supported ? r.config : null; } catch (e) { return null; } }
function avcFor(w, h) { const a = w * h; return a <= 921600 ? ['avc1.640028','avc1.4d0028','avc1.42001f'] : a <= 2228224 ? ['avc1.640028','avc1.640032','avc1.4d0028'] : a <= 3686400 ? ['avc1.640032','avc1.640033'] : a <= 9437184 ? ['avc1.640033','avc1.640034','avc1.64003c'] : ['avc1.64003c','avc1.64003d','avc1.64003e']; }
function hevcFor(w, h) { const a = w * h; return a <= 2228224 ? ['hvc1.1.6.L123.B0','hvc1.1.6.L150.B0'] : a <= 9437184 ? ['hvc1.1.6.L153.B0','hvc1.1.6.L156.B0','hvc1.1.6.L150.B0'] : ['hvc1.1.6.L180.B0','hvc1.1.6.L183.B0','hvc1.1.6.L186.B0']; }
function av1For(w, h) { const a = w * h; return a <= 2228224 ? ['av01.0.08M.08','av01.0.09M.08'] : a <= 9437184 ? ['av01.0.12M.08','av01.0.13M.08'] : ['av01.0.16M.08','av01.0.17M.08']; }
async function caps(w = 1080, h = 1920, fps = 30) {
  const out = {webcodecs: typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined', h264:null, vp9:null, aac:null, opus:null};
  if (!out.webcodecs) return out;
  for (const c of avcFor(w, h)) { const s = await supported({codec:c, width:w, height:h, bitrate:8e6, framerate:fps, avc:{format:'avc'}}); if (s) { out.h264 = c; break; } }
  for (const c of (w * h > 9437184 ? ['vp09.00.61.08','vp09.00.60.08'] : w * h > 2228224 ? ['vp09.00.51.08','vp09.00.50.08','vp09.00.40.08'] : ['vp09.00.40.08','vp09.00.10.08','vp8'])) { const s = await supported({codec:c, width:w, height:h, bitrate:8e6, framerate:fps}); if (s) { out.vp9 = c; break; } }
  for (const c of hevcFor(w, h)) { const s = await supported({codec:c, width:w, height:h, bitrate:8e6, framerate:fps}); if (s) { out.hevc = c; break; } }
  for (const c of av1For(w, h)) { const s = await supported({codec:c, width:w, height:h, bitrate:8e6, framerate:fps}); if (s) { out.av1 = c; break; } }
  if (await supported({codec:'mp4a.40.2', sampleRate:SR, numberOfChannels:2, bitrate:192000}, 'a')) out.aac = 'mp4a.40.2';
  if (await supported({codec:'opus', sampleRate:SR, numberOfChannels:2, bitrate:160000}, 'a')) out.opus = 'opus';
  return out;
}

/* Offline mix of every clip with sound in a video project */
async function decodeMedia(m, ctx) {
  if (m.abuf !== undefined) return m.abuf;
  try { const ab = await m.blob.arrayBuffer(); m.abuf = await ctx.decodeAudioData(ab); } catch (e) { m.abuf = null; }
  return m.abuf;
}
/* Loudness (ITU-R BS.1770, K-weighted, gated) and a look-ahead peak limiter for the final mix */
function lufs(buf) {
  const sr = buf.sampleRate, chs = [];
  // K-weighting: high shelf then high pass (coefficients for 48 kHz, close enough at 44.1)
  const bq = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  for (let c = 0; c < buf.numberOfChannels; c++) { const s1 = bq(buf.getChannelData(c), 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585); chs.push(bq(s1, 1, -2, 1, -1.99004745483398, .99007225036621)); }
  const blk = Math.round(sr * .4), hop = Math.round(sr * .1), z = [];
  for (let a = 0; a + blk <= buf.length; a += hop) { let s = 0; for (const ch of chs) { let q = 0; for (let i = a; i < a + blk; i++) q += ch[i] * ch[i]; s += q / blk; } z.push(s); }
  if (!z.length) return -70; const L = v => -.691 + 10 * Math.log10(v + 1e-12);
  const abs = z.filter(v => L(v) > -70); if (!abs.length) return -70;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10, g = abs.filter(v => L(v) > rel);
  return L(g.reduce((a, b) => a + b, 0) / Math.max(1, g.length));
}
function master(buf, o) {
  o = o || {}; const n = buf.length, sr = buf.sampleRate, C = buf.numberOfChannels, ch = Array.from({length:C}, (_, c) => buf.getChannelData(c));
  let gain = 1, before = lufs(buf);
  if (o.target != null && before > -60) gain = Math.pow(10, Math.max(-24, Math.min(9, o.target - before)) / 20);
  const ceil = Math.pow(10, (o.ceiling ?? -1) / 20), la = Math.round(sr * .005), rel = 1 - Math.exp(-1 / (sr * .08));
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) { let pk = 0; for (let c = 0; c < C; c++) pk = Math.max(pk, Math.abs(ch[c][i] * gain)); need[i] = pk > ceil ? ceil / pk : 1; }
  // sliding minimum over the next la samples, then a box filter so the gain ramps down before each peak
  const mn = new Float32Array(n), dq = new Int32Array(n + la + 2); let h = 0, t = 0;
  for (let i = n - 1; i >= 0; i--) { while (t > h && need[dq[t - 1]] >= need[i]) t--; dq[t++] = i; while (dq[h] > i + la) h++; mn[i] = need[dq[h]]; }
  const sm = new Float32Array(n); let acc = 0; for (let i = 0; i < n; i++) { acc += mn[i]; if (i >= la) acc -= mn[i - la]; sm[i] = acc / Math.min(la, i + 1); }
  let g = 1; for (let i = 0; i < n; i++) { const tg = sm[i]; g = tg < g ? tg : g + (tg - g) * rel; for (let c = 0; c < C; c++) ch[c][i] = Math.max(-ceil, Math.min(ceil, ch[c][i] * gain * g)); }
  return {before:Math.round(before * 10) / 10, after:Math.round(lufs(buf) * 10) / 10, gainDb:Math.round(20 * Math.log10(gain) * 10) / 10};
}
async function mixProject(P, media, dur, onStep) {
  const U = DT.fxu, n = Math.max(1, Math.ceil(dur * SR));
  const ctx = new OfflineAudioContext(2, n, SR), master = ctx.createGain(); master.connect(ctx.destination);
  const dec = new (window.AudioContext || window.webkitAudioContext)();
  let any = false;
  for (const t of P.tracks) {
    if (t.mute) continue;
    for (const c of t.clips) {
      if (c.type !== 'audio' && !(c.type === 'video' && !c.detached)) continue;
      const m = media.get(c.media); if (!m) continue;
      const buf = await decodeMedia(m, dec); if (!buf) continue; onStep && onStep();
      const len = U.clen(c); if (c.start >= dur) continue;
      const src = ctx.createBufferSource(); src.buffer = buf;
      if (c.curve) { const N = 64, vals = new Float32Array(N); for (let i = 0; i < N; i++) vals[i] = U.rateAt(c, len * i / (N - 1)); src.playbackRate.setValueCurveAtTime(vals, c.start, len); }
      else src.playbackRate.value = c.speed || 1;
      const g = ctx.createGain(), vol = c.volume ?? 1;
      g.gain.setValueAtTime(c.afi > 0 ? 0 : vol, c.start);
      if (c.afi > 0) g.gain.linearRampToValueAtTime(vol, c.start + Math.min(c.afi, len));
      if (c.afo > 0) { g.gain.setValueAtTime(vol, Math.max(c.start, c.start + len - c.afo)); g.gain.linearRampToValueAtTime(0, c.start + len); }
      src.connect(g); g.connect(master);
      try { src.start(c.start, Math.max(0, c.in), Math.max(.01, c.out - c.in)); any = true; } catch (e) {}
    }
  }
  try { dec.close(); } catch (e) {}
  const out = await ctx.startRendering();
  return {buffer:out, any};
}

function wav(buffer) {
  const ch = Math.min(2, buffer.numberOfChannels), n = buffer.length, sr = buffer.sampleRate, bytes = 44 + n * ch * 2, b = new ArrayBuffer(bytes), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, bytes - 8, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const d = []; for (let c = 0; c < ch; c++) d.push(buffer.getChannelData(c));
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, d[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([b], {type:'audio/wav'});
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function zip(files) {
  const parts = [], central = []; let off = 0; const enc = new TextEncoder();
  for (const f of files) {
    const data = new Uint8Array(f.data instanceof Blob ? await f.data.arrayBuffer() : f.data), name = enc.encode(f.name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
  }
  const csize = central.reduce((a, p) => a + p.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], {type:'application/zip'});
}

/* Encode an AudioBuffer with an AudioEncoder into a muxer */
async function encodeAudio(buffer, codec, muxer, onProg) {
  let err = null;
  const enc = new AudioEncoder({output:(chunk, meta) => muxer.addAudioChunk(chunk, meta), error:e => { err = e; }});
  enc.configure({codec, sampleRate:SR, numberOfChannels:2, bitrate:codec === 'opus' ? 160000 : 192000});
  const L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L, step = 4096;
  for (let i = 0; i < buffer.length; i += step) {
    const n = Math.min(step, buffer.length - i), data = new Float32Array(n * 2); data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
    const ad = new AudioData({format:'f32-planar', sampleRate:SR, numberOfFrames:n, numberOfChannels:2, timestamp:Math.round(i / SR * 1e6), data});
    enc.encode(ad); ad.close();
    if (enc.encodeQueueSize > 20) await sleep(1);
    if (onProg && i % (step * 40) === 0) onProg(i / buffer.length);
    if (err) throw err;
  }
  await enc.flush(); enc.close(); if (err) throw err;
}
async function resample(buffer) {
  if (buffer.sampleRate === SR && buffer.numberOfChannels === 2) return buffer;
  const ctx = new OfflineAudioContext(2, Math.ceil(buffer.duration * SR), SR), s = ctx.createBufferSource(); s.buffer = buffer; s.connect(ctx.destination); s.start(); return ctx.startRendering();
}
async function audioFile(buffer, onProg) {
  const c = await caps(); buffer = await resample(buffer);
  if (c.aac && window.Mp4Muxer) {
    const muxer = new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(), audio:{codec:'aac', numberOfChannels:2, sampleRate:SR}, fastStart:'in-memory', firstTimestampBehavior:'offset'});
    await encodeAudio(buffer, c.aac, muxer, onProg); muxer.finalize();
    return {blob:new Blob([muxer.target.buffer], {type:'audio/mp4'}), ext:'m4a'};
  }
  return null;
}

/* Video export. o: {w,h,fps,dur,bitrate,frame:async(T, canvas)=>void, audio: AudioBuffer|null, onProgress, cancelled, prefer:'mp4'|'webm'} */
async function video(o) {
  const c = await caps(o.w, o.h, o.fps);
  if (!c.webcodecs) throw new Error('This browser cannot encode video. Use Chrome or Edge on a computer, or the desktop app.');
  const want = o.prefer || 'mp4'; let fmt, vcodec, mcodec;
  if (want === 'mp4-hevc') { if (!c.hevc) throw new Error('This computer cannot encode HEVC at ' + o.w + ' x ' + o.h + '. Pick H.264 or AV1.'); fmt = 'mp4'; vcodec = c.hevc; mcodec = 'hevc'; }
  else if (want === 'mp4-av1') { if (!c.av1) throw new Error('This computer cannot encode AV1 at ' + o.w + ' x ' + o.h + '. Pick H.264 or HEVC.'); fmt = 'mp4'; vcodec = c.av1; mcodec = 'av1'; }
  else if (want === 'webm' && c.vp9) { fmt = 'webm'; vcodec = c.vp9; }
  else if (c.h264) { fmt = 'mp4'; vcodec = c.h264; mcodec = 'avc'; }
  else if (c.hevc) { fmt = 'mp4'; vcodec = c.hevc; mcodec = 'hevc'; }
  else if (c.vp9) { fmt = 'webm'; vcodec = c.vp9; }
  else throw new Error('No video encoder on this computer can make ' + o.w + ' x ' + o.h + ' at ' + o.fps + ' fps. Try a smaller size.');
  const aCodec = fmt === 'mp4' ? (c.aac || c.opus) : c.opus;
  const hasAudio = !!(o.audio && aCodec);
  let muxer;
  if (fmt === 'mp4') muxer = new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(), video:{codec:mcodec, width:o.w, height:o.h, frameRate:o.fps}, audio:hasAudio ? {codec:aCodec === 'opus' ? 'opus' : 'aac', numberOfChannels:2, sampleRate:SR} : undefined, fastStart:'in-memory', firstTimestampBehavior:'offset'});
  else muxer = new WebMMuxer.Muxer({target:new WebMMuxer.ArrayBufferTarget(), video:{codec:vcodec.startsWith('vp8') ? 'V_VP8' : 'V_VP9', width:o.w, height:o.h, frameRate:o.fps}, audio:hasAudio ? {codec:'A_OPUS', numberOfChannels:2, sampleRate:SR} : undefined, firstTimestampBehavior:'offset'});
  let err = null;
  const enc = new VideoEncoder({output:(chunk, meta) => muxer.addVideoChunk(chunk, meta), error:e => { err = e; }});
  enc.configure(Object.assign({codec:vcodec, width:o.w, height:o.h, bitrate:Math.min(o.bitrate, 4e8), framerate:o.fps, latencyMode:'quality', bitrateMode:'variable'}, mcodec === 'avc' ? {avc:{format:'avc'}} : mcodec === 'hevc' ? {hevc:{format:'hevc'}} : {}));
  const total = Math.max(1, Math.round(o.dur * o.fps)), canvas = o.canvas;
  for (let i = 0; i < total; i++) {
    if (o.cancelled && o.cancelled()) { try { enc.close(); } catch (e) {} return null; }
    const T = i / o.fps; await o.frame(T, canvas);
    const vf = new VideoFrame(canvas, {timestamp:Math.round(i * 1e6 / o.fps), duration:Math.round(1e6 / o.fps)});
    enc.encode(vf, {keyFrame:i % Math.round(o.fps * 2) === 0}); vf.close();
    while (enc.encodeQueueSize > 4) await sleep(2);
    if (err) throw err;
    o.onProgress && o.onProgress((i + 1) / total * (hasAudio ? .92 : 1), 'video', i, total);
  }
  await enc.flush(); enc.close(); if (err) throw err;
  if (hasAudio) { const ab = await resample(o.audio); await encodeAudio(ab, fmt === 'mp4' ? aCodec : 'opus', muxer, p => o.onProgress && o.onProgress(.92 + p * .08, 'audio')); }
  muxer.finalize();
  return {blob:new Blob([muxer.target.buffer], {type:fmt === 'mp4' ? 'video/mp4' : 'video/webm'}), ext:fmt, audio:hasAudio, audioCodec:hasAudio ? aCodec : null, codec:vcodec};
}
DT.exp = {caps, mixProject, wav, zip, video, audioFile, resample, SR, lufs, master};
})();
