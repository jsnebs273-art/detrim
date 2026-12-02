const { contextBridge, ipcRenderer } = require('electron');
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : ''; };
contextBridge.exposeInMainWorld('detrimDesktop', {
  version: arg('detrim-version') || '1.0.0', packaged: arg('detrim-packaged') === '1', platform: process.platform,
  browse: {
    onDownload: cb => ipcRenderer.on('browse-dl', (e, d) => cb(d)),
    read: p => ipcRenderer.invoke('browse-read', p),
    clear: () => ipcRenderer.invoke('browse-clear')
  },
  // sign-in links coming back from the browser
  onDeepLink: cb => { ipcRenderer.on('deep-link', (e, u) => cb(u)); ipcRenderer.invoke('deep-link-pending').then(u => { if (u) cb(u); }); },
  // updates
  updates: {
    on: cb => ipcRenderer.on('upd', (e, d) => cb(d)),
    check: () => ipcRenderer.invoke('upd-check'),
    install: () => ipcRenderer.invoke('upd-install')
  }
});
