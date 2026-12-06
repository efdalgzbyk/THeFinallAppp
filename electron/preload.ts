import { contextBridge, ipcRenderer } from 'electron';

export interface WidgetState {
  open: boolean;
  alwaysOnTop: boolean;
}

export interface FocusAssetPayload {
  symbol: string;
  display_symbol?: string;
  name?: string;
  category: string;
}

contextBridge.exposeInMainWorld('electronAPI', {
  backendUrl: 'http://127.0.0.1:8765',
  openExternal: (url: string): Promise<boolean> =>
    ipcRenderer.invoke('finpulse:open-external', url),
  getBackendUrl: (): Promise<string> =>
    ipcRenderer.invoke('finpulse:backend-url'),
  toggleWidget: (): Promise<WidgetState> =>
    ipcRenderer.invoke('finpulse:toggle-widget'),
  closeWidget: (): Promise<WidgetState> =>
    ipcRenderer.invoke('finpulse:close-widget'),
  getWidgetState: (): Promise<WidgetState> =>
    ipcRenderer.invoke('finpulse:widget-state'),
  setWidgetAlwaysOnTop: (flag: boolean): Promise<WidgetState> =>
    ipcRenderer.invoke('finpulse:widget-pin', flag),
  openMainWindow: (asset?: FocusAssetPayload): Promise<boolean> =>
    ipcRenderer.invoke('finpulse:open-main', asset),
  onFocusAsset: (callback: (asset: FocusAssetPayload) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, asset: FocusAssetPayload) => {
      callback(asset);
    };
    ipcRenderer.on('finpulse:focus-asset', listener);
    return () => ipcRenderer.removeListener('finpulse:focus-asset', listener);
  },
});
