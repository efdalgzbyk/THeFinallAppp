import { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, shell, Tray } from 'electron';
import { ChildProcess, execFile, spawn } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';

const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = Number(process.env.FINPULSE_PORT || 8765);
const BACKEND_URL = `http://${BACKEND_HOST}:${BACKEND_PORT}`;
const DEV_SERVER_URL = 'http://127.0.0.1:5173';

let mainWindow: BrowserWindow | null = null;
let widgetWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let backendProcess: ChildProcess | null = null;
let isQuitting = false;
let widgetAlwaysOnTop = true;

interface WidgetBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

function getWidgetBoundsFile(): string {
  return path.join(app.getPath('userData'), 'widget-bounds.json');
}

function loadWidgetBounds(): WidgetBounds {
  try {
    const raw = fs.readFileSync(getWidgetBoundsFile(), 'utf-8');
    const parsed = JSON.parse(raw);
    if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
      return parsed;
    }
  } catch {
    /* default bounds */
  }
  const { workArea } = screen.getPrimaryDisplay();
  const width = 356;
  const height = 470;
  return {
    x: Math.max(workArea.x + 16, workArea.x + workArea.width - width - 20),
    y: Math.max(workArea.y + 16, workArea.y + workArea.height - height - 20),
    width,
    height,
  };
}

function saveWidgetBounds(): void {
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  try {
    const bounds = widgetWindow.getBounds();
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getWidgetBoundsFile(), JSON.stringify(bounds), 'utf-8');
  } catch {
    /* ignore */
  }
}

function getAssetIconPath(): string {
  const isWin = process.platform === 'win32';
  const candidates = app.isPackaged
    ? isWin
      ? [
          path.join(process.resourcesPath, 'icon.ico'),
          path.join(process.resourcesPath, 'icon.png'),
        ]
      : [
          path.join(process.resourcesPath, 'icon.png'),
          path.join(process.resourcesPath, 'icon.ico'),
        ]
    : isWin
    ? [
        path.resolve(__dirname, '..', 'build', 'icon.ico'),
        path.resolve(__dirname, '..', 'build', 'icon.png'),
      ]
    : [
        path.resolve(__dirname, '..', 'build', 'icon.png'),
        path.resolve(__dirname, '..', 'build', 'icon.ico'),
      ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return '';
}

function getBackendDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'backend');
  }
  return path.resolve(__dirname, '..', 'backend');
}

function checkBackendHealth(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`${BACKEND_URL}/api/health`, { timeout: 1200 }, (res) => {
      resolve(res.statusCode === 200);
      res.resume();
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForBackend(timeoutMs = 18000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkBackendHealth()) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

function resolveBackendCommand(): { cmd: string; args: string[]; cwd: string } {
  // 1. Packaged standalone PyInstaller executable (works with zero Python installed!)
  if (app.isPackaged) {
    const bundledExe = path.join(process.resourcesPath, 'backend-bin', 'finpulse-backend.exe');
    if (fs.existsSync(bundledExe)) {
      return {
        cmd: bundledExe,
        args: ['--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
        cwd: path.dirname(bundledExe),
      };
    }
  }

  // 2. Development mode: project venv Python -> system Python
  const backendDir = getBackendDir();
  const isWin = process.platform === 'win32';
  const candidates = isWin
    ? [
        path.join(backendDir, '.venv', 'Scripts', 'python.exe'),
        path.resolve(backendDir, '..', '.venv', 'Scripts', 'python.exe'),
      ]
    : [
        path.join(backendDir, '.venv', 'bin', 'python'),
        path.resolve(backendDir, '..', '.venv', 'bin', 'python'),
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return {
        cmd: candidate,
        args: ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
        cwd: backendDir,
      };
    }
  }

  if (process.env.FINPULSE_PYTHON) {
    return {
      cmd: process.env.FINPULSE_PYTHON,
      args: ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
      cwd: backendDir,
    };
  }

  return {
    cmd: isWin ? 'python' : 'python3',
    args: ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
    cwd: backendDir,
  };
}

async function startBackend(): Promise<void> {
  if (await checkBackendHealth()) {
    console.log('[FinPulse] Backend already running at', BACKEND_URL);
    return;
  }

  const backendDir = getBackendDir();
  const dataDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(backendDir, 'data');

  fs.mkdirSync(dataDir, { recursive: true });

  const { cmd, args, cwd } = resolveBackendCommand();
  console.log(`[FinPulse] Starting backend: ${cmd} ${args.join(' ')}`);

  backendProcess = spawn(cmd, args, {
    cwd,
    env: {
      ...process.env,
      PYTHONUNBUFFERED: '1',
      FINPULSE_DATA_DIR: dataDir,
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  backendProcess.stdout?.on('data', (chunk) => {
    console.log(`[Backend] ${chunk.toString().trim()}`);
  });

  backendProcess.stderr?.on('data', (chunk) => {
    console.error(`[Backend] ${chunk.toString().trim()}`);
  });

  backendProcess.on('exit', (code, signal) => {
    console.log(`[FinPulse] Backend exited (code=${code}, signal=${signal})`);
    backendProcess = null;
  });

  const healthy = await waitForBackend(18000);
  if (!healthy) {
    console.warn('[FinPulse] Backend did not report healthy within timeout; UI will retry automatically.');
  }
}

function stopBackend(): void {
  if (!backendProcess || !backendProcess.pid) return;
  const pid = backendProcess.pid;
  console.log(`[FinPulse] Stopping backend (PID ${pid})...`);
  try {
    if (process.platform === 'win32') {
      execFile('taskkill', ['/pid', String(pid), '/T', '/F'], () => {
        /* ignore cleanup errors */
      });
    } else {
      backendProcess.kill('SIGTERM');
    }
  } catch (err) {
    console.error('[FinPulse] Failed to kill backend:', err);
  } finally {
    backendProcess = null;
  }
}

function createWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  const iconPath = getAssetIconPath();
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#090D16',
    title: 'FinPulse — Kişisel Finans & Portföy',
    icon: iconPath || undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (!app.isPackaged) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    updateTrayMenu();
  });

  updateTrayMenu();
}

function createWidgetWindow(): void {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.show();
    widgetWindow.focus();
    updateTrayMenu();
    return;
  }

  const bounds = loadWidgetBounds();
  const iconPath = getAssetIconPath();

  widgetWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 300,
    minHeight: 280,
    maxWidth: 480,
    maxHeight: 760,
    frame: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: widgetAlwaysOnTop,
    skipTaskbar: true,
    backgroundColor: '#090D16',
    title: 'FinPulse Widget',
    icon: iconPath || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (!app.isPackaged) {
    widgetWindow.loadURL(`${DEV_SERVER_URL}/#widget`);
  } else {
    widgetWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      hash: 'widget',
    });
  }

  widgetWindow.on('moved', saveWidgetBounds);
  widgetWindow.on('resized', saveWidgetBounds);
  widgetWindow.on('closed', () => {
    widgetWindow = null;
    updateTrayMenu();
    if (!mainWindow && !isQuitting) {
      app.quit();
    }
  });

  updateTrayMenu();
}

function toggleWidgetWindow(): boolean {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    saveWidgetBounds();
    widgetWindow.close();
    return false;
  }
  createWidgetWindow();
  return true;
}

function updateTrayMenu(): void {
  if (!tray) return;
  const widgetOpen = Boolean(widgetWindow && !widgetWindow.isDestroyed());
  const menu = Menu.buildFromTemplate([
    {
      label: 'FinPulse Ana Pencereyi Aç',
      click: () => createWindow(),
    },
    {
      label: widgetOpen ? "Masaüstü Widget'ı Kapat" : "Masaüstü Widget'ı Aç",
      click: () => toggleWidgetWindow(),
    },
    {
      label: 'Widget Her Zaman Üstte',
      type: 'checkbox',
      checked: widgetAlwaysOnTop,
      click: (item) => {
        widgetAlwaysOnTop = item.checked;
        if (widgetWindow && !widgetWindow.isDestroyed()) {
          widgetWindow.setAlwaysOnTop(widgetAlwaysOnTop);
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Çıkış',
      click: () => {
        isQuitting = true;
        stopBackend();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  const iconPath = getAssetIconPath();
  if (!iconPath) return;
  try {
    const img = iconPath.endsWith('.ico')
      ? nativeImage.createFromPath(iconPath)
      : nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('FinPulse — Kişisel Finans & Portföy');
    tray.on('click', () => createWindow());
    updateTrayMenu();
  } catch (err) {
    console.warn('[FinPulse] Tray initialization skipped:', err);
  }
}

// ---- IPC Handlers ----

ipcMain.handle('finpulse:open-external', async (_event, url: string) => {
  if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('finpulse:backend-url', () => BACKEND_URL);

ipcMain.handle('finpulse:toggle-widget', () => {
  const open = toggleWidgetWindow();
  return { open, alwaysOnTop: widgetAlwaysOnTop };
});

ipcMain.handle('finpulse:close-widget', () => {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    saveWidgetBounds();
    widgetWindow.close();
  }
  return { open: false, alwaysOnTop: widgetAlwaysOnTop };
});

ipcMain.handle('finpulse:widget-state', () => ({
  open: Boolean(widgetWindow && !widgetWindow.isDestroyed()),
  alwaysOnTop: widgetAlwaysOnTop,
}));

ipcMain.handle('finpulse:widget-pin', (_event, flag: boolean) => {
  widgetAlwaysOnTop = Boolean(flag);
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.setAlwaysOnTop(widgetAlwaysOnTop);
  }
  updateTrayMenu();
  return { open: Boolean(widgetWindow && !widgetWindow.isDestroyed()), alwaysOnTop: widgetAlwaysOnTop };
});

ipcMain.handle('finpulse:open-main', (_event, asset?: { symbol: string; display_symbol?: string; name?: string; category: string }) => {
  createWindow();
  if (asset && mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.webContents.isLoading()) {
      mainWindow.webContents.once('did-finish-load', () => {
        mainWindow?.webContents.send('finpulse:focus-asset', asset);
      });
    } else {
      mainWindow.webContents.send('finpulse:focus-asset', asset);
    }
  }
  return true;
});

// Single instance lock so clicking the .exe twice focuses the existing window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    createWindow();
  });

  app.whenReady().then(() => {
    // Start backend in parallel — do NOT block window creation!
    void startBackend();
    createTray();

    if (process.argv.includes('--widget')) {
      createWidgetWindow();
    } else {
      createWindow();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  saveWidgetBounds();
  stopBackend();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (!isQuitting) {
      stopBackend();
    }
    app.quit();
  }
});
