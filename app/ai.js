/* DeTrim AI: providers, tool-calling loop, MCP servers, settings screen */
(() => {
const DT = window.DT, st = DT.st, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const desktop = !!window.detrimDesktop;
st.ai = Object.assign({provider:'', keys:{}, models:{}, mcp:[]}, st.ai || {}); if (st.ai.provider === 'ollama') st.ai.provider = ''; delete st.ai.ollama;

const PROV = [
  {id:'claude', n:'Claude in DeTrim', d:'Uses your Claude account. No key to paste. Works in this web version.', web:true},
  {id:'gemini', n:'Google Gemini', d:'Free tier with Gemini Flash. Key from Google AI Studio, no card needed.', free:1, get:'https://aistudio.google.com/apikey', key:'AIza…', model:'gemini-2.5-flash', fmt:'openai', base:'https://generativelanguage.googleapis.com/v1beta/openai'},
  {id:'groq', n:'Groq', d:'Free tier and the fastest answers. No card needed.', free:1, get:'https://console.groq.com/keys', key:'gsk_…', model:'openai/gpt-oss-120b', fmt:'openai', base:'https://api.groq.com/openai/v1'},
  {id:'openrouter', n:'OpenRouter', d:'One key, many free models (the ones ending in :free).', free:1, get:'https://openrouter.ai/keys', key:'sk-or-…', model:'meta-llama/llama-3.3-70b-instruct:free', fmt:'openai', base:'https://openrouter.ai/api/v1'},
  {id:'mistral', n:'Mistral', d:'Free experiment plan for Mistral models.', free:1, get:'https://console.mistral.ai/api-keys', key:'Mistral key', model:'mistral-small-latest', fmt:'openai', base:'https://api.mistral.ai/v1'},
  {id:'cerebras', n:'Cerebras', d:'Free tier with a big daily limit.', free:1, get:'https://cloud.cerebras.ai', key:'csk-…', model:'gpt-oss-120b', fmt:'openai', base:'https://api.cerebras.ai/v1'},
  {id:'github', n:'GitHub Models', d:'Free with any GitHub account. Use a personal access token.', free:1, get:'https://github.com/settings/tokens', key:'github_pat_…', model:'openai/gpt-4.1-mini', fmt:'openai', base:'https://models.github.ai/inference'},
  {id:'anthropic', n:'Anthropic API', d:'Your own Claude API key (paid).', get:'https://console.anthropic.com/settings/keys', key:'sk-ant-…', model:'claude-sonnet-5-5', fmt:'anthropic', base:'https://api.anthropic.com/v1'},
  {id:'openai', n:'OpenAI', d:'Your own OpenAI key (paid).', get:'https://platform.openai.com/api-keys', key:'sk-…', model:'gpt-5', fmt:'openai', base:'https://api.openai.com/v1'}
];
let sampleFn;
const sampleReady = (async () => { try { if (window.claude && claude.use) sampleFn = await claude.use('sample'); } catch (e) { sampleFn = null; } return sampleFn; })();
const usable = p => p.id === 'claude' ? !!sampleFn : desktop && !!st.ai.keys[p.id];
function current() {
  let p = PROV.find(x => x.id === st.ai.provider);
  if (!p || !usable(p)) p = PROV.find(usable) || null;
  return p;
}
const modelOf = p => (st.ai.models[p.id] || '').trim() || p.model;
const baseOf = p => p.base;

/* ---------- MCP servers (Streamable HTTP) ---------- */
const mcpLive = new Map();
async function mcpConnect(s) {
  const h = {'content-type':'application/json', accept:'application/json, text/event-stream'}; if (s.token) h.authorization = 'Bearer ' + s.token;
  let sid = null, id = 1;
  async function rpc(method, params, notify) {
    const body = {jsonrpc:'2.0', method, params}; if (!notify) body.id = id++;
    const r = await fetch(s.url, {method:'POST', headers:Object.assign({}, h, sid ? {'mcp-session-id':sid} : {}), body:JSON.stringify(body)});
    if (!sid) sid = r.headers.get('mcp-session-id'); if (notify) return null;
    if (!r.ok) throw new Error('Server answered ' + r.status);
    const ct = r.headers.get('content-type') || ''; let j;
    if (ct.includes('text/event-stream')) { const t = await r.text(); j = t.split('\n').filter(l => l.startsWith('data:')).map(l => { try { return JSON.parse(l.slice(5).trim()); } catch (e) { return null; } }).find(x => x && x.id === body.id); }
    else j = await r.json();
    if (!j) throw new Error('No answer from the server'); if (j.error) throw new Error(j.error.message || 'Server error'); return j.result;
  }
  await rpc('initialize', {protocolVersion:'2025-06-18', capabilities:{}, clientInfo:{name:'DeTrim', version:'0.6'}});
  await rpc('notifications/initialized', {}, true);
  const res = await rpc('tools/list', {});
  const tools = (res && res.tools) || [];
  return {tools, call:(name, args) => rpc('tools/call', {name, arguments:args || {}})};
}
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20) || 'server';
async function mcpTools() {
  if (!desktop) return [];
  const out = [];
  for (const s of st.ai.mcp.filter(x => x.on !== false && x.url)) {
    try {
      let c = mcpLive.get(s.url); if (!c) { c = await mcpConnect(s); mcpLive.set(s.url, c); }
      c.tools.slice(0, 20).forEach(t => out.push({name:('mcp_' + slug(s.name) + '_' + t.name).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64), description:(`[${s.name}] ` + (t.description || t.name)).slice(0, 1000), inputSchema:t.inputSchema && t.inputSchema.type === 'object' ? t.inputSchema : {type:'object', properties:{}},
        execute:async a => { const r = await c.call(t.name, a); const txt = (r && r.content || []).map(p => p.type === 'text' ? p.text : '[' + p.type + ']').join('\n'); if (r && r.isError) throw new Error(txt || 'Tool failed'); return txt.slice(0, 8000) || 'Done.'; }}));
    } catch (e) { mcpLive.delete(s.url); }
  }
  return out;
}

/* ---------- the tool-calling loop ---------- */
const errCopy = {not_granted:'Claude was not allowed for this page. Allow it when asked, or pick another AI in Settings.', sampling_disabled:'Claude is not available on this account.', rate_limited:'Claude is busy or you hit your usage limit. Try again in a bit.', session_expired:'Sign in to Claude again, then retry.', tools_unavailable:'This view cannot let Claude use editing tools.', refused:'Claude declined that request. Try asking differently.', prompt_too_large:'The project is too big to send in one go. Try a smaller request.'};
const b64 = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
async function run({system, turns, tools, images, onText, onTool, signal}) {
  await sampleReady;
  const p = current(); if (!p) throw new Error(desktop ? 'Add an AI key in Settings, AI first.' : 'AI is not available in this view.');
  tools = tools || []; const extra = tools.length ? await mcpTools() : [], all = tools.concat(extra);
  const exec = async (name, input) => { const t = all.find(x => x.name === name); if (!t) throw new Error('Unknown tool ' + name); onTool && onTool(name, input, 'start'); try { const r = await t.execute(input || {}); onTool && onTool(name, input, 'done', r); return r; } catch (e) { onTool && onTool(name, input, 'error', e.message); throw e; } };
  if (p.id === 'claude') {
    let lim = null; try { lim = await sampleFn.limits(); } catch (e) {}
    const max = lim && lim.tools ? lim.tools.maxCount : all.length;
    const input = [{role:'user', content:system}, ...turns];
    try {
      const o = {signal, onText:({text}) => onText && onText(text), tools:all.slice(0, max).map(t => ({name:t.name, description:t.description, inputSchema:t.inputSchema, execute:a => exec(t.name, a)}))};
      if (!o.tools.length) delete o.tools;
      if (images && images.length && lim && lim.images) o.images = images.slice(0, lim.images.maxCount);
      const r = await sampleFn(input, o);
      return r.text;
    } catch (e) { if (e && e.code) { const m = errCopy[e.code] || (e.code === 'cancelled' ? 'Stopped.' : 'Claude could not finish: ' + (e.message || e.code)); const err = new Error(m); err.code = e.code; err.partial = e.text; throw err; } throw e; }
  }
  const model = modelOf(p), key = st.ai.keys[p.id] || '';
  let text = '';
  const show = s => { text += (text ? '\n\n' : '') + s; onText && onText(text); };
  const imgs = images && images.length && !p.local ? await Promise.all(images.map(b64)) : [];
  if (p.fmt === 'anthropic') {
    const msgs = turns.map(t => ({role:t.role, content:t.content}));
    if (imgs.length) { const last = msgs[msgs.length - 1]; last.content = imgs.map(d => ({type:'image', source:{type:'base64', media_type:'image/jpeg', data:d}})).concat([{type:'text', text:last.content}]); }
    for (let round = 0; round < 16; round++) {
      const r = await fetch(p.base + '/messages', {method:'POST', signal, headers:{'content-type':'application/json', 'x-api-key':key, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true'},
        body:JSON.stringify(Object.assign({model, max_tokens:4096, system, messages:msgs}, all.length ? {tools:all.map(t => ({name:t.name, description:t.description, input_schema:t.inputSchema || {type:'object', properties:{}}}))} : {}))});
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || 'Anthropic answered ' + r.status);
      const blocks = j.content || []; const said = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n').trim(); if (said) show(said);
      const uses = blocks.filter(b => b.type === 'tool_use'); if (!uses.length || j.stop_reason !== 'tool_use') return text;
      msgs.push({role:'assistant', content:blocks}); const results = [];
      for (const u of uses) { let out, isErr = false; try { out = await exec(u.name, u.input); } catch (e) { out = 'Error: ' + e.message; isErr = true; } results.push({type:'tool_result', tool_use_id:u.id, content:typeof out === 'string' ? out : JSON.stringify(out), is_error:isErr}); }
      msgs.push({role:'user', content:results});
    }
    return text;
  }
  const msgs = [{role:'system', content:system}, ...turns.map(t => ({role:t.role, content:t.content}))];
  if (imgs.length) { const last = msgs[msgs.length - 1]; last.content = [{type:'text', text:last.content}].concat(imgs.map(d => ({type:'image_url', image_url:{url:'data:image/jpeg;base64,' + d}}))); }
  const headers = {'content-type':'application/json'}; if (key) headers.authorization = 'Bearer ' + key; if (p.id === 'openrouter') { headers['HTTP-Referer'] = 'https://detrim.app'; headers['X-Title'] = 'DeTrim'; }
  for (let round = 0; round < 16; round++) {
    const r = await fetch(baseOf(p) + '/chat/completions', {method:'POST', signal, headers, body:JSON.stringify(Object.assign({model, messages:msgs}, all.length ? {tools:all.map(t => ({type:'function', function:{name:t.name, description:t.description, parameters:t.inputSchema || {type:'object', properties:{}}}}))} : {}))});
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && (j.error.message || j.error)) || p.n + ' answered ' + r.status);
    const m = j.choices && j.choices[0] && j.choices[0].message; if (!m) throw new Error('Empty answer from ' + p.n);
    if (m.content) show(String(m.content).trim());
    const calls = m.tool_calls || []; if (!calls.length) return text;
    msgs.push({role:'assistant', content:m.content || '', tool_calls:calls});
    for (const c of calls) { let a = {}; try { a = typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : c.function.arguments || {}; } catch (e) {} let out; try { out = await exec(c.function.name, a); } catch (e) { out = 'Error: ' + e.message; } msgs.push({role:'tool', tool_call_id:c.id, content:typeof out === 'string' ? out : JSON.stringify(out)}); }
  }
  return text;
}

/* ---------- settings screen ---------- */
function render() {
  const el = $('#aiSettings'); if (!el) return; const cur = current();
  el.innerHTML = `<p class="note">The DeTrim assistant answers questions: how to do something in DeTrim, which effects make a style, how pros edit. Pick where its answers come from. The free ones only need a free key.</p>
    <div class="aiprov">${PROV.map(p => { const can = p.id === 'claude' ? !!sampleFn : desktop; const on = cur && cur.id === p.id;
    return `<div class="panel aip${on ? ' on' : ''}${can ? '' : ' off'}"><label class="aiph"><input type="radio" name="aiprov" value="${p.id}" ${on ? 'checked' : ''} ${can ? '' : 'disabled'}><span><b>${p.n}${p.free ? ' <span class="tag free">Free</span>' : ''}</b><small>${p.d}</small></span>${on ? '<span class="tag p">In use</span>' : ''}</label>
      ${p.id === 'claude' ? (can ? '' : `<p class="k">${desktop ? 'Only in the web version on claude.ai. In the desktop app, pick a free model below.' : 'Not available in this view.'}</p>`)
      : !desktop ? '<p class="k">Desktop app only: the web version cannot reach outside servers.</p>'
      : `<div class="aif"><input class="inp" type="password" data-aikey="${p.id}" value="${esc(st.ai.keys[p.id] || '')}" placeholder="${p.key}" autocomplete="off" aria-label="${p.n} key"><input class="inp" data-aimodel="${p.id}" value="${esc(st.ai.models[p.id] || '')}" placeholder="Model: ${p.model}" aria-label="${p.n} model"><a class="btn xs" href="${p.get}" target="_blank" rel="noopener">Get a ${p.free ? 'free ' : ''}key</a></div>`}
    </div>`; }).join('')}</div>
    <p class="note">${desktop ? 'Keys are saved only on this PC.' : 'In this web version the assistant runs on Claude.'}</p>`;
}
function bind() {
  const el = $('#aiSettings'); if (!el) return;
  el.addEventListener('change', e => { const t = e.target;
    if (t.name === 'aiprov') { st.ai.provider = t.value; DT.saveSettings(); render(); DT.toast('AI set to ' + PROV.find(p => p.id === t.value).n + '.'); }
    if (t.dataset.aikey) { st.ai.keys[t.dataset.aikey] = t.value.trim(); if (t.value.trim()) st.ai.provider = t.dataset.aikey; DT.saveSettings(); render(); }
    if (t.dataset.aimodel) { st.ai.models[t.dataset.aimodel] = t.value.trim(); DT.saveSettings(); }
    if (t.dataset.mcpon) { st.ai.mcp[+t.dataset.mcpon].on = t.checked; DT.saveSettings(); }
  });
  el.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'mcpAdd') { const n = $('#mcpName').value.trim(), u = $('#mcpUrl').value.trim(); if (!/^https?:\/\//.test(u)) { DT.toast('Paste the server address, starting with https://'); return; } st.ai.mcp.push({name:n || new URL(u).hostname, url:u, token:$('#mcpTok').value.trim(), on:true}); DT.saveSettings(); render(); DT.toast('Server added. Press Test to check it.'); }
    if (b.dataset.mcpdel) { const s = st.ai.mcp.splice(+b.dataset.mcpdel, 1)[0]; if (s) mcpLive.delete(s.url); DT.saveSettings(); render(); }
    if (b.dataset.mcptest) { const i = +b.dataset.mcptest, s = st.ai.mcp[i], out = $('#mcps' + i); out.textContent = 'Connecting…'; try { const c = await mcpConnect(s); mcpLive.set(s.url, c); out.textContent = c.tools.length + ' tools ready'; } catch (err) { out.textContent = 'Could not connect: ' + err.message; } }
  });
}
sampleReady.then(() => { render(); DT.ed && DT.ed.refreshLib && DT.ed.refreshLib(); });
render(); bind();
DT.ai = {run, current, render, providers:PROV, ready:sampleReady, desktop};
})();
