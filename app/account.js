/* DeTrim account and store: sign in (Google or email), Pro and Ultra through Stripe Checkout, billing portal, paid plugins,
   gift cards and the DeTrim Shop. Payments open in your normal browser on Stripe's own pages; DeTrim never sees your card.
   The desktop app talks to the DeTrim server. The web version runs in a page that cannot reach it, so there it explains where to buy. */
(() => {
const DT = window.DT, st = DT.st, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const desk = window.detrimDesktop;
const SB_URL = 'https://ibhmrwzxwvjdqvepetdo.supabase.co', SB_KEY = 'sb_publishable_Ro8Zw8SguszNUv1xbLWtDw_qwdP10Ds', SITE = 'https://detrim.vercel.app/';
const sb = desk && window.supabase ? window.supabase.createClient(SB_URL, SB_KEY, {auth:{flowType:'pkce', detectSessionInUrl:false, persistSession:true, autoRefreshToken:true, storageKey:'detrim.auth'}}) : null;
const RANK = {core:0, pro:1, ultra:2}, PRICE = {pro:DT.money.fmt('pro', {lower:true}), ultra:DT.money.fmt('ultra', {lower:true})}, PRICEH = {pro:DT.money.fmt('pro', {html:true}), ultra:DT.money.fmt('ultra', {html:true})};
let launch = null; // launch-price spots left for Ultra, read when Plans opens
async function readLaunch() { try { const r = await fetch(SB_URL + '/functions/v1/launch', {headers:{apikey:SB_KEY}}); if (r.ok) launch = await r.json(); } catch (e) {} return launch; }
let user = null, prof = null, ents = [], gifts = [], items = null, bought = [], watch = 0;

/* ---------- account state ---------- */
function effPlan() {
  if (!prof) return 'core'; let p = prof.plan || 'core';
  if (prof.gift_plan && prof.gift_until && new Date(prof.gift_until) > new Date() && RANK[prof.gift_plan] > RANK[p]) p = prof.gift_plan;
  return p;
}
async function refresh() {
  if (!sb) return;
  try {
    const {data:{session}} = await sb.auth.getSession(); user = session ? session.user : null;
    if (user) {
      const [p, e, g, b] = await Promise.all([
        sb.from('profiles').select('id,display_name,avatar_url,plan,payouts_enabled,boosts_left,gift_plan,gift_until').eq('id', user.id).maybeSingle(),
        sb.from('entitlements').select('sku'), sb.from('gift_cards').select('code,plan,months,redeemed_at,created_at').order('created_at', {ascending:false}),
        sb.from('purchases').select('item_id')]);
      if (p.error) throw p.error; prof = p.data; ents = (e.data || []).map(x => x.sku); gifts = g.data || []; bought = (b.data || []).map(x => x.item_id);
    } else { prof = null; ents = []; gifts = []; bought = []; }
    apply();
  } catch (er) { /* offline: keep the plan from the last time we checked */ renderMe(); }
}
function apply() {
  const before = st.plan; st.plan = user ? effPlan() : 'core';
  st.owned = ents.filter(s => s.startsWith('plugin_')).map(s => s.slice(7));
  st.owned.forEach(id => { if (!st.installed.includes(id)) st.installed.push(id); });
  DT.saveSettings(); DT.renderPlan && DT.renderPlan(); renderMe();
  if (RANK[st.plan] > RANK[before]) DT.toast('You are on ' + cap(st.plan) + ' now. Thank you for supporting DeTrim!', 5000);
  if ($('#modal.on .acct')) { const k = $('#modal.on .acct').dataset.k; if (k === 'plans') plans(); else if (k === 'me') me(); }
}
function renderMe() {
  const box = $('.side .me'); if (!box) return;
  const name = user ? (prof && prof.display_name) || user.email : 'Sign in', ini = user ? (name.match(/[A-Za-z0-9]/g) || ['D']).slice(0, 2).join('').toUpperCase() : '?';
  box.innerHTML = `<button class="av" data-acct aria-label="${user ? 'Your account' : 'Sign in'}">${esc(ini)}</button><div><b><button class="lnk mename" data-acct>${esc(name)}</button></b><button class="pill" data-plans id="planpill2">${cap(st.plan)} plan</button></div>`;
  const pp = $('#planpill'); if (pp) pp.textContent = cap(st.plan);
}
// after a checkout in the browser, look for the change for a few minutes
function expect() { const t0 = Date.now(); clearInterval(watch); watch = setInterval(() => { if (Date.now() - t0 > 4 * 60e3) { clearInterval(watch); return; } refresh(); }, 4000); }
addEventListener('focus', () => { if (sb && user) refresh(); });

async function call(fn, body) {
  const {data, error} = await sb.functions.invoke(fn, {body});
  if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) {} throw new Error(m); }
  if (data && data.error) throw new Error(data.error); return data;
}
const ext = u => { window.open(u, '_blank'); };
async function pay(fn, body, what) {
  if (!user) { signIn('Sign in first, so ' + what + ' is saved to your account.'); return; }
  try { DT.toast('Opening Stripe checkout in your browser…'); const r = await call(fn, body); if (r.free) { DT.toast('Added to your account.'); refresh(); return; } ext(r.url); expect(); }
  catch (e) { DT.toast(e.message || 'Checkout could not start. Try again in a minute.', 5000); }
}

/* ---------- sign in ---------- */
const G_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"/></svg>';
function signIn(why) {
  if (!sb) { web('Accounts'); return; }
  DT.openDlg(`<div class="acct" data-k="in"><div class="head"><div><h2>Sign in to DeTrim</h2><p class="lede">${esc(why || 'Your plan, plugins, gift cards and Shop purchases follow your account to every computer.')}</p></div><button class="btn sm" data-close>Close</button></div>
    <button class="btn gbtn" id="aG">${G_ICON}Continue with Google</button><p class="or">or with your email</p>
    <form id="aF"><div class="field"><label for="aEm">Email</label><input class="inp" id="aEm" type="email" autocomplete="email" required></div>
    <div class="field"><label for="aPw">Password</label><input class="inp" id="aPw" type="password" autocomplete="current-password" minlength="8" placeholder="At least 8 characters"></div>
    <p class="aerr" id="aErr" role="alert"></p>
    <div class="row"><button class="btn pri" id="aIn">Sign in</button><button class="btn" type="button" id="aUp">Create account</button><span class="sp"></span><button class="lnk" type="button" id="aLink">Email me a sign-in link</button></div></form>
    <p class="note">By signing in you accept the <button class="lnk" data-legal="terms">Terms</button> and the <button class="lnk" data-legal="privacy">Privacy Policy</button>.</p></div>`, true);
  const err = m => { $('#aErr').textContent = m || ''; }, em = () => $('#aEm').value.trim(), pw = () => $('#aPw').value;
  const busy = (b, on) => { b.disabled = on; };
  $('#aG').onclick = async () => { err(''); const {data, error} = await sb.auth.signInWithOAuth({provider:'google', options:{redirectTo:'detrim://auth', skipBrowserRedirect:true}}); if (error) return err(error.message); ext(data.url); err('Finish signing in in your browser. DeTrim opens again by itself.'); };
  $('#aF').onsubmit = async e => { e.preventDefault(); err(''); if (!pw()) return err('Type your password, or use the sign-in link.'); const b = $('#aIn'); busy(b, true);
    const {error} = await sb.auth.signInWithPassword({email:em(), password:pw()}); busy(b, false);
    if (error) return err(/confirm/i.test(error.message) ? 'Confirm your email first: open the link we sent you.' : /invalid/i.test(error.message) ? 'Wrong email or password.' : error.message);
    DT.closeDlg(); await refresh(); DT.toast('Signed in.'); };
  $('#aUp').onclick = async () => { err(''); if (!$('#aEm').checkValidity()) return err('Type a valid email.'); if (pw().length < 8) return err('Choose a password of at least 8 characters.'); const b = $('#aUp'); busy(b, true);
    const {data, error} = await sb.auth.signUp({email:em(), password:pw(), options:{emailRedirectTo:'detrim://auth'}}); busy(b, false);
    if (error) return err(error.message); if (data.session) { DT.closeDlg(); await refresh(); DT.toast('Account created. Welcome to DeTrim!'); } else err('Check your email and open the link to confirm your account. Then sign in here.'); };
  $('#aLink').onclick = async () => { err(''); if (!$('#aEm').checkValidity() || !em()) return err('Type your email first.');
    const {error} = await sb.auth.signInWithOtp({email:em(), options:{emailRedirectTo:'detrim://auth'}}); if (error) return err(error.message); err('Link sent. Open it on this computer and DeTrim signs you in.'); };
}
if (sb && desk.onDeepLink) desk.onDeepLink(async url => {
  try { const u = new URL(url), q = new URLSearchParams(u.search || u.hash.slice(1)), code = q.get('code'), e = q.get('error_description');
    if (e) { DT.toast(e, 6000); return; }
    if (code) { const {error} = await sb.auth.exchangeCodeForSession(code); if (error) { DT.toast('Sign in failed: ' + error.message, 6000); return; } DT.closeDlg(); await refresh(); DT.toast('Signed in.'); }
  } catch (er) {}
});
if (sb) sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { user = null; prof = null; ents = []; gifts = []; bought = []; apply(); } });

/* ---------- account and plans ---------- */
function me() {
  if (!sb) { web('Accounts'); return; } if (!user) { signIn(); return; }
  const g = prof && prof.gift_until && new Date(prof.gift_until) > new Date() ? `<p class="k">Gift ${cap(prof.gift_plan)} until ${new Date(prof.gift_until).toLocaleDateString()}.</p>` : '';
  DT.openDlg(`<div class="acct" data-k="me"><div class="head"><div><h2>${esc((prof && prof.display_name) || 'Your account')}</h2><p class="lede">${esc(user.email || '')}</p></div><button class="btn sm" data-close>Close</button></div>
    <div class="aplan"><div><span class="k">Plan</span><b>${cap(st.plan)}</b>${g}</div><div class="row"><button class="btn" data-plans>Plans and gift cards</button>${prof && prof.plan !== 'core' ? '<button class="btn" id="aBill">Manage billing</button>' : ''}</div></div>
    <div class="field"><label for="aName">Name in the Shop</label><div class="row"><input class="inp" id="aName" maxlength="40" value="${esc((prof && prof.display_name) || '')}"><button class="btn" id="aSave">Save</button></div></div>
    <div class="row"><button class="btn" id="aOut">Sign out</button></div></div>`, true);
  const b = $('#aBill'); if (b) b.onclick = () => pay('portal', {}, 'billing');
  $('#aSave').onclick = async () => { const v = $('#aName').value.trim(); if (v.length < 2) { DT.toast('Use at least 2 characters.'); return; } const {error} = await sb.from('profiles').update({display_name:v}).eq('id', user.id); if (error) { DT.toast(error.message); return; } await refresh(); DT.toast('Saved.'); };
  $('#aOut').onclick = async () => { await sb.auth.signOut(); DT.closeDlg(); DT.toast('Signed out. You are on Core.'); };
}
const FEATS = {
  core:['Full editor, Graph Editor, Auto edit', '4K, 60 fps, Max quality export', 'No watermark', 'Free plugins and lessons', 'Buy in the Shop'],
  pro:['Every Pro effect and transition', 'Auto edit at full intensity, every style', 'Velocity graph and beat ramps', 'Every Accademia lesson'],
  ultra:['Everything in Pro', '8K and 120 fps export', 'HEVC, AV1 and Master quality', 'Sell your presets in the Shop', 'Monthly Shop boosts']
};
function plans() {
  if (!launch) readLaunch().then(r => { if (r && $('#modal.on .acct[data-k="plans"]')) plans(); });
  const cur = st.plan, sub = prof && prof.plan !== 'core';
  const btn = id => { if (id === cur) return '<button class="btn sm" disabled>Your plan</button>'; if (id === 'core') return sub ? '<button class="btn sm" data-bill>Cancel in billing</button>' : '';
    if (!sb) return `<a class="btn sm pri" href="${SITE}#download" target="_blank" rel="noopener">Get it in the desktop app</a>`;
    return sub ? `<button class="btn sm pri" data-bill>Switch in billing</button>` : `<button class="btn sm pri" data-sub="${id}">Get ${cap(id)}</button>`; };
  const left = launch ? launch.left : 100, deal = left > 0;
  const amt = id => id === 'core' ? 'Free' : id === 'ultra' && deal ? `<s class="was" aria-label="Regular price ${PRICE.ultra}">${DT.money.fmt('ultra', {bare:true})}</s>${DT.money.fmt('ultraLaunch', {html:true})}<small>a month</small><span class="launch"><span>Launch price for the first 100 subscribers. You keep it as long as you stay subscribed.</span> <span>After that, Ultra costs</span> <span>${PRICE.ultra}</span> <span>a month.</span></span>` : PRICEH[id] + '<small>a month</small>';
  const badge = id => id === 'pro' ? '<span class="pbadge">Best value</span>' : id === 'ultra' && deal ? `<span class="pbadge hot">-40%</span><span class="pbadge left">${launch ? `Only ${left} left` : 'First 100 only'}</span>` : '';
  const card = id => `<div class="plan${id === cur ? ' cur' : ''}${id === 'ultra' && deal ? ' hot' : ''}${id === 'pro' ? ' best' : ''}"><div class="ptop"><b>${cap(id)}</b>${badge(id)}</div><div class="amt">${amt(id)}</div><ul>${FEATS[id].map(x => `<li>${x}</li>`).join('')}</ul>${btn(id)}</div>`;
  const myGifts = gifts.length ? `<div class="glist">${gifts.map(g => `<div class="gc"><code>${esc(g.code)}</code><span class="k">${cap(g.plan)}, ${g.months} month${g.months > 1 ? 's' : ''}${g.redeemed_at ? ', used' : ''}</span>${g.redeemed_at ? '' : `<button class="btn xs" data-gcopy="${esc(g.code)}">Copy</button>`}</div>`).join('')}</div>` : '';
  const lede = !sb ? 'This web version is the free Core plan. Pro, Ultra, plugins and gift cards are bought in the DeTrim desktop app, through Stripe.'
    : !user ? 'Sign in, then pay safely on Stripe in your browser. Prices include VAT. Cancel any time.' + (DT.money.note() ? ' ' + DT.money.note() : '')
    : `Signed in as ${esc(user.email || '')}. Prices include VAT. Subscriptions renew every month until you cancel in billing.`;
  DT.openDlg(`<div class="acct" data-k="plans"><div class="head"><div><h2>Plans</h2><p class="lede">${lede}</p></div><div class="row">${user && sub ? '<button class="btn sm" data-bill>Manage billing</button>' : ''}${sb && !user ? '<button class="btn sm pri" data-acct>Sign in</button>' : ''}<button class="btn sm" data-close>Close</button></div></div>
    <div class="plans">${['core', 'pro', 'ultra'].map(card).join('')}</div>
    <div class="extra"><div><b>Give DeTrim</b><p class="k">A code for one month of Pro (${PRICE.pro}) or Ultra (${PRICE.ultra}). No card needed to redeem it.</p><div class="row"><button class="btn" data-gift="gift_pro_1m"${sb ? '' : ' disabled'}>Pro gift card</button><button class="btn" data-gift="gift_ultra_1m"${sb ? '' : ' disabled'}>Ultra gift card</button></div>${myGifts}</div>
    <div><b>Redeem a gift card</b><p class="k">Adds the months to your account. Your subscription, if you have one, keeps going.</p><form class="row" id="gR"><input class="inp" id="code" placeholder="XXXX-XXXX-XXXX" aria-label="Gift card code" autocomplete="off"${sb ? '' : ' disabled'}><button class="btn"${sb ? '' : ' disabled'}>Redeem</button></form></div></div>
    <p class="note">Payments are handled by Stripe. By subscribing you accept the <button class="lnk" data-legal="terms">Terms</button>. EU customers: the 14-day right of withdrawal ends when the plan or item starts, which you ask for at checkout.</p></div>`);
  $$('#dlg [data-sub]').forEach(b => b.onclick = () => pay('checkout', {plan:b.dataset.sub}, 'your plan'));
  $$('#dlg [data-bill]').forEach(b => b.onclick = () => pay('portal', {}, 'billing'));
  $$('#dlg [data-gift]').forEach(b => b.onclick = () => pay('buy', {sku:b.dataset.gift}, 'the gift card'));
  $$('#dlg [data-gcopy]').forEach(b => b.onclick = () => { try { navigator.clipboard.writeText(b.dataset.gcopy).then(() => DT.toast('Code copied.')); } catch (e) {} });
  $('#gR').onsubmit = async e => { e.preventDefault(); const c = $('#code').value.trim(); if (!c) { DT.toast('Type the code first.'); return; } if (!user) { signIn('Sign in to redeem your gift card.'); return; }
    const {data, error} = await sb.rpc('redeem_gift', {p_code:c}); if (error) { DT.toast(error.message, 5000); return; }
    await refresh(); DT.toast('Redeemed: ' + cap(data.plan) + ' until ' + new Date(data.until).toLocaleDateString() + '.', 5000); };
}
function buyPlugin(id) {
  const p = DT.plugin(id); if (!p) return;
  if (!sb) { DT.openDlg(`<h2>${esc(p.n)}</h2><p class="lede">${esc(p.d)} One payment of ${esc(p.pr)}, yours forever. Plugins are bought in the DeTrim desktop app.</p><div class="row"><button class="btn" data-close>Close</button><a class="btn pri" href="${SITE}#download" target="_blank" rel="noopener">Get the desktop app</a></div>`, true); return; }
  DT.openDlg(`<h2>Buy ${esc(p.n)}</h2><p class="lede">${esc(p.d)}</p><p class="lede">One payment of ${esc(p.pr)}, VAT included. It is yours forever, on every plan and every computer you sign in on.</p><div class="row"><button class="btn" data-close>Cancel</button><button class="btn pri" id="buyok">Buy for ${esc(p.pr)}</button></div><p class="note">You pay on Stripe in your browser. The plugin unlocks here a few seconds later.</p>`, true);
  $('#buyok').onclick = () => { DT.closeDlg(); pay('buy', {sku:'plugin_' + id}, 'the plugin'); };
}
function web(what) {
  DT.openDlg(`<h2>${esc(what)} live in the desktop app</h2><p class="lede">This web version runs inside a page that is not allowed to talk to the DeTrim server, so signing in, plans and purchases happen in the free DeTrim desktop app for Windows, macOS and Linux.</p><div class="row"><button class="btn" data-close>Close</button><a class="btn pri" href="${SITE}#download" target="_blank" rel="noopener">Get the desktop app</a></div>`, true);
}

/* ---------- Shop ---------- */
const KINDS = {preset:'Presets', lut:'Looks', pack:'Packs', sfx:'Sounds', plugin:'Plugins', font:'Fonts', course:'Courses'}, TABS = ['All', 'Presets', 'Looks', 'Packs', 'Sounds', 'Plugins', 'Fonts', 'Courses'];
let tab = 'All';
const money = (c, cur) => !c ? 'Free' : new Intl.NumberFormat(undefined, {style:'currency', currency:(cur || 'eur').toUpperCase()}).format(c / 100);
const prev = p => p ? `${SB_URL}/storage/v1/object/public/previews/${p.split('/').map(encodeURIComponent).join('/')}` : '';
async function loadItems(force) {
  if (items && !force) return items;
  const {data, error} = await sb.from('bottega_items').select('id,title,description,kind,price_cents,currency,preview_path,file_path,boosted_until,sales,seller_id,created_at,seller:profiles(display_name,username)').eq('published', true).order('created_at', {ascending:false}).limit(200);
  items = error ? [] : (data || []); return items;
}
async function shop() {
  const tabs = $('#btabs'); if (tabs && !tabs.dataset.live) { tabs.dataset.live = '1'; tabs.innerHTML = TABS.map(c => `<button data-c="${c}" aria-pressed="${c === tab}">${c}</button>`).join('');
    tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopImmediatePropagation(); tab = b.dataset.c; $$('#btabs button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); shop(); }, true); }
  const note = $('#v-bottega .note'); if (note) note.textContent = 'Payments go through Stripe. Report an item at playtrue.support@gmail.com.';
  $('#shop').innerHTML = '<p class="empty">Loading Shop…</p>';
  const list = await loadItems(), q = ($('#q').value || '').trim().toLowerCase(), now = Date.now();
  const show = list.filter(i => (tab === 'All' || KINDS[i.kind] === tab) && (!q || (i.title + ' ' + (i.description || '') + ' ' + ((i.seller && i.seller.display_name) || '')).toLowerCase().includes(q)))
    .sort((a, b) => (+(b.boosted_until && new Date(b.boosted_until) > now) - +(a.boosted_until && new Date(a.boosted_until) > now)) || 0);
  $('#shop').innerHTML = show.map(i => `<button class="item" data-bitem="${i.id}"><span class="thumb"${i.preview_path ? ` style="background:center/cover url('${prev(i.preview_path)}')"` : ''}>${i.boosted_until && new Date(i.boosted_until) > now ? '<span class="tag spon">Sponsored</span>' : ''}</span><b>${esc(i.title)}</b><span class="meta"><span class="k">${esc((i.seller && i.seller.display_name) || 'Creator')}, ${esc(KINDS[i.kind] || '')}</span><span class="price">${esc(money(i.price_cents, i.currency))}</span></span></button>`).join('')
    || `<div class="empty"><p>${list.length ? 'Nothing in this category yet.' : 'Shop is open and waiting for its first creators.'}</p><p class="k">Ultra members sell presets, looks, sound packs and plugins they made.</p></div>`;
  trend();
}
async function trend() {
  const el = $('#trend'); if (!el) return; const list = (await loadItems()).slice().sort((a, b) => b.sales - a.sales).slice(0, 4);
  el.innerHTML = list.map(i => `<button class="tr1" data-bitem="${i.id}"><i${i.preview_path ? ` style="background:center/cover url('${prev(i.preview_path)}')"` : ''}></i><span><b>${esc(i.title)}</b><small>${esc((i.seller && i.seller.display_name) || 'Creator')}, ${esc(KINDS[i.kind] || '')}</small></span><span class="price">${esc(money(i.price_cents, i.currency))}</span></button>`).join('') || '<p class="k">New presets and packs from creators show up here.</p>';
}
async function item(id) {
  const i = (await loadItems()).find(x => x.id === id); if (!i) return;
  const mine = user && i.seller_id === user.id, have = mine || bought.includes(i.id);
  DT.openDlg(`<div class="bitem">${i.preview_path ? `<img src="${prev(i.preview_path)}" alt="">` : ''}<div><p class="k">${esc(KINDS[i.kind] || '')}, by ${esc((i.seller && i.seller.display_name) || 'a creator')}</p><h2>${esc(i.title)}</h2><p class="lede">${esc(i.description || '')}</p>
    <div class="row">${have ? '<button class="btn pri" id="bDl">Download</button>' : `<button class="btn pri" id="bBuy">${i.price_cents ? 'Buy for ' + esc(money(i.price_cents, i.currency)) : 'Get it free'}</button>`}<button class="btn" data-close>Close</button></div>
    <p class="note">${i.price_cents ? 'You pay on Stripe in your browser. Digital items are delivered right away, so the right of withdrawal ends when the download starts. Broken or not as described? Write to us within 14 days.' : ''}</p></div></div>`);
  const d = $('#bDl'); if (d) d.onclick = () => download(i);
  const b = $('#bBuy'); if (b) b.onclick = () => pay('bottega-checkout', {item_id:i.id}, 'your purchase');
}
async function download(i) {
  if (!i.file_path) { DT.toast('This item has no file yet.'); return; }
  const {data, error} = await sb.storage.from('bottega').createSignedUrl(i.file_path, 600); if (error) { DT.toast(error.message); return; }
  try { const blob = await (await fetch(data.signedUrl)).blob(), name = i.file_path.split('/').pop();
    if (/\.(wav|mp3|m4a|ogg|flac|mp4|mov|webm|png|jpe?g|webp)$/i.test(name) && DT.ed && DT.ed.proj && DT.ed.proj()) { await DT.ed.addMedia(blob, name, /\.(wav|mp3|m4a|ogg|flac)$/i.test(name) ? 'audio' : /\.(png|jpe?g|webp)$/i.test(name) ? 'image' : 'video'); DT.toast(name + ' added to Media.'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
  } catch (e) { DT.toast('Download failed. Check your connection.'); }
}
async function sell() {
  if (!sb) { web('Selling in the Shop'); return; }
  if (!user) { signIn('Sign in to sell in the Shop.'); return; }
  if (!prof || prof.plan !== 'ultra') { DT.toast('Selling in the Shop comes with an Ultra subscription.'); plans(); return; }
  if (!prof.payouts_enabled) {
    DT.openDlg(`<h2>Set up payouts</h2><p class="lede">Shop pays sellers through Stripe. Add your details and bank account once, then you can publish. Each sale has a 20% platform fee, which includes payment processing; the rest is paid out to you.</p><div class="row"><button class="btn" data-close>Later</button><button class="btn pri" id="sOn">Set up with Stripe</button></div><p class="note">Stripe opens in your browser. When you are done, come back here.</p>`, true);
    $('#sOn').onclick = () => { DT.closeDlg(); pay('connect-onboard', {}, 'payouts'); }; return; }
  DT.openDlg(`<div class="head"><div><h2>New listing</h2><p class="lede">Sell presets, looks, shakes and sounds you made yourself. Clips from films, anime or songs you do not own cannot be sold.</p></div><button class="btn sm" data-close>Close</button></div>
    <div class="field"><label for="lt">Title</label><input class="inp" id="lt" maxlength="80" placeholder="Neon shake pack"></div>
    <div class="field"><label for="ld">What is inside</label><textarea class="inp ta" id="ld" maxlength="600" rows="3"></textarea></div>
    <div class="frow2"><div class="field"><label for="lk">Type</label><select class="inp" id="lk">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
    <div class="field"><label for="lp">Price in euro (0 for free, or at least 0.99)</label><input class="inp" id="lp" type="number" min="0" step="0.01" value="4"></div></div>
    <div class="frow2"><div class="field"><label for="lf">File (up to 200 MB)</label><input class="inp" id="lf" type="file"></div><div class="field"><label for="li">Cover picture</label><input class="inp" id="li" type="file" accept="image/png,image/jpeg,image/webp"></div></div>
    <p class="aerr" id="lErr" role="alert"></p><div class="row"><button class="btn" data-close>Cancel</button><button class="btn pri" id="pub">Publish listing</button></div>`);
  $('#pub').onclick = async () => {
    const e = m => { $('#lErr').textContent = m; }, t = $('#lt').value.trim(), pr = Math.round(parseFloat($('#lp').value || '0') * 100), f = $('#lf').files[0], im = $('#li').files[0];
    if (t.length < 3) return e('Give it a title of at least 3 characters.'); if (pr !== 0 && pr < 99) return e('The price is 0 or at least 0.99.'); if (!f) return e('Add the file buyers get.'); if (f.size > 200e6) return e('The file is bigger than 200 MB.');
    const b = $('#pub'); b.disabled = true; b.textContent = 'Uploading…';
    try { const id = crypto.randomUUID(), safe = n => n.replace(/[^\w.\-]+/g, '_').slice(-80), fp = `${user.id}/${id}/${safe(f.name)}`, pp = im ? `${user.id}/${id}.${(im.name.split('.').pop() || 'jpg').toLowerCase()}` : null;
      let r = await sb.storage.from('bottega').upload(fp, f); if (r.error) throw r.error;
      if (im) { r = await sb.storage.from('previews').upload(pp, im, {contentType:im.type}); if (r.error) throw r.error; }
      r = await sb.from('bottega_items').insert({id, seller_id:user.id, title:t, description:$('#ld').value.trim(), kind:$('#lk').value, price_cents:pr, currency:'eur', file_path:fp, preview_path:pp, published:true}); if (r.error) throw r.error;
      DT.closeDlg(); items = null; DT.toast('Published in the Shop.'); shop();
    } catch (er) { b.disabled = false; b.textContent = 'Publish listing'; e(er.message || 'Upload failed.'); }
  };
}

/* ---------- wiring ---------- */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-acct]'); if (a) { e.preventDefault(); e.stopPropagation(); user ? me() : signIn(); return; }
  const b = e.target.closest('[data-bitem]'); if (b) { e.preventDefault(); e.stopPropagation(); item(b.dataset.bitem); }
}, true);
DT.store = {live:!!sb, refresh, signIn, me, plans, buyPlugin, shop, sell, user:() => user, plan:effPlan};
if (!sb) { if (st.plan !== 'core' || st.owned.length) { st.plan = 'core'; st.owned = []; DT.saveSettings(); } DT.renderPlan && DT.renderPlan(); renderMe(); }
else { renderMe(); refresh().then(() => { const v = $('#v-bottega'); if (v && !v.hidden) shop(); else trend(); }); }
})();
