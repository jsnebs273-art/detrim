/* Person cutout: finds the person in a photo or video, on this computer, and keeps a small mask per frame. */
(function () {
  const DT = window.DT, store = new Map(), busy = new Map();
  let segP = null;
  const W0 = 320;
  function load() {
    if (segP) return segP;
    segP = new Promise((res, rej) => {
      const go = () => {
        try {
          const S = new window.SelfieSegmentation({locateFile: f => f});
          S.setOptions({modelSelection:1, selfieMode:false});
          let pending = null, cur = 1; S.onResults(r => { const p = pending; pending = null; if (p) p(r.segmentationMask); });
          const run = async (img, model = 1) => { if (model !== cur) { cur = model; S.setOptions({modelSelection:model, selfieMode:false}); } await S.initialize(); return new Promise(async (ok, bad) => { pending = ok; try { await S.send({image:img}); } catch (e) { pending = null; bad(e); } }); };
          res({run});
        } catch (e) { rej(e); }
      };
      if (window.SelfieSegmentation) { go(); return; }
      // the tool comes in five parts so each file stays small; they load one after another
      const files = ['segment-data-1.js', 'segment-data-2.js', 'segment-data-3.js', 'segment-data-4.js', 'segment.js'];
      const next = i => { if (i >= files.length) { go(); return; } const s = document.createElement('script'); s.src = 'vendor/' + files[i]; s.onload = () => next(i + 1); s.onerror = () => rej(new Error('The cutout tool could not load.')); document.head.appendChild(s); };
      next(0);
    });
    segP.catch(() => { segP = null; });
    return segP;
  }
  const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d', {willReadFrequently:true});
  function grab(maskImg, w, h) {
    tmp.width = w; tmp.height = h; tctx.clearRect(0, 0, w, h); tctx.drawImage(maskImg, 0, 0, w, h);
    const d = tctx.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(d[i * 4 + 3] === 255 ? d[i * 4] : d[i * 4 + 3], d[i * 4]);
    return out;
  }
  async function persist(id, sg) {
    const n = sg.frames.length, data = new Uint8Array(n * sg.w * sg.h); sg.frames.forEach((f, i) => data.set(f, i * sg.w * sg.h));
    try { await DT.idb.put('kv', {id:'seg:' + id, fps:sg.fps, w:sg.w, h:sg.h, n, data}); } catch (e) {}
  }
  async function restore(id) {
    if (store.has(id)) return store.get(id);
    let r = null; try { r = await DT.idb.get('kv', 'seg:' + id); } catch (e) {}
    if (!r || !r.data) return null;
    const sz = r.w * r.h, frames = []; for (let i = 0; i < r.n; i++) frames.push(r.data.subarray(i * sz, (i + 1) * sz));
    const sg = {fps:r.fps, w:r.w, h:r.h, frames, cache:new Map()}; store.set(id, sg); return sg;
  }
  // m: media record {id, kind, url, img, w, h, dur}. onProg(0..1). Returns the mask set.
  async function analyse(m, onProg, fps = 24) {
    if (busy.has(m.id)) return busy.get(m.id);
    const job = (async () => {
      const S = await load(), model = Math.abs((m.w || 16) / (m.h || 9) - 1) < .25 ? 0 : 1, w = W0, h = Math.max(8, Math.round(W0 * (m.h || 9) / (m.w || 16)));
      if (m.kind === 'image') { const f = grab(await S.run(m.img, model), w, h); const sg = {fps:1, w, h, frames:[f], cache:new Map()}; store.set(m.id, sg); persist(m.id, sg); onProg && onProg(1); return sg; }
      const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = m.url;
      await new Promise(r => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 8000); });
      const dur = v.duration || m.dur || 0, n = Math.max(1, Math.ceil(dur * fps)), frames = [];
      for (let i = 0; i < n; i++) {
        const t = Math.min(dur - .001, i / fps);
        await new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; v.addEventListener('seeked', fin, {once:true}); setTimeout(fin, 1500); v.currentTime = t; });
        frames.push(grab(await S.run(v, model), w, h));
        if (onProg && i % 4 === 0) onProg(i / n);
      }
      v.removeAttribute('src'); v.load();
      const sg = {fps, w, h, frames, cache:new Map()}; store.set(m.id, sg); await persist(m.id, sg); onProg && onProg(1); return sg;
    })();
    busy.set(m.id, job); try { return await job; } finally { busy.delete(m.id); }
  }
  // a soft mask picture for one moment; expand grows or shrinks the edge
  function maskAt(sg, t, expand = 0) {
    const i = Math.max(0, Math.min(sg.frames.length - 1, Math.round(t * sg.fps))), key = i + '|' + expand.toFixed(2);
    let cv = sg.cache.get(key); if (cv) return cv;
    if (sg.cache.size > 8) sg.cache.delete(sg.cache.keys().next().value);
    cv = document.createElement('canvas'); cv.width = sg.w; cv.height = sg.h; const g = cv.getContext('2d'), id = g.createImageData(sg.w, sg.h), f = sg.frames[i];
    const thr = .5 - expand, lo = thr - .12, hi = thr + .12;
    for (let j = 0; j < f.length; j++) { const v = f[j] / 255, a = v <= lo ? 0 : v >= hi ? 1 : (v - lo) / (hi - lo); id.data[j * 4] = id.data[j * 4 + 1] = id.data[j * 4 + 2] = 255; id.data[j * 4 + 3] = Math.round(a * a * (3 - 2 * a) * 255); }
    g.putImageData(id, 0, 0); sg.cache.set(key, cv); return cv;
  }
  DT.seg = {load, analyse, restore, get:id => store.get(id), busy:id => busy.has(id), maskAt, forget:id => { store.delete(id); try { DT.idb.del('kv', 'seg:' + id); } catch (e) {} }};
})();
