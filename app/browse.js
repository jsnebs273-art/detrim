/* DeTrim Browser: a small floating browser window over the editor, so you can keep a YouTube edit playing while you cut,
   and bring free clips from stock sites straight into Media. Desktop app only: the web version runs in a page that cannot show other sites.
   YouTube and video-ripping sites can't be downloaded from. */
(() => {
const DT = window.DT, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const desk = window.detrimDesktop && window.detrimDesktop.browse;
const SITES = [
  {n:'YouTube', u:'https://www.youtube.com/results?search_query=velocity+edit', d:'Watch edits for ideas. Watching only, no downloads.', watch:1},
  {n:'Pexels Videos', u:'https://www.pexels.com/videos/', d:'Free clips under the Pexels licence, no credit needed.'},
  {n:'Pixabay', u:'https://pixabay.com/videos/', d:'Free clips, music and sound effects.'},
  {n:'Mixkit', u:'https://mixkit.co/free-stock-video/', d:'Free clips, music and sound effects.'},
  {n:'Coverr', u:'https://coverr.co/', d:'Free clips, many in vertical 9:16.'},
  {n:'Videvo', u:'https://www.videvo.net/', d:'Free and paid clips: check each clip\'s licence.'},
  {n:'Freesound', u:'https://freesound.org/', d:'Sound effects under Creative Commons. Some need credit.'},
  {n:'Free Music Archive', u:'https://freemusicarchive.org/', d:'Music. Check each track\'s licence.'}
];
const dls = []; let open = false, cur = '';
const kindOf = n => /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(n) ? 'video' : /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(n) ? 'audio' : 'image';
const MIME = {mp4:'video/mp4', mov:'video/quicktime', m4v:'video/mp4', webm:'video/webm', mkv:'video/x-matroska', mp3:'audio/mpeg', wav:'audio/wav', m4a:'audio/mp4', aac:'audio/aac', ogg:'audio/ogg', flac:'audio/flac', opus:'audio/ogg', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', bmp:'image/bmp'};

const GEO_KEY = 'detrim.webwin';
let geo = (() => { try { return JSON.parse(localStorage.getItem(GEO_KEY)) || null; } catch (e) { return null; } })();
const saveGeo = () => { try { localStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch (e) {} };
const isYT = u => /^https?:\/\/(www\.|m\.)?youtube\.com\/(watch|shorts\/)/.test(u || '');
let vidOnly = false, muted = false, mini = false;

function pane() {
  const list = SITES.map(s => `<button class="wsite" data-wurl="${esc(s.u)}"><b>${esc(s.n)}${s.watch ? ' <span class="tag">Watch</span>' : ''}</b><small>${esc(s.d)}</small></button>`).join('');
  const dlh = dls.length ? `<h4 class="wh">Downloads</h4>` + dls.slice(-8).reverse().map(d => `<div class="wdl ${d.state}"><b>${esc(d.name)}</b><small>${{start:'Starting…', progress:d.total ? Math.round(d.received / d.total * 100) + '%' : 'Downloading…', done:'Added to Media', blocked:'Blocked: DeTrim does not download from YouTube or sites that copy from YouTube, TikTok or Instagram.', refused:'Only videos, songs and pictures can come into DeTrim.', failed:'Download failed.'}[d.state] || ''}</small></div>`).join('') : '';
  if (!desk) return `<div class="wpane"><div class="wdesk"><b>Watch while you edit</b><p>In the DeTrim desktop app this tab opens a small browser window over the editor: keep a YouTube edit playing in the corner while you cut, and drag it anywhere. Clips you download from free stock sites land in Media by themselves.</p><a class="btn xs pri" href="https://detrim.vercel.app/#download" target="_blank" rel="noopener">Get the desktop app</a></div><p class="k">This web version runs inside a page that is not allowed to show other sites, so here the links open in a new tab.</p>${SITES.map(s => `<a class="wsite" href="${esc(s.u)}" target="_blank" rel="noopener"><b>${esc(s.n)}</b><small>${esc(s.d)}</small></a>`).join('')}<p class="k">Only use clips you have the right to use and follow each site's licence.</p></div>`;
  const shown = !!$('#webwin') && !$('#webwin').hidden;
  return `<div class="wpane"><form class="wgo" id="wGo"><input class="inp" id="wUrl" placeholder="Search or type a web address" aria-label="Web address" value="${esc(cur)}"><button class="btn xs pri">Go</button></form>
    ${open ? `<button class="btn xs" data-wshow>${shown ? 'Bring the browser window to the front' : 'Show the browser window'}</button>` : ''}
    <p class="k">Pages open in a small window over the editor. Drag its top bar to move it, drag a corner to resize, and it stays open while you edit. Free clip sites: click Download on a clip and it lands in Media.</p>${list}${dlh}
    <p class="k">Only use clips you have the right to use and follow each site's licence. Downloads from YouTube and video-ripping sites are blocked. <button class="lnk" data-wclear>Clear browser data</button></p></div>`;
}
const IB = (a, ic, l, extra = '') => `<button class="ib" data-wnav="${a}" aria-label="${l}" title="${l}" ${extra}><svg class="i"><use href="#${ic}"/></svg></button>`;
function win() {
  let w = $('#webwin'); if (w) return w;
  w = document.createElement('div'); w.id = 'webwin'; w.hidden = true; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Browser');
  w.innerHTML = `<div class="wbar" id="wDrag"><span class="wmove" title="Drag to move" aria-hidden="true"><svg class="i"><use href="#grip"/></svg></span>${IB('back', 'prev', 'Back')}${IB('fwd', 'next', 'Forward')}${IB('reload', 'refresh', 'Reload')}
    <form class="wadr" id="wAdrF"><input id="wAddr" aria-label="Web address" spellcheck="false" autocomplete="off"></form>
    <button class="wchip" data-wnav="vid" aria-pressed="false" title="Show only the video on YouTube pages" hidden>Video only</button>
    ${IB('mute', 'vol', 'Mute this page')}${IB('size', 'expand', 'Bigger or smaller')}${IB('min', 'minus', 'Collapse to the bar')}${IB('close', 'x', 'Close the browser')}</div>
    <div class="wbody"><div class="wshield"></div></div>${['nw', 'ne', 'sw', 'se'].map(c => `<i class="wgrip ${c}" data-grip="${c}"></i>`).join('')}`;
  document.body.appendChild(w);
  addEventListener('resize', () => { if (!w.hidden) fit(); });
  w.querySelector('.wbar').addEventListener('click', e => { const b = e.target.closest('[data-wnav]'); if (!b) return; const a = b.dataset.wnav;
    if (a === 'close') { hide(); return; }
    if (a === 'min') { mini = !mini; w.classList.toggle('mini', mini); b.setAttribute('aria-label', mini ? 'Expand the browser' : 'Collapse to the bar'); b.title = b.getAttribute('aria-label'); return; }
    if (a === 'size') { const big = (geo.w || 0) >= 640; const W = big ? 420 : Math.min(innerWidth - 40, 860), H = big ? 270 : Math.min(innerHeight - 80, 520); geo.x = Math.min(geo.x, innerWidth - W - 8); geo.y = Math.min(geo.y, innerHeight - H - 8); geo.w = W; geo.h = H; mini = false; w.classList.remove('mini'); fit(); saveGeo(); return; }
    if (!wv || !ready) return;
    if (a === 'back' && wv.canGoBack()) wv.goBack(); if (a === 'fwd' && wv.canGoForward()) wv.goForward(); if (a === 'reload') wv.reload();
    if (a === 'mute') { muted = !muted; wv.setAudioMuted(muted); b.querySelector('use').setAttribute('href', muted ? '#mute' : '#vol'); b.setAttribute('aria-label', muted ? 'Unmute this page' : 'Mute this page'); b.title = b.getAttribute('aria-label'); }
    if (a === 'vid') { vidOnly = !vidOnly; b.setAttribute('aria-pressed', vidOnly); applyVid(); } });
  $('#wAdrF').addEventListener('submit', e => { e.preventDefault(); go($('#wAddr').value); $('#wAddr').blur(); });
  // move by the bar, resize by the corners. The shield covers the page while dragging so the mouse never gets lost inside it.
  const drag = (e, mode) => { if (e.button !== 0) return; e.preventDefault(); const sx = e.clientX, sy = e.clientY, g0 = Object.assign({}, geo); w.classList.add('moving');
    const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (mode === 'move') { geo.x = g0.x + dx; geo.y = g0.y + dy; }
      else { if (mode.includes('e')) geo.w = g0.w + dx; if (mode.includes('s')) geo.h = g0.h + dy; if (mode.includes('w')) { geo.w = g0.w - dx; geo.x = g0.x + g0.w - Math.max(MINW, geo.w); } if (mode.includes('n')) { geo.h = g0.h - dy; geo.y = g0.y + g0.h - Math.max(MINH, geo.h); } }
      fit(); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); w.classList.remove('moving'); saveGeo(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  $('#wDrag').addEventListener('pointerdown', e => { if (e.target.closest('button,input,form')) return; drag(e, 'move'); });
  $('#wDrag').addEventListener('dblclick', e => { if (!e.target.closest('button,input')) w.querySelector('[data-wnav=size]').click(); });
  w.querySelectorAll('[data-grip]').forEach(g => g.addEventListener('pointerdown', e => drag(e, g.dataset.grip)));
  return w;
}
const MINW = 300, MINH = 190;
function defGeo() { const pv = $('#cv') || $('#ed'); const r = pv ? pv.getBoundingClientRect() : {right:innerWidth - 300, top:60}; const W = 420, H = 270; return {x:Math.max(8, Math.round(Math.min(innerWidth - W - 300, r.right - W - 12))), y:Math.max(56, Math.round(r.top + 12)), w:W, h:H}; }
function fit() {
  const w = $('#webwin'); if (!w || !geo) return;
  geo.w = Math.max(MINW, Math.min(innerWidth - 16, geo.w)); geo.h = Math.max(MINH, Math.min(innerHeight - 16, geo.h));
  geo.x = Math.max(8 - geo.w + 120, Math.min(innerWidth - 120, geo.x)); geo.y = Math.max(4, Math.min(innerHeight - 40, geo.y));
  Object.assign(w.style, {left:Math.round(geo.x) + 'px', top:Math.round(geo.y) + 'px', width:Math.round(geo.w) + 'px', height:Math.round(geo.h) + 'px'});
}
let wv = null, ready = false, vidKey = null;
const VID_CSS = `html,body{overflow:hidden!important}#masthead-container,ytd-masthead,#secondary,#below,#related,#comments,ytd-mini-guide-renderer,tp-yt-app-drawer,ytd-reel-video-renderer .overlay{visibility:hidden!important}
#movie_player,.html5-video-player{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:2147483647!important;background:#000!important;visibility:visible!important}
#movie_player *{visibility:visible}
.html5-video-container,.html5-main-video{width:100%!important;height:100%!important;left:0!important;top:0!important}.html5-main-video{object-fit:contain!important}`;
async function applyVid() {
  if (!wv || !ready) return; const on = vidOnly && isYT(cur);
  if (vidKey) { try { await wv.removeInsertedCSS(vidKey); } catch (e) {} vidKey = null; }
  if (on) { try { vidKey = await wv.insertCSS(VID_CSS); } catch (e) {} }
  try { wv.executeJavaScript("window.dispatchEvent(new Event('resize'))"); } catch (e) {}
}
function addr(u) { cur = u; const a = $('#wAddr'); if (a && document.activeElement !== a) a.value = u; const v = document.querySelector('#webwin [data-wnav=vid]'); if (v) v.hidden = !isYT(u); }
function view(u) {
  if (wv) { if (ready) wv.loadURL(u).catch(() => {}); else wv.src = u; return; }
  wv = document.createElement('webview'); wv.id = 'wv'; wv.setAttribute('partition', 'persist:browse'); wv.setAttribute('allowpopups', ''); wv.src = u; $('#webwin .wbody').prepend(wv);
  wv.addEventListener('dom-ready', () => { ready = true; if (muted) wv.setAudioMuted(true); applyVid(); });
  wv.addEventListener('did-navigate', e => addr(e.url)); wv.addEventListener('did-navigate-in-page', e => { if (e.isMainFrame) { addr(e.url); applyVid(); } });
  wv.addEventListener('page-title-updated', e => { $('#webwin').setAttribute('aria-label', 'Browser: ' + e.title); });
}
function go(u) {
  u = String(u || '').trim(); if (!u) return; if (!/^https?:\/\//i.test(u)) u = /^[\w-]+(\.[\w-]+)+(\/|$)/.test(u) ? 'https://' + u : 'https://duckduckgo.com/?q=' + encodeURIComponent(u);
  const w = win(); if (!geo) { geo = defGeo(); saveGeo(); } w.hidden = false; open = true; mini = false; w.classList.remove('mini'); fit(); addr(u); view(u);
}
function show() { const w = $('#webwin'); if (!w || !open) return; if (!geo) geo = defGeo(); w.hidden = false; fit(); w.classList.add('flash'); setTimeout(() => w.classList.remove('flash'), 600); }
function hide() { const w = $('#webwin'); if (w) w.hidden = true; open = false; if (wv) { try { wv.setAudioMuted(true); wv.loadURL('about:blank'); } catch (e) {} } muted = false; const m = document.querySelector('#webwin [data-wnav=mute] use'); if (m) m.setAttribute('href', '#vol'); }
function park(on) { const w = $('#webwin'); if (w && open) w.hidden = !on; }
function bind() {
  document.querySelectorAll('[data-wurl]').forEach(b => b.onclick = () => go(b.dataset.wurl));
  const f = $('#wGo'); if (f) f.onsubmit = e => { e.preventDefault(); go($('#wUrl').value); };
  const sh = document.querySelector('[data-wshow]'); if (sh) sh.onclick = () => { show(); const p = $('#libpane'); if (p) { p.innerHTML = pane(); bind(); } };
  const c = document.querySelector('[data-wclear]'); if (c) c.onclick = async () => { await desk.clear(); DT.toast('Browser cookies, history and cache cleared.'); };
}
if (desk) desk.onDownload(async d => {
  let e = dls.find(x => x.id === d.id); if (!e) { e = {id:d.id, name:d.name}; dls.push(e); } Object.assign(e, d);
  if (d.state === 'blocked') DT.toast('DeTrim does not download from YouTube or from sites that copy videos from YouTube, TikTok or Instagram.', 6000);
  if (d.state === 'refused') DT.toast('Only videos, songs and pictures can come into DeTrim.');
  if (d.state === 'done') { try { const buf = await desk.read(d.path), ext = (d.name.split('.').pop() || '').toLowerCase(), kind = kindOf(d.name);
      await DT.ed.addMedia(new Blob([buf], {type:MIME[ext] || d.mime || ''}), d.name, kind); DT.toast(d.name + ' added to Media.'); } catch (er) { e.state = 'failed'; DT.toast('Could not add ' + d.name + '.'); } }
  if (DT.ed && DT.ed.libTab && DT.ed.libTab() === 'web') { const p = $('#libpane'); if (p) { p.innerHTML = pane(); bind(); } }
});
DT.browse = {pane, bind, hide, go, show, park, isOpen:() => open, desktop:!!desk};
})();
