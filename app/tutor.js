/* DeTrim guided tutorials: courses of hands-on lessons that point at what to click, what to search and wait for you to do it */
(() => {
const DT = window.DT, st = DT.st, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const ed = () => DT.ed, P = () => ed() && ed().proj(), inEd = () => !!P() && !$('#ed').hidden;
const clips = () => P() ? P().tracks.flatMap(t => t.clips) : [], main = () => { const p = P(); if (!p) return []; const t = p.tracks.find(x => x.id === p.main); return t ? t.clips : []; };
const sel = () => ed() && ed().sel(), vsel = () => { const c = sel(); return c && (c.type === 'video' || c.type === 'image') ? c : null; }, media = () => P() ? P().media.map(m => ed().media().get(m.id)).filter(Boolean) : [];
const beats = () => P() ? P().markers.filter(m => m.k === 'beat').length : 0, vis = s => { const e = $(s); return !!(e && e.offsetParent !== null && !e.hidden); };
st.tut = st.tut || {};

/* practice media: four photos and a drum loop, so every lesson works without your own files */
async function practice() {
  if (!inEd()) return; const have = media().map(m => m.name);
  for (const n of ['city', 'canal', 'forest', 'night']) { if (have.includes('Practice ' + n + '.jpg')) continue; try { const b = await (await fetch('img/' + n + '.jpg')).blob(); await ed().addMedia(b, 'Practice ' + n + '.jpg', 'image'); } catch (e) {} }
  if (!have.includes('Practice beat.wav')) {
    const sr = 44100, len = 16, ctx = new OfflineAudioContext(2, sr * len, sr), per = .5;
    for (let t = 0; t < len; t += per) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .18); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + .32);
      const h = ctx.createBufferSource(), nb = ctx.createBuffer(1, sr * .05, sr), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); h.buffer = nb; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000; const hg = ctx.createGain(); hg.gain.value = t >= 4 ? .35 : 0; h.connect(hp); hp.connect(hg); hg.connect(ctx.destination); h.start(t + per / 2); }
    const buf = await ctx.startRendering(); await ed().addMedia(DT.exp.wav(buf), 'Practice beat.wav', 'audio');
  }
  ed().setLib('media');
}
const ensureClips = async n => { if (main().length >= n) return; await practice(); const ids = media().filter(m => m.kind !== 'audio').map(m => m.id); for (let i = main().length; i < n && ids.length; i++) { const b = $(`.mcard[data-dragm="${ids[i % ids.length]}"] [data-addm]`); if (b) b.click(); await new Promise(r => setTimeout(r, 60)); } };
const ensureSong = async () => { if (clips().some(c => c.type === 'audio')) return; await practice(); const m = media().find(x => x.name === 'Practice beat.wav'); const b = m && $(`.mcard[data-dragm="${m.id}"] [data-addm]`); if (b) b.click(); };
const pick = n => async () => { await ensureClips(n); ed().deselect(); };
const fxOn = id => clips().some(c => c.fx.some(f => f.id === id));
const PRACTICE = {label:'Use practice clips', run:practice};

/* lessons. Each step: say (what to do), el (what to point at), done (checked twice a second) or next (a Next button), prep (runs first) */
const L = {
  first:{n:'Your first edit', min:3, steps:[
    {say:'Welcome to the Video studio. First you need clips. Click <b>Import media</b> and pick videos or photos from your PC, or use the practice clips.', el:'[data-act=import]', act:PRACTICE, done:() => media().filter(m => m.kind !== 'audio').length >= 2},
    {say:'Your files wait in the <b>Media</b> tab. Hover a clip and click <b>+</b> to put it on the timeline.', el:'.mcard', prep:() => ed().setLib('media'), done:() => main().length >= 1},
    {say:'Add two more clips the same way. They line up one after another on the <b>Main</b> track.', el:'.mcard [data-addm]', done:() => main().length >= 3},
    {say:'Press <kbd>Space</kbd> or click <b>Play</b> to watch it.', el:'#tPlay', done:() => ed().isPlaying()},
    {say:'When you are happy, <b>Export</b> saves a real MP4. Click it to see the options.', el:'#exportBtn', done:() => vis('#expbox')},
    {say:'Pick the resolution (4K is free), frame rate and quality here, then <b>Export</b>. You can close this for now: you just made your first edit.', el:'#expbox', next:true}]},
  cut:{n:'Cut, trim and undo', min:3, steps:[
    {say:'Click the first clip on the timeline to select it.', el:'#tracks .trk.main .clip', prep:pick(2), done:() => !!vsel()},
    {say:'Click the ruler above the clip, somewhere in its middle, to move the playhead there.', el:'.truler', done:() => ed().time() > .2},
    {say:'Press <kbd>S</kbd> or click <b>Split</b>. The clip is cut in two at the playhead.', el:'#bSplit', mark:() => main().length, done:m => main().length > m},
    {say:'Click the piece you do not want and press <kbd>Delete</kbd>. <kbd>Shift</kbd> + <kbd>Delete</kbd> also closes the gap.', el:'#tracks .trk.main', mark:() => main().length, done:m => main().length < m},
    {say:'Drag the left or right edge of any clip to trim it. Press <kbd>Q</kbd> or <kbd>W</kbd> to trim the start or end to the playhead and close the gap.', el:'#tracks .trk.main .clip', next:true},
    {say:'Made a mistake? <kbd>Ctrl</kbd> + <kbd>Z</kbd> undoes, <kbd>Ctrl</kbd> + <kbd>Y</kbd> redoes. Try undo now.', el:'#bUndo', mark:() => JSON.stringify(main().map(c => c.id + c.out)), done:m => JSON.stringify(main().map(c => c.id + c.out)) !== m}]},
  title:{n:'Add an animated title', min:3, steps:[
    {say:'Open the <b>Text</b> tab on the left.', el:'[data-ltab=text]', prep:() => ensureClips(1), done:() => ed().libTab() === 'text'},
    {say:'Click a style. <b>Impact</b> is the classic edit title. It lands at the playhead.', el:'.vcard[data-vk=text]', done:() => clips().some(c => c.type === 'text')},
    {say:'In the right panel, replace the words with your own.', el:'#insp', mark:() => (clips().find(c => c.type === 'text') || {text:{}}).text.s, done:m => { const c = clips().find(c => c.type === 'text'); return c && c.text.s !== m; }},
    {say:'Under the text box pick an <b>In</b> animation like Pop or Typewriter, and an <b>Out</b> animation. Long titles wrap by themselves to stay inside the frame.', el:'#insp', next:true},
    {say:'Drag the title in the preview to move it. Keep it away from faces and out of the bottom fifth: TikTok puts its buttons there.', el:'#cv', next:true}]},
  beats:{n:'Cut on the beat', min:4, steps:[
    {say:'Add a song: import one, or this lesson adds a practice beat for you.', el:'[data-act=import]', prep:() => ensureSong(), done:() => clips().some(c => c.type === 'audio')},
    {say:'With nothing selected, the right panel shows <b>Detect beats</b>. Click it.', el:'[data-act=beats]', prep:() => { ed().deselect(); }, done:() => beats() > 0},
    {say:'Yellow beat markers sit on the ruler now. With <b>Snap</b> on, clip edges and the playhead stick to them.', el:'.truler', next:true},
    {say:'Add clips and drag their edges onto the markers, so every cut lands on a beat.', el:'#tracks .trk.main', prep:() => ensureClips(3), next:true},
    {say:'Shortcut: select a video clip, open <b>Speed</b> in the right panel and press <b>Ramp to the beat</b> for a velocity edit.', el:'#insp', next:true}]},
  auto:{n:'Auto edit in one click', min:2, steps:[
    {say:'You need clips and a song. Use your own, or the practice clips.', el:'[data-act=import]', act:PRACTICE, prep:() => practice(), done:() => media().length >= 3},
    {say:'Open the <b>AI</b> tab. The Auto edit card is at the top.', el:'[data-ltab=ai]', done:() => ed().libTab() === 'ai'},
    {say:'Pick a style, for example <b>Casual</b> or <b>Velocity</b>, and set the intensity slider.', el:'.autobox .chips', next:true},
    {say:'Type a short hook title if you want one, then click <b>Make it</b>.', el:'[data-act=autoedit]', done:() => main().some(c => c.auto)},
    {say:'Done. Press <kbd>Space</kbd> to watch. <b>Another version</b> picks other shots, <b>Check and fix</b> looks for problems. Everything stays editable.', el:'.autobox', next:true}]},
  search:{n:'Find any tool with Ctrl K', min:2, steps:[
    {say:'Click a clip on the timeline to select it.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Press <kbd>Ctrl</kbd> + <kbd>K</kbd> or click the search bar at the top.', el:'#cmdBtn', done:() => vis('#pal')},
    {say:'Type <b>shake</b>.', el:'#palq', done:() => /shake/i.test(($('#palq') || {}).value || '')},
    {say:'Click <b>Camera shake</b> in the list (use the arrow keys and <kbd>Enter</kbd> if you like the keyboard). It is added to your clip.', el:'#pallist', done:() => fxOn('shake')},
    {say:'Its settings are in the right panel under <b>Effects</b>: strength, speed, and <b>Drive</b> to make it hit on beats or follow the bass.', el:'#insp', next:true}]},
  shake:{n:'Shakes that hit the beat', min:3, steps:[
    {say:'Click a video or photo clip on the <b>Main</b> track to select it.', el:'#tracks .trk.main .clip', prep:async () => { await ensureClips(2); await ensureSong(); ed().deselect(); }, done:() => !!vsel()},
    {say:'Open the <b>Effects</b> tab on the left.', el:'[data-ltab=effects]', done:() => ed().libTab() === 'effects'},
    {say:'In the search box type <b>shake</b>.', el:'#libq', done:() => /shake/i.test(($('#libq') || {}).value || '')},
    {say:'Click <b>Camera shake</b>.', el:'.vcard[data-vk=fx][data-vv=shake]', done:() => fxOn('shake')},
    {say:'In the right panel set <b>Drive</b> to <b>On beats</b>. Detect beats first if the ruler has no yellow markers.', el:'#insp', next:true},
    {say:'Pro move: drop effects on empty space above your clips to make an <b>effect layer</b>. It shakes everything under it, like an adjustment layer in After Effects.', el:'#tracks', next:true}]},
  trans:{n:'Smooth transitions', min:2, steps:[
    {say:'Select the second clip on the timeline.', el:'#tracks .trk.main .clip:nth-child(2)', prep:pick(2), done:() => { const c = vsel(); return c && main().indexOf(c) > 0; }},
    {say:'Open the <b>Transitions</b> tab.', el:'[data-ltab=trans]', done:() => ed().libTab() === 'trans'},
    {say:'Click <b>Zoom blur</b>. It plays when this clip comes in.', el:'.vcard[data-vk=tr]', done:() => { const c = sel(); return c && c.tin && c.tin.type !== 'none'; }},
    {say:'Set its length in the right panel: 0.15 to 0.3 seconds feels snappy. Flash and whip for drops, fade for calm moments.', el:'#insp', next:true}]},
  keys:{n:'Keyframes: a smooth zoom', min:4, steps:[
    {say:'Click a clip on the <b>Main</b> track to select it.', el:'#tracks .trk.main .clip', prep:pick(1), done:() => !!vsel()},
    {say:'Press <kbd>Home</kbd> to put the playhead at the start, then open the <b>Transform</b> or <b>Video</b> tab in the right panel.', el:'#insp .itabs', next:true},
    {say:'Click the diamond next to <b>Scale</b>. That is your first keyframe.', el:'[data-kf="scale"]', done:() => { const c = vsel(); return c && c.kf && c.kf.scale && c.kf.scale.length >= 1; }},
    {say:'Move the playhead later in the clip, then change Scale to 1.3. A second keyframe appears by itself.', el:'#insp', done:() => { const c = vsel(); return c && c.kf && c.kf.scale && c.kf.scale.length >= 2; }},
    {say:'Open the <b>Graph Editor</b> to shape the motion.', el:'#bGraph', done:() => vis('#ge')},
    {say:'Select the keys and press <kbd>F9</kbd> for Easy Ease, or drag the handles. Steeper curve, faster move. Close it with the same button.', el:'#ge', next:true}]},
  color:{n:'Color like a pro', min:3, steps:[
    {say:'Click a clip on the <b>Main</b> track to select it.', el:'#tracks .trk.main .clip', prep:pick(2), done:() => !!vsel()},
    {say:'Open the <b>Filters</b> tab on the left.', el:'[data-ltab=looks]', done:() => ed().libTab() === 'looks'},
    {say:'Click any look you like, for example <b>Teal and orange</b> further down. It grades the selected clip.', el:'.vcard[data-vk=look]', done:() => { const c = vsel(); return c && c.look && c.look !== 'none'; }},
    {say:'In the right panel open <b>Color</b>. Lower the look strength to about 40 percent, then nudge contrast and saturation. Subtle looks more expensive.', el:'#insp', next:true},
    {say:'Different clips look different? Select one and press <b>Shot match</b> in Color: it matches it to the clip before.', el:'#insp', next:true}]},
  export:{n:'Export for TikTok, Reels and YouTube', min:2, steps:[
    {say:'Pick the canvas: 9:16 for TikTok and Reels, 16:9 for YouTube.', el:'#aspect', prep:() => ensureClips(1), next:true},
    {say:'Click <b>Export</b>.', el:'#exportBtn', done:() => vis('#expbox')},
    {say:'TikTok and Reels: MP4 H.264, 1080p, 30 or 60 fps, High quality. YouTube: 4K at 60 fps looks best. Keep Loudness on −14 LUFS so your sound never clips.', el:'#expbox', next:true}]}
};
const COURSES = [
  {id:'start', n:'Start here', d:'Everything you need for your first edit.', free:5, lessons:['first', 'cut', 'title', 'beats', 'auto']},
  {id:'fx', n:'Effects and transitions', d:'Shakes, effect layers and transitions that hit.', free:2, lessons:['search', 'shake', 'trans']},
  {id:'motion', n:'Motion and color', d:'Keyframes, the Graph Editor and grading.', free:1, lessons:['keys', 'color']},
  {id:'ship', n:'Finish and share', d:'Export settings that look right on every app.', free:1, lessons:['export']}
];

/* ---------- the guide overlay ---------- */
let run = null;
function ui() {
  let o = $('#tut'); if (o) return o;
  o = document.createElement('div'); o.id = 'tut'; o.innerHTML = '<div class="tring"></div><div class="tcard" role="dialog" aria-live="polite"></div>'; document.body.appendChild(o); return o;
}
async function start(id) {
  const les = L[id]; if (!les) return; const c = COURSES.find(x => x.lessons.includes(id)), idx = c.lessons.indexOf(id);
  if (st.plan === 'core' && idx >= c.free) { DT.toast('This lesson comes with Pro and Ultra.'); DT.openPlans && DT.openPlans(); return; }
  if (DT.closeDlg) DT.closeDlg();
  stop();
  if (!inEd()) { ed().newProject('1080x1920'); await new Promise(r => setTimeout(r, 500)); }
  try { if (ed().isPlaying()) $('#tPlay') && $('#tPlay').click(); if (vis('#ge')) $('#bGraph').click(); if (vis('#pal')) $('#pal').hidden = true; ed().deselect(); } catch (e) {}
  run = {id, les, i:-1, timer:0, tok:0}; ui().classList.add('on'); go(0);
}
async function go(i) {
  if (!run) return; const s = run.les.steps[i]; if (!s) { finish(); return; }
  const tok = ++run.tok; clearInterval(run.timer); run.i = i; run.busy = true; run.seen = null; paint();
  try { if (s.prep) await s.prep(); } catch (e) {} await new Promise(r => setTimeout(r, 120));
  if (!run || run.tok !== tok) return;
  try { run.mark = s.mark ? s.mark() : null; } catch (e) { run.mark = null; }
  run.busy = false; paint(); run.timer = setInterval(tick, 400);
}
function tick() {
  if (!run) return; const s = run.les.steps[run.i]; place();
  if (!run.busy && s.done && !s.next) { let ok = false; try { ok = s.done(run.mark); } catch (e) {}
    if (ok) { clearInterval(run.timer); const tok = run.tok, at = run.i, o = $('#tut .tcard'); if (o) o.classList.add('ok'); setTimeout(() => { if (run && run.tok === tok) go(at + 1); }, 650); } }
}
function paint() {
  if (!run) return; const s = run.les.steps[run.i], n = run.les.steps.length, card = $('#tut .tcard'); card.classList.remove('ok');
  card.innerHTML = `<div class="th"><span>${esc(run.les.n)}</span><span class="k">Step ${run.i + 1} of ${n}</span><button class="ib" data-tx aria-label="Close the lesson" title="Close the lesson"><svg class="i"><use href="#x"/></svg></button></div>
    <div class="tb"><i style="width:${Math.round((run.i + (run.busy ? 0 : .15)) / n * 100)}%"></i></div><p>${s.say}</p>
    <div class="tr">${run.i ? '<button class="btn xs" data-tb>Back</button>' : ''}<span class="sp"></span>${s.act ? `<button class="btn xs" data-ta>${s.act.label}</button>` : ''}${s.next ? `<button class="btn pri xs" data-tn>${run.i === n - 1 ? 'Finish' : 'Next'}</button>` : `<span class="k wait">${run.busy ? 'Setting up…' : 'Waiting for you'}</span><button class="lnk" data-tn>Skip</button>`}</div>`;
  const ti = run.i; card.querySelector('[data-tx]').onclick = stop; const b = card.querySelector('[data-tb]'); if (b) b.onclick = () => run && go(ti - 1);
  card.querySelector('[data-tn]').onclick = () => run && run.i === ti && go(ti + 1); const a = card.querySelector('[data-ta]'); if (a) a.onclick = async () => { a.disabled = true; try { await s.act.run(); } catch (e) {} a.disabled = false; };
  place();
}
function place() {
  if (!run) return; const s = run.les.steps[run.i], ring = $('#tut .tring'), card = $('#tut .tcard'); if (!s || !ring || !card) return;
  const e = s.el ? $$(s.el).find(x => x.offsetParent !== null && !x.closest('[hidden]')) : null;
  const W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight;
  if (!e) { ring.style.display = 'none'; card.style.left = Math.round((W - cw) / 2) + 'px'; card.style.top = Math.round(Math.max(16, H - ch - 90)) + 'px'; return; }
  if (run.seen !== e) { run.seen = e; try { e.scrollIntoView({block:'nearest', inline:'nearest'}); } catch (x) {} }
  const r0 = e.getBoundingClientRect(), pad = 6;
  const r = {left:Math.max(4, r0.left), top:Math.max(4, r0.top), right:Math.min(W - 4, r0.right), bottom:Math.min(H - 4, r0.bottom)}; r.width = Math.max(0, r.right - r.left); r.height = Math.max(0, r.bottom - r.top);
  ring.style.display = 'block'; Object.assign(ring.style, {left:r.left - pad + 'px', top:r.top - pad + 'px', width:r.width + pad * 2 + 'px', height:r.height + pad * 2 + 'px'});
  const cy = y => Math.max(12, Math.min(H - ch - 12, y)), hits = (x, y) => x < r.right + 8 && x + cw > r.left - 8 && y < r.bottom + 8 && y + ch > r.top - 8;
  const opts = [[r.right + 16, r.top], [r.left - cw - 16, r.top], [r.left, r.bottom + 14], [r.left, r.top - ch - 14], [r.right - cw, r.bottom + 14], [r.right - cw, r.top - ch - 14]].map(([x, y]) => [x, cy(y)]);
  let [x, y] = opts.find(([x, y]) => x >= 12 && x + cw <= W - 12 && !hits(x, y)) || opts.find(([x]) => x >= 12 && x + cw <= W - 12) || [W - cw - 16, H - ch - 16];
  card.style.left = Math.round(Math.max(12, Math.min(W - cw - 12, x))) + 'px'; card.style.top = Math.round(Math.max(12, Math.min(H - ch - 12, y))) + 'px';
}
function finish() {
  if (!run) return; const id = run.id; st.tut[id] = 1; DT.saveSettings && DT.saveSettings(); stop();
  const c = COURSES.find(x => x.lessons.includes(id)), nx = c && c.lessons[c.lessons.indexOf(id) + 1];
  DT.toast('Lesson done: ' + L[id].n + (nx ? '. Next up: ' + L[nx].n + ', in Accademia.' : '.'), 5000); DT.buddySay && DT.buddySay('Nice work! Lesson done.', null, 4000); renderAcademy();
}
function stop() { if (run) clearInterval(run.timer); run = null; renderAcademy(); const o = $('#tut'); if (o) o.classList.remove('on'); }
addEventListener('resize', () => run && place()); addEventListener('keydown', e => { if (run && e.key === 'Escape' && e.shiftKey) stop(); });

/* ---------- Accademia ---------- */
function renderAcademy() {
  const el = $('#levels'); if (!el) return; const all = st.plan !== 'core';
  const open = (c, i) => all || i < c.free, ids = COURSES.flatMap(c => c.lessons), total = ids.length, doneAll = ids.filter(id => st.tut[id]).length;
  let nx = null; for (const c of COURSES) c.lessons.forEach((id, i) => { if (!nx && !st.tut[id] && open(c, i)) nx = [c, id]; });
  const pct = (a, b) => Math.round(a / Math.max(1, b) * 100);
  const top = `<div class="panel acad-top">${nx ? `<div class="acad-next"><p class="k">Next up in ${esc(nx[0].n)}</p><h2>${esc(L[nx[1]].n)}</h2><p class="k">${L[nx[1]].min} min, ${L[nx[1]].steps.length} steps. No clips yet? The lesson brings practice clips.</p><button class="btn pri" data-tut="${nx[1]}"><svg class="i"><use href="#play"/></svg>Start lesson</button></div>` : `<div class="acad-next"><p class="k">All caught up</p><h2>You finished every lesson open to you</h2><p class="k">${all ? 'Run any lesson again from the list below.' : 'Pro and Ultra open the rest of the lessons.'}</p>${all ? '' : '<button class="btn pri" data-plans>See plans</button>'}</div>`}
    <div class="acad-sum"><b>${doneAll}<small> of ${total}</small></b><span class="k">lessons done</span><div class="bar"><i style="width:${pct(doneAll, total)}%"></i></div></div></div>`;
  const courses = COURSES.map(c => { const n = c.lessons.length, done = c.lessons.filter(id => st.tut[id]).length;
    return `<section class="panel acad-c"><div class="acad-h"><h3>${esc(c.n)}</h3><span class="k">${done} of ${n} done</span></div><p class="k acad-d">${esc(c.d)}${all ? '' : ` ${Math.min(c.free, n)} of ${n} free.`}</p><div class="bar"><i style="width:${pct(done, n)}%"></i></div>
      <ol class="acad-l">${c.lessons.map((id, i) => { const lk = !open(c, i), x = L[id], dn = !!st.tut[id];
        return `<li class="${dn ? 'done' : ''}${lk ? ' lock' : ''}"><span class="acad-n">${dn ? '<svg class="i"><use href="#check"/></svg>' : lk ? '<svg class="i"><use href="#lock"/></svg>' : i + 1}</span><span class="acad-t"><b>${esc(x.n)}</b><small>${x.min} min, ${x.steps.length} steps</small></span>${lk ? '<button class="btn xs" data-plans>Pro</button>' : `<button class="btn xs${dn ? '' : ' pri'}" data-tut="${id}">${dn ? 'Again' : 'Start'}</button>`}</li>`; }).join('')}</ol></section>`; }).join('');
  el.innerHTML = top + `<div class="acad-grid">${courses}</div>`;
  const card = $('#learnCard'); if (!card) return;
  card.innerHTML = nx ? `<h3>Keep learning <span class="k">${doneAll} of ${total} done</span></h3><p class="k">${esc(nx[0].n)}, guided lesson</p><b class="big">${esc(L[nx[1]].n)}</b><div class="bar"><i style="width:${pct(doneAll, total)}%"></i></div><div class="row"><button class="btn" data-tut="${nx[1]}">Start, ${L[nx[1]].min} min</button><button class="btn" data-go="accademia">All lessons</button></div>` : '<h3>Keep learning</h3><p class="k">You finished every guided lesson open to you.</p><div class="row"><button class="btn" data-go="accademia">All lessons</button></div>';
  if (DT.renderStats) DT.renderStats();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tut]'); if (b) { e.preventDefault(); start(b.dataset.tut); } });
DT.tutor = {start, stop, renderAcademy, lessons:L, courses:COURSES, practice};
setTimeout(renderAcademy, 0);
})();
