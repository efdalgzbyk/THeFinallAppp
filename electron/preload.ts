import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  backendUrl: 'http://127.0.0.1:8765',
  openExternal: (url: string): Promise<boolean> =>
    ipcRenderer.invoke('finpulse:open-external', url),
  getBackendUrl: (): Promise<string> =>
    ipcRenderer.invoke('finpulse:backend-url'),
});
