/* Updates. The desktop app downloads new versions in the background (from GitHub Releases); this shows the progress,
   a Restart button when it is ready, and What's new after an update. The web version is always the latest. */
(() => {
const DT = window.DT, st = DT.st, D = DT.data, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const desk = window.detrimDesktop, U = desk && desk.updates, VER = desk ? desk.version : (D && D.VERSION) || '1.0.0', SITE = 'https://detrim.vercel.app/#download';
let s = {state: !desk ? 'web' : desk.packaged ? 'idle' : 'dev'}, hidden = false, lastCheck = 0;
const short = v => String(v || '').replace(/\.0$/, '');

function bar() {
  let b = $('#updbar'); if (!b) { b = document.createElement('div'); b.id = 'updbar'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
  const show = !hidden && ['progress', 'ready', 'failed'].includes(s.state); b.hidden = !show; if (!show) return;
  if (s.state === 'progress') b.innerHTML = `<div><b>Downloading DeTrim ${esc(short(s.version))}</b><span class="k">${Math.round(s.percent || 0)}%. You can keep working.</span></div><div class="prog"><i style="width:${Math.round(s.percent || 0)}%"></i></div><button class="ib" data-ux aria-label="Hide"><svg class="i"><use href="#x"/></svg></button>`;
  if (s.state === 'ready') b.innerHTML = `<div><b>DeTrim ${esc(short(s.version))} is ready</b><span class="k">Restart to update. Your project is saved first.</span></div><div class="row"><button class="btn xs pri" data-uinst>Restart now</button><button class="btn xs" data-ux>Later</button></div>`;
  if (s.state === 'failed') b.innerHTML = `<div><b>DeTrim ${esc(short(s.version))} is out</b><span class="k">It could not install by itself here. Download it from the website.</span></div><div class="row"><a class="btn xs pri" href="${SITE}" target="_blank" rel="noopener">Download</a><button class="btn xs" data-ux>Later</button></div>`;
}
function panel() {
  const t = $('#updTxt'), r = $('#updRow'), v = $('#verTxt'); if (v) v.textContent = short(VER); if (!t || !r) return;
  const msg = {web:'You are using the web version, which is always the latest. The desktop app updates itself.', dev:`Version ${short(VER)}. Updates are checked in installed copies of DeTrim.`,
    idle:`Version ${short(VER)}.`, checking:'Checking for a new version…', none:`Version ${short(VER)}. You have the latest version.`,
    available:`DeTrim ${short(s.version)} is out. Downloading it…`, progress:`Downloading DeTrim ${short(s.version)}: ${Math.round(s.percent || 0)}%.`,
    ready:`DeTrim ${short(s.version)} is downloaded. Restart to update.`, failed:`DeTrim ${short(s.version)} is out, but it could not install by itself here.`,
    error:`Version ${short(VER)}. Could not check for updates right now: are you online?`}[s.state] || '';
  t.textContent = msg;
  r.innerHTML = (s.state === 'ready' ? '<button class="btn sm pri" data-uinst>Restart and update</button>' : s.state === 'failed' ? `<a class="btn sm pri" href="${SITE}" target="_blank" rel="noopener">Download</a>` : U ? `<button class="btn sm" data-ucheck${['checking', 'progress', 'available'].includes(s.state) ? ' disabled' : ''}>Check for updates</button>` : '')
    + '<button class="btn sm" data-unews>What\'s new</button>';
}
function set(d) {
  // a Mac build that is not signed by Apple cannot replace itself: send people to the website instead
  if (d.state === 'error' && s.version && ['available', 'progress'].includes(s.state)) d = {state:'failed', version:s.version};
  if (d.state === 'progress') d.version = d.version || s.version;
  s = Object.assign({}, d); bar(); panel();
  if (d.state === 'ready' && !hidden) DT.toast('DeTrim ' + short(d.version) + ' is ready. Restart when it suits you.', 5000);
}
async function install() {
  try { if (DT.ed && DT.ed.save) await DT.ed.save(); } catch (e) {}
  if (U) U.install();
}
function news(title) {
  const list = ((D && D.NEWS) || []).slice(0, 5);
  DT.openDlg(`<div class="head"><div><h2>${esc(title || "What's new in DeTrim " + short(VER))}</h2></div><button class="btn sm" data-close>Close</button></div><ul class="news big">${list.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul><div class="row"><span class="sp"></span><button class="btn pri sm" data-close>Got it</button></div>`, true);
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-uinst]')) { e.preventDefault(); install(); return; }
  if (e.target.closest('[data-ux]')) { hidden = true; bar(); return; }
  if (e.target.closest('[data-unews]')) { news(); return; }
  if (e.target.closest('[data-ucheck]')) { if (Date.now() - lastCheck < 3000) return; lastCheck = Date.now(); set({state:'checking'}); U.check().then(r => { if (r && r.state === 'error') set(r); if (r && r.state === 'dev') set({state:'dev'}); }); }
});
if (U) U.on(set);
bar(); panel();
// What's new, once, after an update
if (st.ver && st.ver !== VER && st.onb) setTimeout(() => news("DeTrim " + short(VER) + ": what's new"), 1200);
if (st.ver !== VER) { st.ver = VER; DT.saveSettings(); }
DT.updates = {state:() => s, news, check:() => U && U.check()};
})();
