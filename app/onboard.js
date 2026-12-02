/* DeTrim 0.4: first-run setup and tour */
(() => {
const DT = window.DT, {$, $$, esc, toast} = DT, st = DT.st;
const box = $('#onb'), coach = $('#coach');
let step = 0;
const MAKES = [['shorts','Shorts, TikTok and Reels'],['youtube','YouTube videos'],['music','Music and beats'],['edits','Anime and gaming edits'],['photos','Photo slideshows']];
const UIF = [['inter','Inter'],['manrope','Manrope'],['grotesk','Space Grotesk'],['outfit','Outfit']];
const TF = [['syne','Syne'],['bodoni','Bodoni Moda'],['unbounded','Unbounded'],['grotesk','Space Grotesk']];
function mock(p) {
  const [n, a, b, bg] = p;
  return `<span class="mock" style="background:${bg}"><i class="ms" style="background:color-mix(in oklab,${bg} 80%,#fff 6%)"></i><i class="mp" style="background:color-mix(in oklab,${bg} 86%,#fff 9%)"><i style="background:linear-gradient(90deg,${a},${b})"></i></i><i class="mp2" style="background:color-mix(in oklab,${bg} 86%,#fff 9%)"></i><i class="mb" style="background:${a}"></i></span>`;
}
function dots() { return `<div class="odots">${[0,1,2,3,4].map(i => `<i class="${i === step ? 'on' : i < step ? 'done' : ''}"></i>`).join('')}</div>`; }
function nav(next, back) { return `<div class="ofoot">${dots()}<span class="sp"></span>${back ? '<button class="btn" data-ob="back">Back</button>' : '<button class="btn" data-ob="skip">Skip setup</button>'}<button class="btn pri" data-ob="next">${next}</button></div>`; }
function render() {
  const t = st.theme; let h = '';
  if (step === 0) h = `<div class="ohero"><svg class="mark big"><use href="#mark"/></svg><h1>Welcome to DeTrim</h1><p class="lede">Video and music, edited on your own computer. Set up your studio in under a minute: pick a look, a background and how dense you like it.</p></div>` + nav('Start setup', false);
  if (step === 1) h = `<h2>Pick your look</h2><p class="lede">Colors for the whole app. You can fine-tune them later in Appearance.</p><div class="othemes">${DT.PRESETS.map((p, i) => `<button class="oth" data-th="${i}" aria-pressed="${p[1] === t.p && p[3] === t.bg}">${mock(p)}<b>${p[0]}</b></button>`).join('')}</div>` + nav('Next', true);
  if (step === 2) h = `<h2>Background</h2><p class="lede">Drawn by your graphics card in your theme colors.</p><div class="obgs" id="obgs">${DT.BGS.map(([k, n]) => `<button class="bgt" data-bgs="${k}" aria-pressed="${t.bgs === k}"><canvas width="192" height="112"></canvas><span>${n}</span></button>`).join('')}</div>` + nav('Next', true);
  if (step === 3) h = `<h2>Layout and type</h2><p class="lede">Compact fits more tools on screen, like After Effects. Comfortable has more room.</p>
    <div class="ogrid"><div><span class="lbl">Density</span><div class="seg">${[[1,'Compact'],[0,'Comfortable']].map(([v, n]) => `<button data-dense="${v}" aria-pressed="${!!t.dense === !!v}">${n}</button>`).join('')}</div></div>
    <div><span class="lbl">Corners</span><div class="seg">${[[4,'Sharp'],[10,'Soft'],[16,'Round']].map(([v, n]) => `<button data-rad="${v}" aria-pressed="${Math.abs(t.r - v) <= 3}">${n}</button>`).join('')}</div></div>
    <div><span class="lbl">Interface font</span><div class="seg">${UIF.map(([v, n]) => `<button data-fu="${v}" aria-pressed="${t.fu === v}" style="font-family:'${n}',system-ui,sans-serif">${n}</button>`).join('')}</div></div>
    <div><span class="lbl">Title font</span><div class="seg">${TF.map(([v, n]) => `<button data-fd="${v}" aria-pressed="${t.fd === v}" style="font-family:'${n}',${v === 'bodoni' ? 'Georgia,serif' : 'system-ui,sans-serif'}">${n}</button>`).join('')}</div></div></div>` + nav('Next', true);
  if (step === 4) h = `<h2>What will you make?</h2><p class="lede">Pick any. New projects start in the right shape and Home suggests the right templates.</p><div class="omake">${MAKES.map(([k, n]) => `<button data-make="${k}" aria-pressed="${st.make.includes(k)}">${n}</button>`).join('')}</div>` + nav('Finish setup', true);
  if (step === 5) h = `<div class="ohero"><svg class="mark big"><use href="#mark"/></svg><h1>Your studio is ready</h1><p class="lede">Take a 30 second tour of where everything is, or jump straight in.</p><p class="k">By using DeTrim you agree to the <a href="#" data-legal="terms">Terms of Service</a> and the <a href="#" data-legal="privacy">Privacy Policy</a>.</p></div><div class="ofoot"><span class="sp"></span><button class="btn" data-ob="done">Start editing</button><button class="btn pri" data-ob="tour">Take the tour</button></div>`;
  $('#onbcard').innerHTML = h;
  if (step === 2) requestAnimationFrame(() => DT.bg.tiles());
  const f = $('#onbcard .btn.pri'); if (f) f.focus({preventScroll:true});
}
function start() { step = 0; box.hidden = false; document.body.classList.add('onbon'); render(); }
function finish() { st.onb = true; DT.saveSettings(); box.hidden = true; document.body.classList.remove('onbon'); DT.renderProjects && DT.renderProjects(); }
box.addEventListener('click', e => {
  const t = e.target; let b;
  if (b = t.closest('[data-ob]')) {
    const a = b.dataset.ob;
    if (a === 'next') step++; else if (a === 'back') step--; else if (a === 'skip') { finish(); toast('Setup skipped. Change the look any time in Appearance.'); return; }
    else if (a === 'done') { finish(); return; } else if (a === 'tour') { finish(); tour(0); return; }
    if (step === 5 && st.make.length) { st.prefs.asp = st.make.includes('youtube') && !st.make.includes('shorts') ? '1920x1080' : st.make.includes('photos') && st.make.length === 1 ? '1080x1080' : '1080x1920'; DT.saveSettings(); const pa = $('#prefAsp'); if (pa) pa.value = st.prefs.asp; }
    render(); return;
  }
  if (b = t.closest('[data-th]')) { const p = DT.PRESETS[+b.dataset.th]; DT.setTheme({p:p[1], s:p[2], bg:p[3], bgs:p[4]}); render(); return; }
  if (b = t.closest('[data-bgs]')) { DT.setTheme({bgs:b.dataset.bgs}); $$('#obgs [data-bgs]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (b = t.closest('[data-dense]')) { DT.setTheme({dense:!!+b.dataset.dense}); render(); return; }
  if (b = t.closest('[data-rad]')) { DT.setTheme({r:+b.dataset.rad}); render(); return; }
  if (b = t.closest('[data-fu]')) { DT.setTheme({fu:b.dataset.fu}); render(); return; }
  if (b = t.closest('[data-fd]')) { DT.setTheme({fd:b.dataset.fd}); render(); return; }
  if (b = t.closest('[data-make]')) { const k = b.dataset.make; st.make = st.make.includes(k) ? st.make.filter(x => x !== k) : [...st.make, k]; DT.saveSettings(); b.setAttribute('aria-pressed', String(st.make.includes(k))); return; }
});
document.addEventListener('keydown', e => { if (box.hidden) return; if (e.key === 'Escape') { finish(); } });

/* tour: coach marks on the launcher */
const STOPS = [
  ['.studios .studio:first-child', 'Video studio', 'Unlimited tracks, 212 GPU effects, Auto edit, a Graph Editor like After Effects, an AI assistant and 4K export.'],
  ['.studios .studio:nth-child(2)', 'Music studio', 'Channel rack, piano roll, playlist and a mixer with effects. Import whole sample folders.'],
  ['#quick', 'Start in one click', 'Pick a format and DeTrim sets up the canvas for it.'],
  ['[data-go=keys]', 'AI editor', 'Tell the AI what you want and it edits for you. Click your buddy any time for help.'],
  ['.nav [data-go=plugins]', 'Plugins', 'Extra tools like AutoCut, Scene Detect and Loudness Match.'],
  ['.nav [data-go=accademia]', 'Accademia', 'Short lessons from your first cut to pro speed ramps.'],
  ['.nav [data-go=look]', 'Appearance', 'Change theme, background, fonts and density whenever you like. Settings can run this setup again.']
];
let ti = 0;
function tour(i) {
  DT.go('home'); ti = i; const s = STOPS[i]; if (!s) { coach.hidden = true; toast('Tour done. Have fun editing.'); return; }
  const el = $(s[0]); if (!el) { tour(i + 1); return; }
  el.scrollIntoView({block:'center', behavior:'instant'});
  requestAnimationFrame(() => {
    const r = el.getBoundingClientRect(), pad = 8;
    coach.hidden = false;
    coach.innerHTML = `<div class="chole" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div><div class="cbub" role="dialog" aria-label="${esc(s[1])}"><p class="k">${i + 1} of ${STOPS.length}</p><b>${esc(s[1])}</b><p>${esc(s[2])}</p><div class="row"><button class="btn sm" data-ct="end">End tour</button><span class="sp"></span>${i ? '<button class="btn sm" data-ct="prev">Back</button>' : ''}<button class="btn sm pri" data-ct="next">${i === STOPS.length - 1 ? 'Done' : 'Next'}</button></div></div>`;
    const bub = coach.querySelector('.cbub'), bw = 300, below = r.bottom + 14 + 170 < innerHeight;
    bub.style.left = Math.max(12, Math.min(innerWidth - bw - 12, r.left)) + 'px';
    bub.style.top = (below ? r.bottom + pad + 10 : Math.max(12, r.top - pad - 10 - bub.offsetHeight)) + 'px';
    const n = coach.querySelector('[data-ct="next"]'); n && n.focus({preventScroll:true});
  });
}
coach.addEventListener('click', e => { const b = e.target.closest('[data-ct]'); if (!b) return; const a = b.dataset.ct; if (a === 'end') { coach.hidden = true; return; } tour(ti + (a === 'next' ? 1 : -1)); });
document.addEventListener('keydown', e => { if (coach.hidden) return; if (e.key === 'Escape') coach.hidden = true; if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); tour(ti + 1); } if (e.key === 'ArrowLeft') tour(Math.max(0, ti - 1)); });
addEventListener('resize', () => { if (!coach.hidden) tour(ti); });
DT.onb = {start, tour};
if (!st.onb) setTimeout(start, 250);
})();
