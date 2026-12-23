const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isElectron: true,
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  connectYouTube: (input) => ipcRenderer.invoke('yt-connect', input),
  disconnectYouTube: () => ipcRenderer.invoke('yt-disconnect'),
  onYouTubeMessage: (cb) => {
    ipcRenderer.removeAllListeners('yt-chat-message');
    ipcRenderer.on('yt-chat-message', (_e, data) => cb(data));
  },
  onYouTubeStatus: (cb) => {
    ipcRenderer.removeAllListeners('yt-status');
    ipcRenderer.on('yt-status', (_e, data) => cb(data));
  }
});
