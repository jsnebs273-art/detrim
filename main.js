const { app, BrowserWindow, shell, session, ipcMain } = require('electron');
const path = require('path'), fs = require('fs');

// The built-in Browser tab: sites that must never be downloaded from (YouTube, and services that copy videos from YouTube, TikTok or Instagram)
const NO_DL = /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|youtube-nocookie\.com|tiktok\.com|tiktokcdn\.com|tiktokv\.com|cdninstagram\.com|instagram\.com|fbcdn\.net|y2mate\.[a-z]+|savefrom\.net|ssyoutube\.com|yt1s\.[a-z]+|ytmp3\.[a-z]+|loader\.to|9xbuddy\.[a-z]+|snaptik\.[a-z]+|ssstik\.io|savetik\.[a-z]+|snapinsta\.[a-z]+|cobalt\.tools|en\.savefrom\.net|ddownr\.com|clipconverter\.cc|keepvid\.[a-z]+)$/i;
const MEDIA = /\.(mp4|mov|m4v|webm|mkv|avi|mp3|wav|m4a|aac|ogg|flac|opus|png|jpe?g|webp|gif|bmp)$/i;
const host = u => { try { return new URL(u).hostname; } catch (e) { return ''; } };
let dlDir = null, mainWin = null, pendingLink = null, upd = null;

// detrim:// links bring sign-ins back from the browser (Google, email links)
const isLink = u => typeof u === 'string' && u.startsWith('detrim://');
function sendLink(u) {
  if (!isLink(u)) return; pendingLink = u;
  if (mainWin && !mainWin.isDestroyed()) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); if (!mainWin.webContents.isLoading()) { mainWin.webContents.send('deep-link', u); pendingLink = null; } }
}
if (process.defaultApp) { if (process.argv.length >= 2) app.setAsDefaultProtocolClient('detrim', process.execPath, [path.resolve(process.argv[1])]); }
else app.setAsDefaultProtocolClient('detrim');
app.on('open-url', (e, u) => { e.preventDefault(); sendLink(u); });
pendingLink = process.argv.find(isLink) || null;
ipcMain.handle('deep-link-pending', () => { const u = pendingLink; pendingLink = null; return u; });

function setupBrowse() {
  const ses = session.fromPartition('persist:browse');
  dlDir = path.join(app.getPath('userData'), 'Browser downloads'); fs.mkdirSync(dlDir, { recursive: true });
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'fullscreen'));
  ses.on('will-download', (e, item, wc) => {
    const id = Date.now() + Math.random(), name = item.getFilename(), page = wc && !wc.isDestroyed() ? wc.getURL() : '';
    const send = d => mainWin && !mainWin.isDestroyed() && mainWin.webContents.send('browse-dl', Object.assign({ id, name }, d));
    const chain = [item.getURL(), ...(item.getURLChain ? item.getURLChain() : []), page];
    if (chain.some(u => NO_DL.test(host(u)))) { item.cancel(); send({ state: 'blocked' }); return; }
    if (!MEDIA.test(name) && !/^(video|audio|image)\//.test(item.getMimeType())) { item.cancel(); send({ state: 'refused' }); return; }
    let file = path.join(dlDir, name.replace(/[\\/:*?"<>|]/g, '_')), n = 1; while (fs.existsSync(file)) file = path.join(dlDir, path.parse(name).name + ' (' + (n++) + ')' + path.extname(name));
    item.setSavePath(file); send({ state: 'start', total: item.getTotalBytes() });
    item.on('updated', () => send({ state: 'progress', received: item.getReceivedBytes(), total: item.getTotalBytes() }));
    item.once('done', (ev, st) => send(st === 'completed' ? { state: 'done', path: file, name: path.basename(file), mime: item.getMimeType() } : { state: 'failed' }));
  });
}
ipcMain.handle('browse-read', (e, p) => { const r = path.resolve(String(p)); if (!dlDir || !r.startsWith(dlDir + path.sep)) throw new Error('Not a DeTrim download'); return fs.readFileSync(r); });
ipcMain.handle('browse-clear', async () => { const ses = session.fromPartition('persist:browse'); await ses.clearStorageData(); await ses.clearCache(); return true; });

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700,
    backgroundColor: '#1b0f14', title: 'DeTrim', autoHideMenuBar: true,
    icon: path.join(__dirname, 'app', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false, webviewTag: true, additionalArguments: ['--detrim-version=' + app.getVersion(), '--detrim-packaged=' + (app.isPackaged ? 1 : 0)] }
  });
  mainWin.loadFile(path.join(__dirname, 'app', 'index.html'));
  // CI install test: DETRIM_SMOKE_OUT=<file> opens the app, checks it started, writes the result and quits
  if (process.env.DETRIM_SMOKE_OUT) mainWin.webContents.once('did-finish-load', () => setTimeout(async () => {
    let r; try { r = await mainWin.webContents.executeJavaScript("({ok: !!(window.DT && DT.ed && DT.tutor && DT.store && DT.browse && DT.updates), version: window.detrimDesktop && detrimDesktop.version, packaged: window.detrimDesktop && detrimDesktop.packaged, supabase: !!window.supabase, webgl2: !!document.createElement('canvas').getContext('webgl2'), effects: DT.data && DT.data.FX ? DT.data.FX.length : 0})"); }
    catch (e) { r = { ok: false, error: String(e) }; }
    r.platform = process.platform; r.arch = process.arch; r.appVersion = app.getVersion();
    fs.writeFileSync(process.env.DETRIM_SMOKE_OUT, JSON.stringify(r)); app.exit(0);
  }, 2500));
  // Links to websites open in the normal browser
  mainWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // the Browser tab's webview: no Node, no preload, own session, web pages only
  mainWin.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload; prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true; params.partition = 'persist:browse';
    if (!/^(https?:\/\/|about:blank$)/.test(params.src || '')) e.preventDefault();
  });
  mainWin.webContents.on('did-attach-webview', (e, wc) => {
    wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) wc.loadURL(url); return { action: 'deny' }; });
    wc.on('will-navigate', (ev, url) => { if (!/^https?:/.test(url)) ev.preventDefault(); });
  });
  // Exports: always ask where to save
  session.defaultSession.on('will-download', (e, item) => {
    item.setSaveDialogOptions({ title: 'Save from DeTrim', defaultPath: path.join(app.getPath('videos'), item.getFilename()) });
  });
}
app.setAppUserModelId('com.novyn.detrim');
// one window only: opening DeTrim again focuses the running app
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (e, argv) => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } sendLink((argv || []).find(isLink)); });
// room for very large projects and 3D models (they load on this computer, so the limit is its memory)
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192');
app.whenReady().then(() => {
  setupBrowse(); createWindow();
  if (!process.env.DETRIM_SMOKE_OUT) setupUpdates();
});
app.on('window-all-closed', () => app.quit());

// updates: installed builds check GitHub Releases, download in the background and tell the app, which shows the update bar
function sendUpd(d) { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('upd', d); }
const notes = i => typeof i.releaseNotes === 'string' ? i.releaseNotes : Array.isArray(i.releaseNotes) ? i.releaseNotes.map(n => n.note).join('\n') : '';
function setupUpdates() {
  if (!app.isPackaged) return;
  try { upd = require('electron-updater').autoUpdater; } catch (e) { return; }
  upd.autoDownload = true; upd.autoInstallOnAppQuit = true;
  upd.on('checking-for-update', () => sendUpd({ state: 'checking' }));
  upd.on('update-available', i => sendUpd({ state: 'available', version: i.version, notes: notes(i) }));
  upd.on('update-not-available', i => sendUpd({ state: 'none', version: i.version }));
  upd.on('download-progress', p => sendUpd({ state: 'progress', percent: p.percent, bps: p.bytesPerSecond }));
  upd.on('update-downloaded', i => sendUpd({ state: 'ready', version: i.version, notes: notes(i) }));
  upd.on('error', e => sendUpd({ state: 'error', message: String((e && e.message) || e).slice(0, 300) }));
  setTimeout(() => upd.checkForUpdates().catch(() => {}), 5000);
  setInterval(() => upd.checkForUpdates().catch(() => {}), 4 * 3600e3);
}
ipcMain.handle('upd-check', async () => { if (!upd) return { state: 'dev' }; try { await upd.checkForUpdates(); return { state: 'checking' }; } catch (e) { return { state: 'error', message: e.message }; } });
ipcMain.handle('upd-install', () => { if (upd) setImmediate(() => upd.quitAndInstall(false, true)); return !!upd; });
