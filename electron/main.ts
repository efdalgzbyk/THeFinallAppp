import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { ChildProcess, spawn, execFile } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';

const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = Number(process.env.FINPULSE_PORT || 8765);
const BACKEND_URL = `http://${BACKEND_HOST}:${BACKEND_PORT}`;
const DEV_SERVER_URL = 'http://127.0.0.1:5173';

let mainWindow: BrowserWindow | null = null;
let backendProcess: ChildProcess | null = null;
let isQuitting = false;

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

async function waitForBackend(timeoutMs = 15000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkBackendHealth()) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

function resolvePythonCommand(backendDir: string): { cmd: string; args: string[] } {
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
      };
    }
  }

  // Fallback to uv if available in PATH, or system python
  if (process.env.FINPULSE_PYTHON) {
    return {
      cmd: process.env.FINPULSE_PYTHON,
      args: ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
    };
  }

  return {
    cmd: isWin ? 'python' : 'python3',
    args: ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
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

  const { cmd, args } = resolvePythonCommand(backendDir);
  console.log(`[FinPulse] Starting Python backend: ${cmd} ${args.join(' ')}`);

  backendProcess = spawn(cmd, args, {
    cwd: backendDir,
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

  const healthy = await waitForBackend(12000);
  if (!healthy) {
    console.warn('[FinPulse] Backend did not report healthy within timeout; UI will retry automatically.');
  }
}

function stopBackend(): void {
  if (!backendProcess || !backendProcess.pid) return;
  const pid = backendProcess.pid;
  console.log(`[FinPulse] Stopping Python backend (PID ${pid})...`);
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
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#090D16',
    title: 'FinPulse — Kişisel Finans & Portföy',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Prevent external links from navigating inside the app window
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const isDev = !app.isPackaged;
  if (isDev) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('finpulse:open-external', async (_event, url: string) => {
  if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('finpulse:backend-url', () => BACKEND_URL);

app.whenReady().then(async () => {
  await startBackend();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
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
