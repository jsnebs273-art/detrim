/* DeTrim: launcher, storage, theme, plugins, plans, lessons, buddies */
(() => {
const DT = window.DT, D = DT.data;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap = s => s[0].toUpperCase() + s.slice(1);
const fmt = (t, ms = true) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return String(m).padStart(2, '0') + ':' + (ms ? s.toFixed(2).padStart(5, '0') : String(Math.floor(s)).padStart(2, '0')); };
Object.assign(DT, {$, $$, esc, cap, fmt});

/* ---------- settings ---------- */
const KEY = 'detrim.v2';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || JSON.parse(localStorage.getItem('detrim.launcher.v1')) || {}; } catch (e) { saved = {}; }
const DEF = {p:'#ff8fa3', s:'#9ad7ff', bg:'#160d12', fd:'syne', fu:'inter', r:12, blur:18, z:100, glow:true, grain:true, compact:false, bgs:'silk', dense:true};
const PRESETS = [['Studio graphite','#5b8cff','#b18cff','#131418','mesh'],['Velvet','#ff8fa3','#9ad7ff','#160d12','silk'],['Onyx chrome','#e6e8ee','#7c9cff','#0d0e11','carbon'],['Midnight','#4f7dff','#00d4ff','#090e1c','aurora'],['Emerald club','#5fe0b2','#f2d08a','#07130e','topo'],['Sunset tape','#ff7a45','#ffd166','#170c1a','nebula'],['Ultraviolet','#b388ff','#ff4fd8','#0e0a18','aurora'],['Ivory studio','#2b3bd6','#e0566e','#f3f1ec','none']];
DT.PRESETS = PRESETS;
const FD = {bodoni:"'Bodoni Moda',Didot,Georgia,serif", syne:"'Syne',system-ui,sans-serif", unbounded:"'Unbounded',system-ui,sans-serif", outfit:"'Outfit',system-ui,sans-serif", grotesk:"'Space Grotesk',system-ui,sans-serif", inter:"'Inter',system-ui,sans-serif"};
const FU = {inter:"'Inter',system-ui,sans-serif", manrope:"'Manrope',system-ui,sans-serif", onest:"'Onest',system-ui,sans-serif", outfit:"'Outfit',system-ui,sans-serif", grotesk:"'Space Grotesk',system-ui,sans-serif", system:"system-ui,'Segoe UI',sans-serif"};
const freeBuilt = D.PLUGINS.filter(p => p.t === 'free' && p.built).map(p => p.id);
const st = {
  theme: Object.assign({}, DEF, saved.theme || {}),
  plan: ['core','pro','ultra'].includes(saved.plan) ? saved.plan : 'core',
  installed: Array.isArray(saved.installed2) ? saved.installed2 : freeBuilt.concat(['velocity','exportpro']),
  onb: !!saved.onb, make: saved.make || [],
  owned: Array.isArray(saved.owned) ? saved.owned : [],
  buddies: Array.isArray(saved.buddies) ? saved.buddies.filter(b => b && b.kind !== 'snip') : [],
  ver: typeof saved.ver === 'string' ? saved.ver : '', done: saved.done || {}, tut: saved.tut && typeof saved.tut === 'object' ? saved.tut : {},
  prefs: Object.assign({q:0, asp:'1080x1920', snap:true}, saved.prefs || {}, saved.prefs && saved.prefs.q === 960 && !saved.prefs.q2 ? {q:0, q2:1} : {}),
  seen: Array.isArray(saved.seen) ? saved.seen : null,
  favs: Array.isArray(saved.favs) ? saved.favs : [],
  recent: Array.isArray(saved.recent) ? saved.recent : [],
  ai: saved.ai && typeof saved.ai === 'object' ? saved.ai : null
};
if (st.seen) freeBuilt.forEach(id => { if (!st.seen.includes(id) && !st.installed.includes(id)) st.installed.push(id); });
st.seen = D.PLUGINS.map(p => p.id);
DT.st = st;
let warned = false;
function save() {
  const base = {theme:st.theme, plan:st.plan, installed2:st.installed, owned:st.owned, ver:st.ver, done:st.done, tut:st.tut, prefs:st.prefs, seen:st.seen, favs:st.favs, recent:st.recent, onb:st.onb, make:st.make, ai:st.ai};
  try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, base, {buddies: st.buddies.filter(b => !b.temp)}))); }
  catch (e) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, base, {buddies: []}))); if (!warned) { warned = true; toast('Your GIFs are too big to remember after a reload.'); } } catch (e2) {} }
}
DT.saveSettings = save;
let tt;
function toast(m, ms = 3200) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }
DT.toast = toast;

/* ---------- IndexedDB ---------- */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('detrim', 3);
      r.onupgradeneeded = () => { const d = r.result; ['media','projects','samples','songs','kv','fonts'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, {keyPath:'id'}); }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
  return dbp;
}
function tx(store, mode, fn) {
  return db().then(d => new Promise((res, rej) => { const t = d.transaction(store, mode), s = t.objectStore(store); const r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
}
DT.idb = {
  put: (store, v) => tx(store, 'readwrite', s => s.put(v)),
  get: (store, k) => tx(store, 'readonly', s => s.get(k)),
  all: (store) => tx(store, 'readonly', s => s.getAll()),
  del: (store, k) => tx(store, 'readwrite', s => s.delete(k)),
  clear: (store) => tx(store, 'readwrite', s => s.clear())
};

/* ---------- downloads ---------- */
let dlns;
function dl() { if (!dlns) dlns = (window.claude && window.claude.use) ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null); return dlns; }
function anchorSave(filename, data) {
  try { const blob = data instanceof Blob ? data : new Blob([data]); const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Saved ' + filename + '.'); return true; } catch (e) { toast('Saving is not available here.'); return false; }
}
const WEB_OK = /\.(gif|png|jpe?g|webp|mp4|webm|mov|txt|json|md|csv|svg|pdf|zip)$/i;
DT.saveFile = async (filename, data) => {
  if (window.detrimDesktop) return anchorSave(filename, data);
  if (!WEB_OK.test(filename)) {
    if (/\.m4a$/i.test(filename)) filename = filename.replace(/\.m4a$/i, '.mp4');
    else if (DT.exp) { data = await DT.exp.zip([{name:filename, data:data instanceof Blob ? data : new Blob([data])}]); filename = filename.replace(/\.\w+$/, '') + '.zip'; toast('In the browser, ' + filename.replace(/\.zip$/, '') + ' downloads inside a .zip. The desktop app saves it directly.', 5000); }
  }
  const d = await dl();
  if (!d) return anchorSave(filename, data);
  try { await d.save({filename, data}); toast('Saved ' + filename + '.'); return true; }
  catch (e) {
    const c = e && e.code;
    if (c === 'declined') toast('Save cancelled.');
    else if (c === 'rate_limited') toast('Another save is still open. Try again in a moment.');
    else if (c === 'host_unavailable') toast('This app cannot save files. Open DeTrim in a browser on your computer.');
    else if (c === 'rejected_extension') toast('That file type cannot be saved here.');
    else toast('Saving is not available right now.');
    return false;
  }
};

/* ---------- plugins: access ---------- */
DT.plugin = id => D.PLUGINS.find(p => p.id === id);
DT.has = id => {
  const p = DT.plugin(id); if (!p) return true;
  if (p.t === 'soon') return false;
  if (p.t === 'paid' && !st.owned.includes(id)) return false;
  if (p.t === 'pro' && st.plan === 'core') return false;
  return st.installed.includes(id);
};
DT.lockToast = id => { const p = DT.plugin(id); if (p && p.t === 'paid' && !st.owned.includes(id)) DT.openBuy(id); else if (p && p.t === 'pro' && st.plan === 'core') { toast(DT.lockMsg(id)); DT.openPlans(); } else toast(DT.lockMsg(id)); };
DT.lockMsg = id => {
  const p = DT.plugin(id); if (!p) return '';
  if (p.t === 'soon') return p.n + ' is coming soon.';
  if (p.t === 'paid' && !st.owned.includes(id)) return p.n + ' is a ' + p.pr + ' plugin. Buy it once in Plugins.';
  if (p.t === 'pro' && st.plan === 'core') return p.n + ' comes with Pro and Ultra.';
  if (!st.installed.includes(id)) return 'Install ' + p.n + ' in Plugins first.';
  return '';
};

/* ---------- theme ---------- */
function lum(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126,.7152,.0722][i], 0); }
function norm(h) { h = String(h || '').trim(); if (h[0] !== '#') h = '#' + h; if (/^#[0-9a-f]{3}$/i.test(h)) h = '#' + [...h.slice(1)].map(c => c + c).join(''); return /^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : null; }
['p','s','bg'].forEach(k => { if (!norm(st.theme[k])) st.theme[k] = DEF[k]; });
['bgs','dense'].forEach(k => { if (st.theme[k] === undefined) st.theme[k] = DEF[k]; });
if (!FU[st.theme.fu]) st.theme.fu = DEF.fu; if (!FD[st.theme.fd]) st.theme.fd = DEF.fd;
$('#presets').innerHTML = PRESETS.map((p, i) => `<button class="swb" data-i="${i}" aria-pressed="false"><i style="background:linear-gradient(135deg,${p[3]} 0 38%,${p[1]} 38% 69%,${p[2]} 69%)"></i>${p[0]}</button>`).join('');
const BGS = [['silk','Silk'],['aurora','Aurora'],['nebula','Nebula'],['mesh','Mesh'],['topo','Contours'],['carbon','Carbon'],['grid','Grid'],['none','Plain']];
DT.BGS = BGS;
$('#bgStyles').innerHTML = BGS.map(([k, n]) => `<button class="bgt" data-bgs="${k}" aria-pressed="false"><canvas width="96" height="60"></canvas><span>${n}</span></button>`).join('') + `<button class="bgt" data-bgs="custom" aria-pressed="false" title="Use your own picture or GIF as the home background"><span class="bgup" id="bgThumb"><svg class="i"><use href="#upload"/></svg></span><span>Your image</span></button><input type="file" id="bgFile" accept="image/*" hidden>`;
/* custom home background: a picture or GIF of your own, kept in this browser */
let customBgUrl = '';
async function loadCustomBg() {
  let rec = null; try { rec = await DT.idb.get('kv', 'homebg'); } catch (e) {}
  if (customBgUrl) URL.revokeObjectURL(customBgUrl); customBgUrl = rec && rec.blob ? URL.createObjectURL(rec.blob) : '';
  let el = document.getElementById('bgimg'); if (!el) { el = document.createElement('div'); el.id = 'bgimg'; el.setAttribute('aria-hidden', 'true'); document.body.prepend(el); }
  el.style.backgroundImage = customBgUrl ? `url("${customBgUrl}")` : 'none';
  const th = document.getElementById('bgThumb'); if (th) th.style.backgroundImage = customBgUrl ? `url("${customBgUrl}")` : '';
  showCustomBg();
}
function showCustomBg() { const el = document.getElementById('bgimg'); if (el) el.classList.toggle('on', st.theme.bgs === 'custom' && !!customBgUrl); document.getElementById('bgcv').style.visibility = st.theme.bgs === 'custom' && customBgUrl ? 'hidden' : ''; }
$('#bgFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (!/^image\//.test(f.type)) { toast('Choose a picture or GIF.'); return; } if (f.size > 40e6) { toast('That picture is over 40 MB. Pick a smaller one.'); return; } try { await DT.idb.put('kv', {id:'homebg', blob:f, name:f.name}); } catch (er) { toast('This picture could not be stored.'); return; } st.theme.bgs = 'custom'; applyTheme(); save(); await loadCustomBg(); toast('Background set.'); };
loadCustomBg();
$('#bgStyles').addEventListener('click', e => { const b = e.target.closest('[data-bgs]'); if (!b) return; if (b.dataset.bgs === 'custom' && (!customBgUrl || st.theme.bgs === 'custom')) { $('#bgFile').click(); return; } setT('bgs', b.dataset.bgs); showCustomBg(); });
function sync() {
  const t = st.theme;
  [['cP','p'],['cS','s'],['cB','bg']].forEach(([id, k]) => { $('#' + id).value = t[k]; $('#' + id + 't').value = t[k]; });
  $('#fd').value = t.fd; $('#fu').value = t.fu;
  $('#rr').value = t.r; $('#rrv').textContent = t.r + ' px';
  $('#bl').value = t.blur; $('#blv').textContent = t.blur + ' px';
  $('#zz').value = t.z; $('#zzv').textContent = t.z + '%';
  $('#tGlow').checked = !!t.glow; $('#tGrain').checked = !!t.grain; $('#tCompact').checked = !!t.compact; $('#tDense').checked = !!t.dense;
  $$('#bgStyles [data-bgs]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bgs === t.bgs)));
  $$('#presets .swb').forEach(b => { const p = PRESETS[+b.dataset.i]; b.setAttribute('aria-pressed', String(p[1] === t.p && p[2] === t.s && p[3] === t.bg)); });
}
function applyTheme() {
  const t = st.theme, R = document.documentElement, set = (k, v) => R.style.setProperty(k, v);
  set('--p', t.p); set('--s', t.s); set('--bg', t.bg);
  const light = lum(t.bg) > .4;
  set('--ink', light ? '#17131a' : '#f7ede9'); R.style.colorScheme = light ? 'light' : 'dark';
  set('--on-p', lum(t.p) > .36 ? '#140d10' : '#ffffff');
  set('--fd', FD[t.fd] || FD.bodoni); set('--fu', FU[t.fu] || FU.manrope);
  set('--r', t.r + 'px'); set('--blur', t.blur + 'px'); set('--zf', String(t.z / 100));
  const B = document.body.classList; B.toggle('noglow', !t.glow); B.toggle('nograin', !t.grain); B.toggle('compact', !!t.compact); B.toggle('dense', !!t.dense); B.toggle('light', light);
  set('--sh', light ? '0 1px 2px rgba(20,16,30,.08),0 8px 24px rgba(20,16,30,.08)' : '0 1px 0 rgba(255,255,255,.04) inset,0 12px 32px rgba(0,0,0,.35)');
  sync(); if (DT.bg) DT.bg.update();
}
function setT(k, v) { st.theme[k] = v; applyTheme(); save(); }
$('#presets').addEventListener('click', e => { const b = e.target.closest('.swb'); if (!b) return; const p = PRESETS[+b.dataset.i]; Object.assign(st.theme, {p:p[1], s:p[2], bg:p[3], bgs:p[4]}); applyTheme(); save(); toast(p[0] + ' theme on.'); });
DT.applyTheme = applyTheme; DT.setTheme = (o) => { Object.assign(st.theme, o); applyTheme(); save(); };
[['cP','p'],['cS','s'],['cB','bg']].forEach(([id, k]) => {
  $('#' + id).addEventListener('input', e => setT(k, e.target.value));
  $('#' + id + 't').addEventListener('change', e => { const v = norm(e.target.value); if (v) setT(k, v); else { e.target.value = st.theme[k]; toast('Use a hex color like #ff8fa3.'); } });
});
$('#fd').onchange = e => setT('fd', e.target.value);
$('#fu').onchange = e => setT('fu', e.target.value);
$('#rr').oninput = e => setT('r', +e.target.value);
$('#bl').oninput = e => setT('blur', +e.target.value);
$('#zz').onchange = e => setT('z', +e.target.value);
$('#zz').oninput = e => { $('#zzv').textContent = e.target.value + '%'; };
$('#tGlow').onchange = e => setT('glow', e.target.checked);
$('#tGrain').onchange = e => setT('grain', e.target.checked);
$('#tCompact').onchange = e => setT('compact', e.target.checked);
$('#tDense').onchange = e => setT('dense', e.target.checked);
$('#reset').onclick = () => { st.theme = Object.assign({}, DEF); applyTheme(); save(); toast('Appearance reset.'); };

/* ---------- navigation ---------- */
let view = 'home';
function go(v) {
  if (!$('#v-' + v)) return; view = v;
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  $$('.nav button').forEach(b => { if (b.dataset.go === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('.main').scrollTop = 0;
  if (v === 'plugins') renderPlugins();
  if (v === 'bottega') renderShop();
  if (v === 'projects' || v === 'home') renderProjects();
  if (v === 'prefs') storeInfo();
  clock();
}
DT.go = go;
const hr = new Date().getHours();
$('#hello').textContent = (hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + '. Pick a studio.';

/* home illustration: one shared clock */
const PAT = [['Kick',[1,0,0,0,0,0,1,0,1,0,0,0,0,0,0,0]],['Snare',[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1]],['Hat',[1,0,1,0,1,0,1,1,1,0,1,0,1,1,1,0]],['808',[1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0]]];
$('#seq').innerHTML = PAT.map(([n, a]) => `<span class="lab">${n}</span>` + a.map((v, i) => `<button class="st${v ? ' on' : ''}${i % 4 === 0 ? ' q' : ''}" data-i="${i}" aria-pressed="${!!v}" aria-label="${n}, step ${i + 1}"></button>`).join('')).join('');
$('#seq').addEventListener('click', e => { const b = e.target.closest('.st'); if (!b) return; b.setAttribute('aria-pressed', String(b.classList.toggle('on'))); });
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
$('#homeWave').innerHTML = Array.from({length:64}, (_, i) => `<i style="height:${Math.round(18 + 72 * Math.abs(Math.sin(i * .45)) * (.5 + rnd() * .5))}%"></i>`).join('');
let step = 0, timer = null;
const rm = matchMedia('(prefers-reduced-motion: reduce)');
const steps = $$('#seq .st');
function draw() { steps.forEach(b => b.classList.toggle('now', +b.dataset.i === step)); $('#ph').style.left = (4 + step * 92 / 15) + '%'; }
function clock() {
  const run = view === 'home' && !document.hidden && !rm.matches && !document.body.classList.contains('instudio');
  if (run && !timer) timer = setInterval(() => { step = (step + 1) % 16; draw(); }, 150);
  if (!run && timer) { clearInterval(timer); timer = null; }
}
DT.clock = clock;
document.addEventListener('visibilitychange', clock);
draw();

/* ---------- projects ---------- */
function ago(t) { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' days ago'; }
function ptile(p) {
  return `<div class="proj"><button class="proj" data-open-video="${esc(p.id)}" style="width:100%"><span class="thumb">${p.thumb ? `<img src="${esc(p.thumb)}" alt="">` : ''}<span class="ty"><svg class="i"><use href="#film"/></svg></span></span><b>${esc(p.name)}</b><span class="k">${esc(p.w + '×' + p.h)}, ${esc(fmt(p.dur || 0, false))}, ${esc(ago(p.updated || Date.now()))}</span></button><button class="pdel" data-pdel="${esc(p.id)}" title="Delete project" aria-label="Delete ${esc(p.name)}"><svg class="i"><use href="#trash"/></svg></button></div>`;
}
async function renderProjects() {
  let list = [];
  try { list = await DT.idb.all('projects'); } catch (e) { list = []; }
  list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const empty = '<p class="empty">No projects yet. Open the Video studio to start your first edit.</p>';
  $('#recent').innerHTML = list.slice(0, 4).map(ptile).join('') || empty;
  $('#pgrid').innerHTML = list.map(ptile).join('') || empty;
  const week = list.filter(p => Date.now() - (p.updated || 0) < 7 * 864e5), secs = list.reduce((a, p) => a + (p.dur || 0), 0);
  const tc = DT.tutor ? DT.tutor.courses.flatMap(c => c.lessons) : [], lessons = tc.filter(id => st.tut[id]).length, total = tc.length, active = D.PLUGINS.filter(p => p.built && DT.has(p.id)).length;
  $('#stats').innerHTML = [['Projects', list.length], ['Edited this week', week.length], ['Minutes of video', (secs / 60).toFixed(1)], ['Lessons done', lessons + ' of ' + total], ['Plugins active', active], ['Plan', cap(st.plan)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
DT.renderStats = renderProjects;
/* templates removed in 0.6 */
$('#whatsnew').innerHTML = D.NEWS.slice(0, 5).map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('');
$('#tip').innerHTML = `<svg class="i"><use href="#bulb"/></svg><span><b>Tip of the day.</b> ${esc(D.TIPS[Math.floor(Date.now() / 864e5) % D.TIPS.length])}</span>`;
DT.renderProjects = renderProjects;
$('#openJson').onclick = () => $('#jsonIn').click();
$('#jsonIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (!p || !Array.isArray(p.tracks)) throw new Error('bad');
    p.id = 'p' + Date.now(); p.updated = Date.now();
    await DT.idb.put('projects', p);
    toast('Project opened. Re-import any media that is not on this computer.');
    DT.ed.open(p.id);
  } catch (err) { toast('That file is not a DeTrim project.'); }
};

/* ---------- plugins page ---------- */
const PTABS = [['all','All'],['installed','Installed'],['free','Free'],['paid','Paid'],['pro','Pro'],['soon','Coming']];
let pf = 'all';
$('#ptabs').innerHTML = PTABS.map(([k, n]) => `<button data-f="${k}" aria-pressed="${k === 'all'}">${n}</button>`).join('');
$('#ptabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pf = b.dataset.f; $$('#ptabs button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderPlugins(); });
function ptag(p) {
  if (p.t === 'soon') return '<span class="tag">Coming soon</span>';
  if (st.installed.includes(p.id) && DT.has(p.id)) return '<span class="tag p">Installed</span>';
  if (p.t === 'paid') return st.owned.includes(p.id) ? '<span class="tag">Owned</span>' : `<span class="tag">${p.pr}, yours forever</span>`;
  if (p.t === 'pro') return '<span class="tag">Included in Pro</span>';
  return '<span class="tag">Free</span>';
}
function pbtn(p) {
  if (p.t === 'soon') return '<button class="btn sm" disabled>Coming later</button>';
  if (p.t === 'paid' && !st.owned.includes(p.id)) return `<button class="btn sm pri" data-buy="${p.id}">Buy for ${p.pr}</button>`;
  if (p.t === 'pro' && st.plan === 'core') return '<button class="btn sm" data-plans><svg class="i"><use href="#lock"/></svg>Pro plan</button>';
  if (st.installed.includes(p.id)) return `<button class="btn sm" data-rm="${p.id}">Remove</button>`;
  return `<button class="btn sm pri" data-ins="${p.id}">Install</button>`;
}
function renderPlugins() {
  const q = $('#q').value.trim().toLowerCase();
  const list = D.PLUGINS.filter(p => (pf === 'all' || (pf === 'installed' && st.installed.includes(p.id) && DT.has(p.id)) || pf === p.t) && (!q || (p.n + ' ' + p.d + ' ' + p.cat).toLowerCase().includes(q)));
  const cats = [...new Set(list.map(p => p.cat))];
  $('#plist').innerHTML = cats.map(c => `<h3 class="pcat">${c}</h3><div class="plist">` + list.filter(p => p.cat === c).map(p => `<div class="panel pl"><div class="hd"><span class="ic"><svg class="i"><use href="#${p.ic}"/></svg></span><div><b>${p.n}</b><small>Version ${p.v}${p.built ? '' : ''}</small></div></div><p>${p.d}</p><div class="ft">${ptag(p)}${pbtn(p)}</div></div>`).join('') + '</div>').join('') || '<p class="empty">No plugins match. Try another word or tab.</p>';
}
DT.renderPlugins = renderPlugins;
function pname(id) { return DT.plugin(id).n; }
function openBuy(id) {
  if (DT.store) { DT.store.buyPlugin(id); return; }
  const p = DT.plugin(id);
  openDlg(`<h2>Buy ${p.n}</h2><p class="lede">One payment of ${p.pr}. It's yours forever, on every plan.</p><div class="row"><button class="btn" data-close>Cancel</button><button class="btn pri" id="buyok">Buy for ${p.pr}</button></div><p class="note">Beta: no payment is taken.</p>`, true);
  $('#buyok').onclick = () => { if (!st.owned.includes(id)) st.owned.push(id); if (!st.installed.includes(id)) st.installed.push(id); save(); closeDlg(); renderPlugins(); DT.ed && DT.ed.refreshLib && DT.ed.refreshLib(); toast(p.n + ' is yours and installed.'); };
}
DT.openBuy = openBuy;

/* ---------- bottega (sample) ---------- */
const SHOP = [
  {t:'Neon shake pack', by:'@kairo.fx', c:'Shakes', p:'$4', b:1}, {t:'Silk transitions', by:'@velvetcuts', c:'Transitions', p:'$6'},
  {t:'Night city color looks', by:'@lumen.grade', c:'Presets', p:'$5'}, {t:'Phonk drum kit', by:'@808mira', c:'Sound packs', p:'$8', b:1},
  {t:'Velocity graph pack', by:'@trimhouse', c:'Presets', p:'Free'}, {t:'Glitch hits, 60 sounds', by:'@static.lab', c:'Sound packs', p:'$3'},
  {t:'Smooth zoom shakes', by:'@kairo.fx', c:'Shakes', p:'$2'}, {t:'Lyric title styles', by:'@typeface.tv', c:'Presets', p:'$4'}
];
const CATS = ['All','Presets','Transitions','Sound packs','Shakes'];
let bc = 'All';
$('#btabs').innerHTML = CATS.map(c => `<button data-c="${c}" aria-pressed="${c === 'All'}">${c}</button>`).join('');
$('#btabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; bc = b.dataset.c; $$('#btabs button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderShop(); });
function grad(i) { const a = [22,34,18,40,28,36,24,30][i % 8], b = [36,20,32,22,40,18,30,26][i % 8]; return `background:linear-gradient(${110 + i * 31}deg,color-mix(in oklab,var(--p) ${a}%,var(--bg)),color-mix(in oklab,var(--s) ${b}%,var(--bg)))`; }
function renderShop() {
  if (DT.store && DT.store.live) { DT.store.shop(); return; }
  const q = $('#q').value.trim().toLowerCase();
  const list = SHOP.map((s, i) => [s, i]).filter(([s]) => (bc === 'All' || s.c === bc) && (!q || (s.t + ' ' + s.by + ' ' + s.c).toLowerCase().includes(q))).sort((a, b) => (b[0].b || 0) - (a[0].b || 0));
  $('#shop').innerHTML = list.map(([s, i]) => `<button class="item" data-item="${i}"><span class="thumb" style="${grad(i + 3)}">${s.b ? '<span class="tag spon">Sponsored</span>' : ''}</span><b>${esc(s.t)}</b><span class="meta"><span class="k">${esc(s.by)}</span><span class="price">${esc(s.p)}</span></span></button>`).join('') || '<p class="empty">Nothing here yet. Try another category.</p>';
}
function renderTrend() { $('#trend').innerHTML = SHOP.map((s, i) => [s, i]).filter(([s]) => s.b || s.p === 'Free').concat(SHOP.map((s, i) => [s, i])).filter((x, i, a) => a.findIndex(y => y[1] === x[1]) === i).slice(0, 4).map(([s, i]) => `<button class="tr1" data-item="${i}"><i style="${grad(i + 3)}"></i><span><b>${esc(s.t)}</b><small>${esc(s.by)}, ${esc(s.c)}</small></span><span class="price">${esc(s.p)}</span></button>`).join(''); }
renderTrend();
$('#sell').onclick = () => {
  if (DT.store) { DT.store.sell(); return; }
  if (st.plan !== 'ultra') { toast('Selling in the Shop comes with Ultra.'); openPlans(); return; }
  openDlg(`<div class="head"><div><h2>New listing</h2><p class="lede">Sell presets, shakes and sounds you made yourself. Clips from films, anime or songs you don't own can't be sold.</p></div></div><div class="field"><label for="lt">Title</label><input class="inp" id="lt" placeholder="Neon shake pack"></div><div class="field"><label for="lp">Price</label><input class="inp" id="lp" placeholder="€4"></div><p class="k">Each sale has a platform fee, which includes payment processing.</p><div class="row"><button class="btn" data-close>Cancel</button><button class="btn pri" id="pub">Publish listing</button></div>`, true);
  $('#pub').onclick = () => { if (!$('#lt').value.trim()) { toast('Add a title first.'); $('#lt').focus(); return; } closeDlg(); toast('Published. In the beta nothing goes live yet.'); };
};

/* ---------- accademia ---------- */
function renderLevels() { if (DT.tutor) { DT.tutor.renderAcademy(); return; }
  const all = st.plan !== 'core';
  $('#levels').innerHTML = D.LEVELS.map(l => {
    const n = l.lessons.length, done = l.lessons.filter((x, i) => st.done[l.id + i]).length;
    return `<div class="panel lv"><h3>${l.n}</h3><p class="k">${all ? `All ${n} lessons included` : `${Math.min(l.free, n)} of ${n} lessons free`}, ${done} done</p><div class="bar"><i style="width:${Math.round(done / n * 100)}%"></i></div><ol>${l.lessons.map((x, i) => { const lock = !all && i >= l.free; return `<li class="${lock ? 'lock' : ''}"><button data-lesson="${l.id}:${i}"><span class="n">${i + 1}</span><span class="lt">${x.n}</span><span class="mn">${x.min} min</span>${lock ? '<svg class="i"><use href="#lock"/></svg>' : st.done[l.id + i] ? '<svg class="i ok"><use href="#check"/></svg>' : ''}</button></li>`; }).join('')}</ol></div>`;
  }).join('');
  // home card: next undone free lesson
  let next = null;
  for (const l of D.LEVELS) { l.lessons.forEach((x, i) => { if (!next && !st.done[l.id + i] && (all || i < l.free)) next = [l, i]; }); }
  const c = $('#learnCard');
  if (next) {
    const [l, i] = next, tot = l.lessons.length, done = l.lessons.filter((x, j) => st.done[l.id + j]).length;
    c.innerHTML = `<h3>Keep learning</h3><p class="k">${l.n}, lesson ${i + 1} of ${tot}</p><b class="big">${l.lessons[i].n}</b><div class="bar"><i style="width:${Math.round(done / tot * 100)}%"></i></div><div class="row"><button class="btn" data-lesson="${l.id}:${i}">Open lesson</button></div>`;
  } else c.innerHTML = '<h3>Keep learning</h3><p class="k">You finished every lesson open to you.</p>';
}
function openLesson(key) {
  const [lid, idx] = key.split(':'), l = D.LEVELS.find(x => x.id === lid), i = +idx, x = l.lessons[i];
  if (st.plan === 'core' && i >= l.free) { toast('This lesson comes with Pro and Ultra.'); openPlans(); return; }
  openDlg(`<div class="lesson"><div class="head"><div><p class="k">${l.n}, lesson ${i + 1}, about ${x.min} minutes</p><h2>${x.n}</h2></div><button class="btn sm" data-close>Close</button></div><div class="vid"><div><svg class="i" style="width:34px;height:34px"><use href="#play"/></svg><p class="k">Video lesson coming soon. Follow the written steps for now.</p></div></div><ol>${x.s.map(s => `<li>${esc(s)}</li>`).join('')}</ol><div class="row"><button class="btn pri" id="ldone">${st.done[lid + i] ? 'Marked as done' : 'Mark as done'}</button>${l.lessons[i + 1] ? `<button class="btn" data-lesson="${lid}:${i + 1}">Next lesson</button>` : ''}<button class="btn" data-open-video>Practice in Video studio</button></div></div>`, true);
  $('#ldone').onclick = () => { st.done[lid + i] = 1; save(); renderLevels(); $('#ldone').textContent = 'Marked as done'; toast('Nice. Lesson done.'); renderProjects(); };
}

/* ---------- keys (beta) ---------- */
$$('[data-key]').forEach(b => b.onclick = () => { const i = $('#' + b.dataset.key); if (!i.value.trim()) { toast('Paste a key first.'); i.focus(); return; } b.innerHTML = '<svg class="i"><use href="#check"/></svg>Saved for desktop'; b.classList.add('pri'); i.value = ''; i.placeholder = 'Key noted for the desktop app'; toast('In this web beta the key is not stored or used.'); });


/* ---------- prices in the buyer's own currency ----------
   Stripe charges euros in Europe, dollars in the US, and converts to the local currency everywhere else.
   Here the app shows the same: exact prices in EUR and USD, an "about" price in other currencies. */
const PRICES = {pro:{eur:8.99, usd:9.99}, ultra:{eur:18.99, usd:21.99}, ultraLaunch:{eur:11.39, usd:13.19}, autocut2:{eur:2.99, usd:3.29}};
// units of each currency per US dollar, November 2026 reference rates (used only for "about" prices)
const PER_USD = {EUR:.905, GBP:.756, CHF:.838, SEK:10.3, NOK:10.8, DKK:6.77, PLN:3.85, CZK:22.1, HUF:331, RON:4.6, BGN:1.77, ISK:122, TRY:50.4, UAH:41.5,
  CAD:1.43, MXN:18.6, BRL:5.65, ARS:1430, CLP:950, COP:3950, PEN:3.55, AUD:1.47, NZD:1.75, JPY:160, KRW:1450, CNY:6.67, HKD:7.85, TWD:31.5, SGD:1.3,
  MYR:4.09, THB:33.9, IDR:18190, PHP:58, VND:26200, INR:94.2, PKR:281, BDT:122, AED:3.67, SAR:3.75, QAR:3.64, ILS:3.21, EGP:49.5, ZAR:17.3, NGN:1520, KES:129, MAD:9.3};
const REGION_CUR = {US:'USD', GB:'GBP', CH:'CHF', SE:'SEK', NO:'NOK', DK:'DKK', PL:'PLN', CZ:'CZK', HU:'HUF', RO:'RON', BG:'BGN', IS:'ISK', TR:'TRY', UA:'UAH',
  CA:'CAD', MX:'MXN', BR:'BRL', AR:'ARS', CL:'CLP', CO:'COP', PE:'PEN', AU:'AUD', NZ:'NZD', JP:'JPY', KR:'KRW', CN:'CNY', HK:'HKD', TW:'TWD', SG:'SGD',
  MY:'MYR', TH:'THB', ID:'IDR', PH:'PHP', VN:'VND', IN:'INR', PK:'PKR', BD:'BDT', AE:'AED', SA:'SAR', QA:'QAR', IL:'ILS', EG:'EGP', ZA:'ZAR', NG:'NGN', KE:'KES', MA:'MAD'};
const EURO = 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK'.split(' ');
const TZ_REGION = {'Asia/Jakarta':'ID','Asia/Makassar':'ID','Asia/Jayapura':'ID','Asia/Kolkata':'IN','Asia/Calcutta':'IN','Asia/Tokyo':'JP','Asia/Seoul':'KR','Asia/Manila':'PH','Asia/Bangkok':'TH','Asia/Ho_Chi_Minh':'VN','Asia/Kuala_Lumpur':'MY','Asia/Singapore':'SG','Asia/Karachi':'PK','Asia/Dhaka':'BD','Asia/Dubai':'AE','Asia/Riyadh':'SA','Europe/London':'GB','Europe/Istanbul':'TR','America/Sao_Paulo':'BR','America/Mexico_City':'MX','America/Argentina/Buenos_Aires':'AR','America/Bogota':'CO','America/Lima':'PE','America/Santiago':'CL','America/Toronto':'CA','America/Vancouver':'CA','Australia/Sydney':'AU','Australia/Melbourne':'AU','Africa/Lagos':'NG','Africa/Johannesburg':'ZA','Africa/Cairo':'EG','Africa/Nairobi':'KE'};
function myRegion() {
  for (const l of (navigator.languages || [navigator.language || ''])) { const m = /-([A-Za-z]{2})\b/.exec(l); if (m) return m[1].toUpperCase(); }
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  if (TZ_REGION[tz]) return TZ_REGION[tz]; if (tz.startsWith('Europe/')) return 'IT'; if (tz.startsWith('America/')) return 'US'; return 'US';
}
const REGION = myRegion(), CUR = EURO.includes(REGION) ? 'EUR' : (REGION_CUR[REGION] || 'USD');
const locale = () => (navigator.languages && navigator.languages[0]) || navigator.language || 'en-US';
function nice(v, cur) { // a believable local price: 2 decimals for small amounts, whole numbers for big ones
  const dec = new Intl.NumberFormat('en', {style:'currency', currency:cur}).resolvedOptions().maximumFractionDigits;
  if (v >= 10000) return Math.round(v / 1000) * 1000; if (v >= 1000) return Math.round(v / 10) * 10; if (v >= 100 || !dec) return Math.round(v); return Math.ceil(v) - .01;
}
DT.money = {
  cur:CUR, region:REGION,
  exact:() => CUR === 'EUR' || CUR === 'USD',
  // "€18.99", "$21.99" or "about Rp 400,000"
  fmt(key, opts = {}) {
    const p = PRICES[key]; if (!p) return '';
    const cur = CUR === 'EUR' || CUR === 'USD' || PER_USD[CUR] ? CUR : 'USD', v = cur === 'EUR' ? p.eur : cur === 'USD' ? p.usd : nice(p.usd * PER_USD[cur], cur);
    let t; try { t = new Intl.NumberFormat(locale(), {style:'currency', currency:cur, minimumFractionDigits:v >= 100 ? 0 : 2, maximumFractionDigits:v >= 100 ? 0 : 2}).format(v); } catch (e) { t = '$' + p.usd; }
    if (opts.html) return (DT.money.exact() ? '' : '<small class="ab">about</small>') + `<span class="${t.length > 8 ? 'lng' : ''}">${t}</span>`;
    return (DT.money.exact() || opts.bare ? '' : (opts.lower ? 'about ' : 'About ')) + t;
  },
  note:() => DT.money.exact() ? '' : 'Shown in your currency at today\'s rate. Checkout charges the exact local price.'
};
/* ---------- dialogs, plans ---------- */
function openDlg(h, narrow) { $('#dlg').innerHTML = h; $('#dlg').classList.toggle('narrow', !!narrow); $('#modal').classList.add('on'); const f = $('#dlg input,#dlg select,#dlg button:not([disabled])'); if (f) f.focus(); }
function closeDlg() { $('#modal').classList.remove('on'); if (DT.onDlgClose) { const f = DT.onDlgClose; DT.onDlgClose = null; f(); } }
DT.openDlg = openDlg; DT.closeDlg = closeDlg;
(DT.data.PLUGINS || []).forEach(p => { if (PRICES[p.id]) p.pr = DT.money.fmt(p.id, {bare:true}); });
const PLANS = [
  {id:'core', n:'Core', a:'0', per:'free', f:['Full editor, Graph Editor, Auto edit','4K, 60 fps, Max quality export','No watermark','Free plugins and lessons','Buy in the Shop']},
  {id:'pro', n:'Pro', a:DT.money.fmt('pro'), per:'a month', f:['Every Pro effect and transition','Auto edit at full intensity, every style','Velocity graph and beat ramps','Every Accademia lesson']},
  {id:'ultra', n:'Ultra', a:DT.money.fmt('ultra'), per:'a month', f:['Everything in Pro','8K and 120 fps export','HEVC, AV1 and Master quality','Sell in the Shop, monthly Boosts','Early access, HDR when it lands']}
];
DT.renderPlan = () => renderPlan();
function renderPlan() {
  const n = cap(st.plan); $('#planpill').textContent = n; $('#planpill2').textContent = n + ' plan';
  DT.ai && DT.ai.render && DT.ai.render(); DT.ed && DT.ed.refreshLib && DT.ed.refreshLib();
  $('#sell').innerHTML = st.plan === 'ultra' ? '<svg class="i"><use href="#plus"/></svg>Sell in the Shop' : '<svg class="i"><use href="#lock"/></svg>Sell with Ultra';
  renderPlugins(); renderLevels(); DT.ed && DT.ed.refreshLib && DT.ed.refreshLib();
}
function openPlans() {
  if (DT.store) { DT.store.plans(); return; }
  openDlg(`<div class="head"><div><h2>Plans</h2><p class="lede">In the beta you can switch freely to try what each plan unlocks.</p></div><button class="btn sm" data-close>Close</button></div><div class="plans">${PLANS.map(p => { const cur = p.id === st.plan; return `<div class="plan${cur ? ' cur' : ''}"><b>${p.n}</b><div class="amt">${p.a}<small>${p.per}</small></div><ul>${p.f.map(x => `<li>${x}</li>`).join('')}</ul><button class="btn sm${cur ? '' : ' pri'}" data-plan="${p.id}"${cur ? ' disabled' : ''}>${cur ? 'Current plan' : 'Switch to ' + p.n}</button></div>`; }).join('')}</div><div class="extra"><div><b>Redeem a gift card</b><p class="k">Gift cards add Pro or Ultra time to your account.</p><div class="row"><input class="inp" id="code" placeholder="XXXX-XXXX-XXXX" aria-label="Gift card code"><button class="btn" id="redeem">Redeem</button></div></div><div><b>Invite friends</b><p class="k">Each friend who joins gives you 3 days of Pro, up to 5 friends.</p><div class="row"><input class="inp" id="inv" readonly value="detrim.app/i/creator-7q2" aria-label="Invite link"><button class="btn" id="copy">Copy link</button></div></div></div>`);
  $$('#dlg [data-plan]').forEach(b => b.onclick = () => { st.plan = b.dataset.plan; save(); renderPlan(); openPlans(); toast('Switched to ' + cap(st.plan) + '.'); });
  $('#redeem').onclick = () => { if (!$('#code').value.trim()) { toast('Enter a code first.'); $('#code').focus(); return; } toast('Gift codes are checked once accounts launch.'); };
  $('#copy').onclick = () => { const v = $('#inv').value; try { navigator.clipboard.writeText(v).then(() => toast('Invite link copied.'), () => toast('Copy failed. Select the link and copy it.')); } catch (e) { toast('Copy failed. Select the link and copy it.'); } };
}
DT.openPlans = openPlans;

/* ---------- global clicks ---------- */
document.addEventListener('click', e => {
  const t = e.target; let b;
  if (b = t.closest('[data-go]')) { go(b.dataset.go); return; }
  if (b = t.closest('[data-pdel]')) {
    const id = b.dataset.pdel;
    openDlg(`<h2>Delete this project?</h2><p class="lede">The edit is removed from this browser. Your original files on the computer stay.</p><div class="row"><button class="btn" data-close>Keep it</button><button class="btn pri" id="pdelok">Delete project</button></div>`, true);
    $('#pdelok').onclick = async () => { try { await DT.idb.del('projects', id); } catch (err) {} closeDlg(); renderProjects(); toast('Project deleted.'); };
    return;
  }
  if (b = t.closest('[data-open-video]')) { closeDlg(); const v = b.dataset.openVideo; DT.ed.open(v && v !== 'new' ? v : null, !v || v === 'new'); return; }
  if (t.closest('[data-open-music]')) { DT.mu.open(); return; }
  if (b = t.closest('[data-new]')) { const v = b.dataset.new; if (v === 'import') { DT.ed.newProject(st.prefs.asp); DT.ed.importNow(); } else DT.ed.newProject(v); return; }
  if (t.closest('[data-plans]')) { openPlans(); return; }
  if (b = t.closest('[data-ins]')) { st.installed.push(b.dataset.ins); save(); renderPlugins(); DT.ed.refreshLib && DT.ed.refreshLib(); toast(pname(b.dataset.ins) + ' installed.'); return; }
  if (b = t.closest('[data-rm]')) { st.installed = st.installed.filter(x => x !== b.dataset.rm); save(); renderPlugins(); DT.ed.refreshLib && DT.ed.refreshLib(); toast(pname(b.dataset.rm) + ' removed.'); return; }
  if (b = t.closest('[data-buy]')) { openBuy(b.dataset.buy); return; }
  if (b = t.closest('[data-item]')) { toast('These are sample listings. Buying and selling in the Shop happen in the DeTrim desktop app.', 4500); return; }
  if (b = t.closest('[data-lesson]')) { openLesson(b.dataset.lesson); return; }
  if (t.closest('[data-close]') || t === $('#modal')) closeDlg();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) closeDlg(); });
$('#q').addEventListener('input', () => { if (view === 'plugins') renderPlugins(); else if (view === 'bottega') renderShop(); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter' && view !== 'plugins' && view !== 'bottega') go('plugins'); });

/* ---------- settings page ---------- */
$('#prefMotion').checked = st.prefs.motion !== false; $('#prefMotion').onchange = e => { st.prefs.motion = e.target.checked; document.documentElement.classList.toggle('nomotion', !e.target.checked); save(); };
$('#prefLang').value = st.prefs.lang || 'auto'; $('#prefLang').onchange = e => { st.prefs.lang = e.target.value; save(); location.reload(); };
$('#prefQ').value = String(st.prefs.q); $('#prefAsp').value = st.prefs.asp; $('#prefSnap').checked = !!st.prefs.snap;
$('#prefQ').onchange = e => { st.prefs.q = +e.target.value; save(); };
$('#prefAsp').onchange = e => { st.prefs.asp = e.target.value; save(); };
$('#prefSnap').onchange = e => { st.prefs.snap = e.target.checked; save(); };
async function storeInfo() {
  try {
    const m = await DT.idb.all('media'), p = await DT.idb.all('projects'); let sg = [], sm = []; try { sg = await DT.idb.all('songs'); sm = await DT.idb.all('samples'); } catch (e) {}
    let used = '';
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); used = ` About ${(e.usage / 1e6).toFixed(0)} MB used of ${(e.quota / 1e9).toFixed(1)} GB available.`; }
    $('#storeInfo').textContent = `${p.length} video projects, ${sg.length} songs, ${m.length} media files and ${sm.length} samples saved in this browser.` + used;
  } catch (e) { $('#storeInfo').textContent = 'Storage is not available in this view, so projects will not be kept after you close it.'; }
}
$('#rerunSetup').onclick = () => DT.onb && DT.onb.start();
$('#clearAll').onclick = () => {
  openDlg(`<h2>Delete everything?</h2><p class="lede">All projects and imported media are removed from this browser. Files on your computer stay.</p><div class="row"><button class="btn" data-close>Cancel</button><button class="btn pri" id="clrok">Delete all</button></div>`, true);
  $('#clrok').onclick = async () => { try { await DT.idb.clear('projects'); await DT.idb.clear('media'); await DT.idb.clear('songs'); await DT.idb.clear('samples'); } catch (e) {} closeDlg(); storeInfo(); renderProjects(); toast('Everything deleted.'); };
};

/* ---------- desktop buddies ---------- */
const layer = $('#buddies');
function place(el, b) { el.style.left = b.x * innerWidth + 'px'; el.style.top = b.y * innerHeight + 'px'; el.style.width = b.w + 'px'; }
function mk(b) {
  const el = document.createElement('div');
  el.className = 'buddy' + (b.flip ? ' flip' : '') + (b.locked ? ' locked' : '');
  el.tabIndex = 0; el.setAttribute('aria-label', 'Desktop buddy. Arrow keys move it, Delete removes it.');
  place(el, b);
  { const im = new Image(); im.src = b.src; im.alt = ''; im.draggable = false; el.appendChild(im); }
  el.insertAdjacentHTML('beforeend', `<div class="bt"><button title="Flip" data-a="flip"><svg class="i"><use href="#flip"/></svg></button><button title="${b.locked ? 'Unlock' : 'Lock in place'}" data-a="lock"><svg class="i"><use href="#lock"/></svg></button><button title="Remove" data-a="del"><svg class="i"><use href="#x"/></svg></button></div><span class="rz" title="Resize"></span>`);
  el.querySelector('.bt').addEventListener('click', e => { const bt = e.target.closest('button'); if (!bt) return; const a = bt.dataset.a; if (a === 'flip') b.flip = !b.flip; if (a === 'lock') b.locked = !b.locked; if (a === 'del') st.buddies = st.buddies.filter(x => x !== b); save(); renderBuddies(); });
  let moved = false;
  el.addEventListener('click', e => { if (moved || e.target.closest('.bt,.rz,.bsay')) return; helpFor(el); });
  el.addEventListener('pointerdown', e => {
    moved = false;
    if (e.target.closest('.bt,.bsay') || b.locked || e.button > 0) return;
    e.preventDefault(); el.focus({preventScroll:true});
    const rz = e.target.classList.contains('rz'), r = el.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    el.setPointerCapture(e.pointerId);
    const mv = ev => {
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved = true;
      if (rz) { b.w = Math.round(Math.max(48, Math.min(560, r.width + ev.clientX - sx))); el.style.width = b.w + 'px'; return; }
      const x = Math.max(-r.width * .5, Math.min(innerWidth - r.width * .5, r.left + ev.clientX - sx)), y = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - sy));
      b.x = x / innerWidth; b.y = y / innerHeight; el.style.left = x + 'px'; el.style.top = y + 'px';
    };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); save(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  el.addEventListener('keydown', e => {
    const d = {ArrowLeft:[-10,0], ArrowRight:[10,0], ArrowUp:[0,-10], ArrowDown:[0,10]}[e.key];
    if (d && !b.locked) { e.preventDefault(); b.x = Math.max(0, Math.min(.95, b.x + d[0] / innerWidth)); b.y = Math.max(0, Math.min(.95, b.y + d[1] / innerHeight)); place(el, b); save(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { st.buddies = st.buddies.filter(x => x !== b); save(); renderBuddies(); }
  });
  return el;
}
function say(el, text, acts, ms) {
  let s = el.querySelector('.bsay'); if (!s) { s = document.createElement('div'); s.className = 'bsay'; s.setAttribute('role', 'status'); el.appendChild(s); }
  s.innerHTML = '<p></p><div class="row"></div><button class="bx" aria-label="Close"><svg class="i"><use href="#x"/></svg></button>'; s.querySelector('p').textContent = text;
  const row = s.querySelector('.row'); (acts || []).forEach(([l, f]) => { const bb = document.createElement('button'); bb.className = 'btn xs'; bb.textContent = l; bb.onclick = ev => { ev.stopPropagation(); s.remove(); f(); }; row.appendChild(bb); });
  s.querySelector('.bx').onclick = ev => { ev.stopPropagation(); s.remove(); };
  const r = el.getBoundingClientRect(); s.classList.toggle('below', r.top < 170); s.classList.toggle('left', r.left > innerWidth - 260);
  clearTimeout(s._t); if (ms) s._t = setTimeout(() => s.remove(), ms);
}
let tipI = Math.floor(Math.random() * 50);
function helpFor(el) {
  const h = DT.buddyHelp && DT.buddyHelp();
  if (h) { say(el, h.text, h.acts); return; }
  const inMu = !$('#mu').hidden;
  if (inMu) { say(el, ['Press Space to play. F6 opens the channel rack, F7 the piano roll, F9 the mixer.', 'Import a whole folder of kicks and snares with the folder button on the left.', 'Send your beat to the Video studio when it is done, it lands on its own track.'][tipI++ % 3], [['Got it', () => {}]]); return; }
  say(el, D.TIPS[tipI++ % D.TIPS.length], [['Another tip', () => helpFor(el)], ['Ask the AI', () => { DT.go('keys'); }]]);
}
DT.buddySay = (text, acts, ms) => { const el = layer.querySelector('.buddy'); if (!el) return false; say(el, text, acts, ms); return true; };
function renderBuddies() {
  layer.innerHTML = ''; if (DT.has('buddies')) st.buddies.forEach(b => layer.appendChild(mk(b)));
  const n = st.buddies.length; $('#bcount').textContent = n ? `${n} ${n === 1 ? 'buddy' : 'buddies'} on screen.` : 'No buddies on screen yet.';
}
function addBuddy(b) { b.id = 'b' + Date.now(); b.x = .3 + Math.random() * .35; b.y = .25 + Math.random() * .3; b.w = b.w || 170; st.buddies.push(b); save(); renderBuddies(); }
function readGif(f) {
  if (!f) return;
  if (!/^image\/(gif|webp|png|apng)$/.test(f.type)) { toast('Choose a GIF, WebP or PNG file.'); return; }
  const r = new FileReader();
  r.onload = () => { const temp = f.size > 1500000; addBuddy({kind:'img', src:r.result, temp}); toast(temp ? 'Added. Big GIFs are not remembered after a reload.' : 'Added. Drag it anywhere on screen.'); };
  r.readAsDataURL(f);
}
$('#gif').onchange = e => { readGif(e.target.files[0]); e.target.value = ''; };
$('#imp').onclick = () => $('#gif').click();
$('#clr').onclick = () => { st.buddies = []; save(); renderBuddies(); toast('All buddies cleared.'); };
const dz = $('#gifDrop');
['dragenter','dragover'].forEach(n => dz.addEventListener(n, e => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave','drop'].forEach(n => dz.addEventListener(n, e => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', e => readGif(e.dataTransfer.files[0]));
addEventListener('resize', () => $$('.buddy').forEach((el, i) => { if (st.buddies[i]) place(el, st.buddies[i]); }));

/* ---------- studio switching ---------- */
DT.enterStudio = id => { $$('.bsay').forEach(x => x.remove()); document.body.classList.add('instudio'); const w = $('#' + id); const was = w.hidden; w.hidden = false; if (was && st.prefs.motion !== false) { w.classList.remove('enter'); void w.offsetWidth; w.classList.add('enter'); setTimeout(() => w.classList.remove('enter'), 1400); } clock(); if (id === 'ed' && DT.browse) DT.browse.park(true); };
DT.leaveStudio = id => { $$('.bsay').forEach(x => x.remove()); const wasOpen = !$('#' + id).hidden; $('#' + id).hidden = true; if ($('#ed').hidden && $('#mu').hidden) { document.body.classList.remove('instudio'); if (wasOpen && DT.bootAnim) DT.bootAnim(); } clock(); renderProjects(); };

/* ---------- start ---------- */
applyTheme(); renderPlan(); renderShop(); renderProjects(); renderBuddies(); clock();
})();

/* launch animation: the splash draws the D, then the launcher slides in */
DT.bootAnim = function () { if (DT.st.prefs.motion === false) return; document.body.classList.remove('boot'); void document.body.offsetWidth; document.body.classList.add('boot'); setTimeout(() => document.body.classList.remove('boot'), 1300); };
(() => {
  const st = DT.st; const sp = document.getElementById('splash'); if (st.prefs.motion === false) document.documentElement.classList.add('nomotion');
  if (!sp) return;
  if (st.prefs.motion === false || matchMedia('(prefers-reduced-motion: reduce)').matches) { sp.remove(); return; }
  const done = () => { if (!sp.isConnected) return; sp.remove(); };
  sp.addEventListener('click', () => { sp.style.animation = 'splOut .2s forwards'; setTimeout(done, 220); });
  setTimeout(() => { document.body.classList.add('boot'); setTimeout(() => document.body.classList.remove('boot'), 1300); }, 1150);
  setTimeout(done, 1750);
})();

/* ---------- your own fonts: uploaded once, kept in this browser or app, usable in every text ---------- */
(() => {
  const names = [];
  async function add(name, buf) { const ff = new FontFace(name, buf); await ff.load(); document.fonts.add(ff); if (!names.includes(name)) names.push(name); }
  async function load() { let all = []; try { all = await DT.idb.all('fonts'); } catch (e) {} for (const r of all) { try { await add(r.name, await r.blob.arrayBuffer()); } catch (e) {} } }
  function pick() {
    return new Promise(res => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.ttf,.otf,.woff,.woff2,font/*'; inp.multiple = true;
      inp.onchange = async () => {
        let last = null;
        for (const f of inp.files) {
          if (!/\.(ttf|otf|woff2?)$/i.test(f.name)) { DT.toast('That is not a font file. Use TTF, OTF, WOFF or WOFF2.'); continue; }
          let name = f.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'My font';
          if (DT.data.FONTS.includes(name)) name += ' (mine)';
          try { await add(name, await f.arrayBuffer()); await DT.idb.put('fonts', {id:'f:' + name, name, blob:f}); last = name; DT.toast('Font added: ' + name); }
          catch (e) { DT.toast('That font could not be read.'); }
        }
        res(last);
      };
      inp.click();
    });
  }
  async function remove(name) { try { await DT.idb.del('fonts', 'f:' + name); } catch (e) {} const i = names.indexOf(name); if (i >= 0) names.splice(i, 1); }
  DT.fonts = {list:() => names.slice(), pick, remove, ready:load()};
})();

/* the text font library loads in the background after start, so the launcher appears right away */
(() => { const N = 3; const go = () => { if (document.getElementById('fontsText1')) return; let left = N; for (let i = 1; i <= N; i++) { const l = document.createElement('link'); l.id = 'fontsText' + i; l.rel = 'stylesheet'; l.href = 'fonts/text-' + i + '.css'; l.onload = l.onerror = () => { if (--left) return; DT.textFontsReady = true; if (DT.ed && DT.ed.refreshLib) DT.ed.refreshLib(); }; document.head.appendChild(l); } }; setTimeout(() => (window.requestIdleCallback || setTimeout)(go), 900); DT.loadTextFonts = go; })();
