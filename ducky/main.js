'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  screen,
  ipcMain,
  session,
  desktopCapturer,
  powerMonitor,
  shell
} = require('electron');

const KEY_UPDATE_FILES = [
  'package.json',
  'main.js',
  'preload.js',
  'index.html',
  'scene.js',
  'duck.js',
  'mouse.js',
  'mouse-scene.js',
  'mouse-world.js',
  'music.js',
  'pond.js',
  'game.html',
  'game.js',
  'chip.js'
];

const UPDATE_EXTENSIONS = new Set(['.js', '.html', '.json', '.png', '.ico']);

function parseVersion(ver) {
  if (typeof ver !== 'string') return [0, 0, 0];
  const parts = ver.trim().replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareVersions(a, b) {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (va[i] > vb[i]) return 1;
    if (va[i] < vb[i]) return -1;
  }
  return 0;
}

function start(bootCtx) {
  const appRoot = (bootCtx && bootCtx.appRoot) || __dirname;
  const builtInRoot = (bootCtx && bootCtx.builtInRoot) || __dirname;
  const appVersion = (bootCtx && bootCtx.version) || '1.0.0';
  const appName = (bootCtx && bootCtx.appName) || 'ducky';

  // Command-line switches useful for testing & verification
  const argv = process.argv.slice(1);
  const isPreviewMode = argv.includes('--preview');
  const openGameImmediately = argv.includes('--game');
  const forceDemoMode = argv.includes('--demo');

  // Single instance lock (skip in explicit isolated test mode)
  if (!argv.includes('--allow-second-instance')) {
    const gotLock = app.requestSingleInstanceLock();
    if (!gotLock) {
      app.quit();
      return;
    }
  }

  app.setAppUserModelId('com.ducky.app');

  const userDataDir = app.getPath('userData');
  const settingsPath = path.join(userDataDir, 'settings.json');
  const cpuLogPath = path.join(userDataDir, 'cpu-log.txt');
  const appLogPath = path.join(userDataDir, 'ducky.log');

  const defaultSettings = {
    mode: 'duck', // 'duck' (Duck Pond) | 'mouse' (Mouse House)
    danceToMusic: true,
    demoDance: false,
    duckCount: 10,
    pufferDuck: true,
    theme: 'tropical', // 'tropical' | 'winter' | 'night' (Duck Pond themes)
    mouseTheme: 'day', // 'day' | 'disco' (Mouse House themes)
    batterySaver: 'on-battery', // 'on-battery' | 'always' | 'never'
    wallpaperPreference: 'auto', // 'auto' (Behind icons) | 'fallback' (Bottom window)
    startAtLogin: false,
    bestScore: 0
  };

  let settings = { ...defaultSettings };
  let pondWin = null;
  let gameWin = null;
  let tray = null;

  let musicStatus = 'quiet'; // 'listening' | 'quiet' | 'off' | 'no-permission'
  let wallpaperMethod = isPreviewMode ? 'Preview Window' : 'Attaching...';
  let isSleeping = false;
  let isOnBattery = false;
  let isGameRunning = false;

  // Watchdog state
  let lastHeartbeatTime = Date.now();
  let lastDrawFrameCount = -1;
  let lastDrawAdvanceTime = Date.now();
  let latestPondStats = { mode: 'calm', fps: 0, frameCount: 0, move: '' };

  // Cursor polling state
  let lastCursorX = -99999;
  let lastCursorY = -99999;
  let cursorTimer = null;
  let watchdogTimer = null;
  let cpuLogTimer = null;
  let updateTimer = null;

  function logLine(msg) {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    try {
      fs.appendFileSync(appLogPath, line, 'utf8');
    } catch {
      // ignore
    }
  }

  function loadSettings() {
    try {
      if (fs.existsSync(settingsPath)) {
        const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
        settings = { ...defaultSettings, ...parsed };
      }
    } catch {
      settings = { ...defaultSettings };
    }
    if (forceDemoMode) {
      settings.demoDance = true;
    }
  }

  function saveSettings() {
    try {
      fs.mkdirSync(userDataDir, { recursive: true });
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
    } catch (err) {
      logLine(`Failed to save settings: ${err.message}`);
    }
  }

  function getIconPath(filename) {
    const p1 = path.join(appRoot, filename);
    if (fs.existsSync(p1)) return p1;
    const p2 = path.join(builtInRoot, filename);
    if (fs.existsSync(p2)) return p2;
    return p1;
  }

  function getPrimaryBounds() {
    const display = screen.getPrimaryDisplay();
    return {
      bounds: display.bounds,
      scaleFactor: display.scaleFactor || 1
    };
  }

  // Extract 32/64-bit native HWND integer from Electron Buffer
  function getNativeHwndString(win) {
    const buf = win.getNativeWindowHandle();
    if (buf.length >= 8) {
      return buf.readBigInt64LE(0).toString();
    }
    return String(buf.readInt32LE(0));
  }

  // Attach BrowserWindow behind desktop icons using WorkerW / Win11 24H2+ Progman Z-order
  // via PowerShell + Add-Type calling user32.dll (no native modules needed).
  function attachToWorkerW(win, callback) {
    if (process.platform !== 'win32' || isPreviewMode) {
      callback(false, isPreviewMode ? 'Preview Window' : 'Non-Windows');
      return;
    }

    if (settings.wallpaperPreference === 'fallback') {
      callback(false, 'Fallback (bottom-most window)');
      return;
    }

    const hwndStr = getNativeHwndString(win);
    const { bounds, scaleFactor } = getPrimaryBounds();
    const physW = Math.round(bounds.width * scaleFactor);
    const physH = Math.round(bounds.height * scaleFactor);

    const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class DuckyWallpaper2 {
    public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr FindWindowEx(IntPtr parentHandle, IntPtr childAfter, string className, string windowTitle);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
    public static extern IntPtr SendMessageTimeout(
        IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam,
        uint fuFlags, uint uTimeout, out IntPtr lpdwResult);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetWindowPos(
        IntPtr hWnd, IntPtr hWndInsertAfter,
        int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

    public static string Attach(long targetHwndLong, int width, int height) {
        IntPtr target = new IntPtr(targetHwndLong);
        if (!IsWindow(target)) return "FAIL:INVALID_TARGET";

        IntPtr progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) return "FAIL:NO_PROGMAN";

        IntPtr result = IntPtr.Zero;
        // Spawn WorkerW behind desktop icons
        SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0x1), 0x0000, 1000, out result);
        SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0x0000, 1000, out result);

        const int GWL_EXSTYLE = -20;
        const int WS_EX_LAYERED = 0x00080000;
        const int WS_EX_TOOLWINDOW = 0x00000080;
        const int WS_EX_NOACTIVATE = 0x08000000;
        const uint LWA_ALPHA = 0x00000002;
        const uint SWP_NOZORDER = 0x0004;
        const uint SWP_NOACTIVATE = 0x0010;
        const uint SWP_SHOWWINDOW = 0x0040;

        // Check Case 1: Classic Win10 / Win11 <= 23H2 (SHELLDLL_DefView inside a top-level WorkerW)
        IntPtr topWorkerW = IntPtr.Zero;
        IntPtr defViewHost = IntPtr.Zero;
        EnumWindows(delegate(IntPtr tophandle, IntPtr lParam) {
            IntPtr p = FindWindowEx(tophandle, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (p != IntPtr.Zero) {
                defViewHost = tophandle;
                if (tophandle != progman) {
                    topWorkerW = FindWindowEx(IntPtr.Zero, tophandle, "WorkerW", null);
                }
            }
            return true;
        }, IntPtr.Zero);

        if (topWorkerW != IntPtr.Zero && IsWindow(topWorkerW)) {
            int ex = GetWindowLong(target, GWL_EXSTYLE);
            SetWindowLong(target, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE);
            SetParent(target, topWorkerW);
            SetWindowPos(target, IntPtr.Zero, 0, 0, width, height, SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
            return "OK:WORKERW progman=" + progman + " topWorkerW=" + topWorkerW;
        }

        // Check Case 2: Windows 11 24H2 / 25H2+ Raised Desktop!
        // SHELLDLL_DefView is a direct child of Progman, and WorkerW is a child behind it.
        // Parent directly to Progman with WS_EX_LAYERED and place right BELOW SHELLDLL_DefView!
        IntPtr defView = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
        if (defView != IntPtr.Zero && IsWindow(defView)) {
            int ex = GetWindowLong(target, GWL_EXSTYLE);
            SetWindowLong(target, GWL_EXSTYLE, ex | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE);
            SetLayeredWindowAttributes(target, 0, 255, LWA_ALPHA);

            SetParent(target, progman);
            // Insert directly behind SHELLDLL_DefView (icons on top, static WorkerW wallpaper behind!)
            SetWindowPos(target, defView, 0, 0, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
            return "OK:PROGMAN_24H2 progman=" + progman + " defView=" + defView;
        }

        return "FAIL:NO_WORKERW progman=" + progman + " defViewHost=" + defViewHost;
    }
}
"@
[DuckyWallpaper2]::Attach([Int64]${hwndStr}, ${physW}, ${physH})
`;

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript],
      { timeout: 10000, windowsHide: true },
      (err, stdout, stderr) => {
        const out = (stdout || '').trim();
        if (!err && out.includes('OK:PROGMAN_24H2')) {
          logLine(`Wallpaper attach detail: ${out}`);
          callback(true, 'WorkerW (Win11 24H2+ Progman)');
        } else if (!err && out.includes('OK:WORKERW')) {
          logLine(`Wallpaper attach detail: ${out}`);
          callback(true, 'WorkerW');
        } else {
          logLine(`WorkerW attach failed (${out || (err && err.message) || stderr}); using fallback`);
          callback(false, 'Fallback (bottom-most window)');
        }
      }
    );
  }

  // Fallback helper: push window to the bottom of Z-order (HWND_BOTTOM)
  function sendWindowToBottom(win) {
    if (!win || win.isDestroyed() || process.platform !== 'win32' || isPreviewMode) return;
    const hwndStr = getNativeHwndString(win);
    const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DuckyZOrder {
    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
}
"@
[DuckyZOrder]::SetWindowPos([IntPtr][Int64]${hwndStr}, [IntPtr]1, 0, 0, 0, 0, 0x0013)
`;
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript],
      { timeout: 5000, windowsHide: true },
      () => {}
    );
  }

  function applyFallbackWallpaperBehavior(win) {
    if (!win || win.isDestroyed()) return;
    win.setSkipTaskbar(true);
    win.setAlwaysOnTop(false);
    win.setFocusable(false);
    win.blur();
    sendWindowToBottom(win);

    win.on('focus', () => {
      if (!win.isDestroyed()) {
        win.blur();
        sendWindowToBottom(win);
      }
    });
  }

  function createPondWindow() {
    const { bounds } = getPrimaryBounds();

    pondWin = new BrowserWindow({
      x: isPreviewMode ? bounds.x + 80 : bounds.x,
      y: isPreviewMode ? bounds.y + 60 : bounds.y,
      width: isPreviewMode ? Math.min(1280, bounds.width - 160) : bounds.width,
      height: isPreviewMode ? Math.min(720, bounds.height - 120) : bounds.height,
      frame: isPreviewMode,
      transparent: false,
      backgroundColor: '#19b5c8',
      resizable: isPreviewMode,
      movable: isPreviewMode,
      minimizable: isPreviewMode,
      maximizable: isPreviewMode,
      fullscreenable: false,
      skipTaskbar: !isPreviewMode,
      focusable: isPreviewMode,
      hasShadow: isPreviewMode,
      show: false,
      icon: getIconPath('icon.ico'),
      title: 'Ducky',
      webPreferences: {
        preload: path.join(appRoot, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        backgroundThrottling: false
      }
    });

    if (!isPreviewMode) {
      pondWin.setIgnoreMouseEvents(true);
    }

    pondWin.loadFile(path.join(appRoot, 'index.html'));

    pondWin.once('ready-to-show', () => {
      if (!pondWin || pondWin.isDestroyed()) return;
      if (isPreviewMode) {
        pondWin.show();
      } else {
        pondWin.showInactive();
        attachToWorkerW(pondWin, (ok, method) => {
          wallpaperMethod = method;
          logLine(`Wallpaper attachment result: ${method}`);
          if (!ok) {
            applyFallbackWallpaperBehavior(pondWin);
          }
          refreshTrayMenu();
        });
      }
      resetWatchdog();
      broadcastPowerState();
    });

    pondWin.on('hide', () => broadcastPowerState());
    pondWin.on('show', () => broadcastPowerState());
    pondWin.on('minimize', () => broadcastPowerState());
    pondWin.on('restore', () => broadcastPowerState());

    pondWin.webContents.on('render-process-gone', (_e, details) => {
      logLine(`Pond renderer crashed (${details.reason}); reloading`);
      reloadPondWindow();
    });

    pondWin.webContents.on('unresponsive', () => {
      logLine('Pond renderer unresponsive; reloading');
      reloadPondWindow();
    });

    pondWin.on('closed', () => {
      pondWin = null;
    });
  }

  function reloadPondWindow() {
    if (!pondWin || pondWin.isDestroyed()) {
      createPondWindow();
      return;
    }
    resetWatchdog();
    pondWin.loadFile(path.join(appRoot, 'index.html'));
  }

  function syncPondBounds() {
    if (!pondWin || pondWin.isDestroyed() || isPreviewMode) return;
    const { bounds } = getPrimaryBounds();
    pondWin.setBounds({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height
    });
    if (wallpaperMethod.startsWith('WorkerW')) {
      attachToWorkerW(pondWin, (ok, method) => {
        wallpaperMethod = method;
        if (!ok) applyFallbackWallpaperBehavior(pondWin);
        refreshTrayMenu();
      });
    }
  }

  function openFeedingFrenzy() {
    if (gameWin && !gameWin.isDestroyed()) {
      gameWin.focus();
      return;
    }

    const { bounds } = getPrimaryBounds();
    isGameRunning = true;
    if (pondWin && !pondWin.isDestroyed()) {
      pondWin.webContents.send('pond:game-active', true);
    }

    gameWin = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      frame: false,
      transparent: false,
      backgroundColor: '#19b5c8',
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: false,
      focusable: true,
      alwaysOnTop: true,
      icon: getIconPath('icon.ico'),
      title: 'Ducky - Feeding Frenzy',
      webPreferences: {
        preload: path.join(appRoot, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    });

    gameWin.setAlwaysOnTop(true, 'screen-saver');
    gameWin.loadFile(path.join(appRoot, 'game.html'));

    gameWin.once('ready-to-show', () => {
      if (!gameWin || gameWin.isDestroyed()) return;
      gameWin.show();
      gameWin.focus();
    });

    gameWin.on('closed', () => {
      gameWin = null;
      isGameRunning = false;
      if (pondWin && !pondWin.isDestroyed()) {
        pondWin.webContents.send('pond:game-active', false);
        resetWatchdog();
      }
      refreshTrayMenu();
    });

    refreshTrayMenu();
  }

  function closeFeedingFrenzy() {
    if (gameWin && !gameWin.isDestroyed()) {
      gameWin.close();
    }
  }

  function pushSettingsToPond() {
    if (pondWin && !pondWin.isDestroyed()) {
      pondWin.webContents.send('pond:settings', { ...settings });
    }
  }

  function isPondHidden() {
    if (!pondWin || pondWin.isDestroyed()) return true;
    // Once attached to Progman/WorkerW, Electron's isVisible() can report false even when
    // visible on the desktop; rely on powerMonitor/game state when attached.
    if (wallpaperMethod.startsWith('WorkerW')) return false;
    return !pondWin.isVisible() || pondWin.isMinimized();
  }

  function recreatePondWindow() {
    if (pondWin && !pondWin.isDestroyed()) {
      pondWin.removeAllListeners('closed');
      pondWin.destroy();
      pondWin = null;
    }
    createPondWindow();
  }

  function broadcastPowerState() {
    if (!pondWin || pondWin.isDestroyed()) return;
    const sleeping = isSleeping || isGameRunning || isPondHidden();
    pondWin.webContents.send('pond:power', {
      sleeping,
      onBattery: isOnBattery,
      batterySaver: settings.batterySaver
    });
  }

  function formatMusicStatusLabel() {
    if (!settings.danceToMusic && !settings.demoDance) return 'Music: Off';
    if (settings.demoDance) return 'Music: Demo dance active';
    switch (musicStatus) {
      case 'listening':
        return 'Music: Listening (dancing)';
      case 'no-permission':
        return 'Music: No permission (Open Sound Settings)';
      case 'off':
        return 'Music: Off';
      case 'quiet':
      default:
        return 'Music: Quiet (waiting for audio)';
    }
  }

  function refreshTrayMenu() {
    if (!tray) return;

    const musicItem = {
      label: formatMusicStatusLabel(),
      enabled: musicStatus === 'no-permission',
      click: () => {
        // Direct shortcut to Windows sound / audio privacy settings
        shell.openExternal('ms-settings:sound').catch(() => {});
      }
    };

    const menuTemplate = [
      musicItem,
      { type: 'separator' },
      {
        label: 'Dance to my music',
        type: 'checkbox',
        checked: settings.danceToMusic,
        click: (item) => {
          settings.danceToMusic = item.checked;
          if (!settings.danceToMusic && !settings.demoDance) {
            musicStatus = 'off';
          }
          saveSettings();
          pushSettingsToPond();
          refreshTrayMenu();
        }
      },
      {
        label: 'Demo dance',
        type: 'checkbox',
        checked: settings.demoDance,
        click: (item) => {
          settings.demoDance = item.checked;
          saveSettings();
          pushSettingsToPond();
          if (pondWin && !pondWin.isDestroyed()) {
            pondWin.webContents.send('pond:demo-dance', settings.demoDance);
          }
          refreshTrayMenu();
        }
      },
      { type: 'separator' },
      {
        label: 'Mode',
        submenu: [
          {
            label: 'Duck Pond (Default)',
            type: 'radio',
            checked: !settings.mode || settings.mode === 'duck',
            click: () => {
              settings.mode = 'duck';
              saveSettings();
              pushSettingsToPond();
              refreshTrayMenu();
            }
          },
          {
            label: 'Mouse House (Baladi Mice)',
            type: 'radio',
            checked: settings.mode === 'mouse',
            click: () => {
              settings.mode = 'mouse';
              saveSettings();
              pushSettingsToPond();
              refreshTrayMenu();
            }
          }
        ]
      },
      { type: 'separator' },
      {
        label: isGameRunning ? 'Stop Feeding Frenzy' : 'Play Feeding Frenzy',
        click: () => {
          if (isGameRunning) closeFeedingFrenzy();
          else openFeedingFrenzy();
        }
      },
      {
        label: settings.mode === 'mouse' ? 'Drop cheese for mice' : 'Feed the ducks',
        click: () => {
          if (pondWin && !pondWin.isDestroyed()) {
            pondWin.webContents.send('pond:feed');
          }
        }
      },
      {
        label: settings.mode === 'mouse' ? 'How many mice' : 'How many ducks',
        submenu: [6, 10, 16, 24].map((count) => ({
          label: settings.mode === 'mouse' ? `${count <= 6 ? 11 : (count <= 10 ? 12 : count)} mice` : `${count} ducks`,
          type: 'radio',
          checked: settings.duckCount === count,
          click: () => {
            settings.duckCount = count;
            saveSettings();
            pushSettingsToPond();
            refreshTrayMenu();
          }
        }))
      },
      {
        label: 'Puffer duck',
        type: 'checkbox',
        checked: settings.pufferDuck,
        click: (item) => {
          settings.pufferDuck = item.checked;
          saveSettings();
          pushSettingsToPond();
          refreshTrayMenu();
        }
      },
      {
        label: 'Theme',
        submenu: settings.mode === 'mouse'
          ? [
              {
                label: 'Cozy Day House (Default)',
                type: 'radio',
                checked: !settings.mouseTheme || settings.mouseTheme === 'day',
                click: () => {
                  settings.mouseTheme = 'day';
                  saveSettings();
                  pushSettingsToPond();
                  refreshTrayMenu();
                }
              },
              {
                label: 'Disco Club Mode (Dark + Disco Ball)',
                type: 'radio',
                checked: settings.mouseTheme === 'disco',
                click: () => {
                  settings.mouseTheme = 'disco';
                  saveSettings();
                  pushSettingsToPond();
                  refreshTrayMenu();
                }
              }
            ]
          : [
              {
                label: 'Hawaii Lagoon (Default)',
                type: 'radio',
                checked: !settings.theme || settings.theme === 'tropical',
                click: () => {
                  settings.theme = 'tropical';
                  saveSettings();
                  pushSettingsToPond();
                  refreshTrayMenu();
                }
              },
              {
                label: 'Winter & Cold (Snow)',
                type: 'radio',
                checked: settings.theme === 'winter',
                click: () => {
                  settings.theme = 'winter';
                  saveSettings();
                  pushSettingsToPond();
                  refreshTrayMenu();
                }
              },
              {
                label: 'Glowing Night (Glowing Lily Pads)',
                type: 'radio',
                checked: settings.theme === 'night',
                click: () => {
                  settings.theme = 'night';
                  saveSettings();
                  pushSettingsToPond();
                  refreshTrayMenu();
                }
              }
            ]
      },
      { type: 'separator' },
      {
        label: 'Battery saver',
        submenu: [
          {
            label: 'On battery (default)',
            type: 'radio',
            checked: settings.batterySaver === 'on-battery',
            click: () => {
              settings.batterySaver = 'on-battery';
              saveSettings();
              broadcastPowerState();
              refreshTrayMenu();
            }
          },
          {
            label: 'Always',
            type: 'radio',
            checked: settings.batterySaver === 'always',
            click: () => {
              settings.batterySaver = 'always';
              saveSettings();
              broadcastPowerState();
              refreshTrayMenu();
            }
          },
          {
            label: 'Never',
            type: 'radio',
            checked: settings.batterySaver === 'never',
            click: () => {
              settings.batterySaver = 'never';
              saveSettings();
              broadcastPowerState();
              refreshTrayMenu();
            }
          }
        ]
      },
      {
        label: 'Start at login',
        type: 'checkbox',
        checked: settings.startAtLogin,
        click: (item) => {
          settings.startAtLogin = item.checked;
          try {
            app.setLoginItemSettings({ openAtLogin: settings.startAtLogin });
          } catch (err) {
            logLine(`setLoginItemSettings failed: ${err.message}`);
          }
          saveSettings();
          refreshTrayMenu();
        }
      },
      { type: 'separator' },
      {
        label: 'Wallpaper mode',
        submenu: [
          {
            label: 'Behind desktop icons (Recommended)',
            type: 'radio',
            checked: settings.wallpaperPreference !== 'fallback',
            click: () => {
              settings.wallpaperPreference = 'auto';
              saveSettings();
              recreatePondWindow();
              refreshTrayMenu();
            }
          },
          {
            label: 'Bottom window (Fallback if invisible)',
            type: 'radio',
            checked: settings.wallpaperPreference === 'fallback',
            click: () => {
              settings.wallpaperPreference = 'fallback';
              saveSettings();
              recreatePondWindow();
              refreshTrayMenu();
            }
          },
          { type: 'separator' },
          {
            label: 'Re-attach wallpaper now',
            click: () => {
              recreatePondWindow();
            }
          }
        ]
      },
      {
        label: `Active: ${wallpaperMethod}`,
        enabled: false
      },
      {
        label: `Ducky v${appVersion}`,
        enabled: false
      },
      {
        label: 'Quit',
        click: () => {
          app.quit();
        }
      }
    ];

    tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));
    tray.setToolTip(`Ducky v${appVersion} — ${formatMusicStatusLabel()}`);
  }

  function createTray() {
    const iconFile = getIconPath('icon.ico');
    const fallbackPng = getIconPath('tray-icon.png');
    let img = nativeImage.createFromPath(fs.existsSync(iconFile) ? iconFile : fallbackPng);
    if (img.isEmpty() && fs.existsSync(fallbackPng)) {
      img = nativeImage.createFromPath(fallbackPng);
    }
    tray = new Tray(img);
    tray.on('double-click', () => {
      if (pondWin && !pondWin.isDestroyed()) {
        pondWin.webContents.send('pond:feed');
      }
    });
    refreshTrayMenu();
  }

  function startCursorTracking() {
    // Poll screen cursor a few times a second (~12 Hz), send ONLY while moving
    cursorTimer = setInterval(() => {
      if (!pondWin || pondWin.isDestroyed() || isSleeping || isGameRunning || isPondHidden()) {
        return;
      }
      const pt = screen.getCursorScreenPoint();
      if (pt.x === lastCursorX && pt.y === lastCursorY) {
        return;
      }
      lastCursorX = pt.x;
      lastCursorY = pt.y;

      const winBounds = pondWin.getBounds();
      const relX = pt.x - winBounds.x;
      const relY = pt.y - winBounds.y;
      if (relX >= 0 && relY >= 0 && relX <= winBounds.width && relY <= winBounds.height) {
        pondWin.webContents.send('pond:cursor', { x: relX, y: relY });
      }
    }, 80);
  }

  function resetWatchdog() {
    const now = Date.now();
    lastHeartbeatTime = now;
    lastDrawAdvanceTime = now;
  }

  function startWatchdog() {
    watchdogTimer = setInterval(() => {
      if (!pondWin || pondWin.isDestroyed()) return;
      if (isSleeping || isGameRunning || isPondHidden()) {
        resetWatchdog();
        return;
      }
      const now = Date.now();
      const noHeartbeatMs = now - lastHeartbeatTime;
      const noDrawMs = now - lastDrawAdvanceTime;
      if (noHeartbeatMs > 20000 || noDrawMs > 20000) {
        logLine(`Watchdog triggered (heartbeat=${noHeartbeatMs}ms, draw=${noDrawMs}ms); reloading pond`);
        reloadPondWindow();
      }
    }, 5000);
  }

  function startCpuLogger() {
    const writeCpuSample = () => {
      try {
        const metrics = app.getAppMetrics();
        let totalCpu = 0;
        for (const m of metrics) {
          if (m.cpu && typeof m.cpu.percentCPUUsage === 'number') {
            totalCpu += m.cpu.percentCPUUsage;
          }
        }
        const sleeping = isSleeping || isGameRunning || isPondHidden();
        const line = `${new Date().toISOString()} | cpu=${totalCpu.toFixed(2)}% | mode=${latestPondStats.mode} | fps=${latestPondStats.fps} | sleeping=${sleeping} | battery=${isOnBattery}`;
        let lines = [];
        if (fs.existsSync(cpuLogPath)) {
          lines = fs.readFileSync(cpuLogPath, 'utf8').split(/\r?\n/).filter(Boolean);
        }
        lines.push(line);
        if (lines.length > 200) {
          lines = lines.slice(lines.length - 200);
        }
        fs.writeFileSync(cpuLogPath, lines.join('\n') + '\n', 'utf8');
      } catch {
        // ignore logging failure
      }
    };

    cpuLogTimer = setInterval(writeCpuSample, 10000);
  }

  // Self-update check: every 5 minutes, check Desktop/Ducky for newer version
  function checkForLocalUpdates() {
    if (isGameRunning) return;
    try {
      const desktopDir = app.getPath('desktop');
      const sourceDir = path.join(desktopDir, 'Ducky');
      const sourcePkgPath = path.join(sourceDir, 'package.json');
      if (!fs.existsSync(sourcePkgPath)) return;

      const sourcePkg = JSON.parse(fs.readFileSync(sourcePkgPath, 'utf8'));
      if (!sourcePkg || sourcePkg.name !== appName) return;
      if (compareVersions(sourcePkg.version, appVersion) <= 0) return;

      // Verify all key files exist in source before staging
      for (const kf of KEY_UPDATE_FILES) {
        if (!fs.existsSync(path.join(sourceDir, kf))) {
          logLine(`Update skipped: missing key file ${kf} in ${sourceDir}`);
          return;
        }
      }

      const stagingDir = path.join(userDataDir, 'code-staging');
      const targetDir = path.join(userDataDir, 'code');
      fs.rmSync(stagingDir, { recursive: true, force: true });
      fs.mkdirSync(stagingDir, { recursive: true });

      const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!UPDATE_EXTENSIONS.has(ext)) continue;
        fs.copyFileSync(path.join(sourceDir, entry.name), path.join(stagingDir, entry.name));
      }

      // Validate key files in staging before swapping
      for (const kf of KEY_UPDATE_FILES) {
        if (!fs.existsSync(path.join(stagingDir, kf))) {
          fs.rmSync(stagingDir, { recursive: true, force: true });
          logLine(`Update aborted: staging missing ${kf}`);
          return;
        }
      }

      // Swap staging into userData/code
      const backupDir = path.join(userDataDir, 'code-prev');
      fs.rmSync(backupDir, { recursive: true, force: true });
      if (fs.existsSync(targetDir)) {
        fs.renameSync(targetDir, backupDir);
      }
      fs.renameSync(stagingDir, targetDir);
      fs.rmSync(backupDir, { recursive: true, force: true });

      // Clear any old bad-update flag
      const badFlagPath = path.join(userDataDir, 'bad-update.json');
      if (fs.existsSync(badFlagPath)) {
        fs.unlinkSync(badFlagPath);
      }

      logLine(`Installed update v${sourcePkg.version} from ${sourceDir}; relaunching`);
      app.relaunch();
      app.exit(0);
    } catch (err) {
      logLine(`Update check error: ${err.message}`);
    }
  }

  function setupDisplayMediaLoopback() {
    session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
      desktopCapturer.getSources({ types: ['screen'] })
        .then((sources) => {
          if (sources && sources.length > 0) {
            callback({ video: sources[0], audio: 'loopback' });
          } else {
            callback({});
          }
        })
        .catch((err) => {
          logLine(`Display media handler error: ${err.message}`);
          callback({});
        });
    });
  }

  function setupIPC() {
    ipcMain.handle('pond:get-state', () => ({
      settings: { ...settings },
      power: {
        sleeping: isSleeping || isGameRunning || isPondHidden(),
        onBattery: isOnBattery,
        batterySaver: settings.batterySaver
      },
      version: appVersion,
      wallpaperMethod
    }));

    ipcMain.on('pond:heartbeat', (_event, stats) => {
      const now = Date.now();
      lastHeartbeatTime = now;
      if (stats && typeof stats === 'object') {
        latestPondStats = {
          mode: stats.mode || 'calm',
          fps: stats.fps || 0,
          frameCount: stats.frameCount || 0,
          move: stats.move || ''
        };
        if (stats.frameCount !== lastDrawFrameCount) {
          lastDrawFrameCount = stats.frameCount;
          lastDrawAdvanceTime = now;
        }
      }
    });

    ipcMain.on('music:status', (_event, status) => {
      if (typeof status === 'string' && status !== musicStatus) {
        musicStatus = status;
        refreshTrayMenu();
      }
    });

    ipcMain.on('app:log', (_event, msg) => {
      logLine(`[renderer] ${msg}`);
    });

    ipcMain.on('game:quit', () => {
      closeFeedingFrenzy();
    });

    ipcMain.handle('game:get-best', () => settings.bestScore || 0);

    ipcMain.handle('game:get-settings', () => ({
      bestScore: settings.bestScore || 0,
      theme: settings.theme || 'tropical',
      version: appVersion
    }));

    ipcMain.on('game:save-best', (_event, score) => {
      const num = Math.max(0, Math.floor(Number(score) || 0));
      if (num > (settings.bestScore || 0)) {
        settings.bestScore = num;
        saveSettings();
      }
    });
  }

  function setupPowerMonitor() {
    try {
      isOnBattery = powerMonitor.isOnBatteryPower();
    } catch {
      isOnBattery = false;
    }

    powerMonitor.on('on-battery', () => {
      isOnBattery = true;
      broadcastPowerState();
    });

    powerMonitor.on('on-ac', () => {
      isOnBattery = false;
      broadcastPowerState();
    });

    powerMonitor.on('suspend', () => {
      isSleeping = true;
      broadcastPowerState();
    });

    powerMonitor.on('resume', () => {
      isSleeping = false;
      resetWatchdog();
      broadcastPowerState();
    });

    powerMonitor.on('lock-screen', () => {
      isSleeping = true;
      broadcastPowerState();
    });

    powerMonitor.on('unlock-screen', () => {
      isSleeping = false;
      resetWatchdog();
      broadcastPowerState();
    });
  }

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    loadSettings();
    setupDisplayMediaLoopback();
    setupIPC();
    setupPowerMonitor();
    createTray();
    createPondWindow();
    startCursorTracking();
    startWatchdog();
    startCpuLogger();

    // Update checker every 5 minutes (plus immediate if requested)
    if (argv.includes('--check-update-now')) {
      setTimeout(checkForLocalUpdates, 1500);
    }
    updateTimer = setInterval(checkForLocalUpdates, 5 * 60 * 1000);

    screen.on('display-metrics-changed', syncPondBounds);
    screen.on('display-added', syncPondBounds);
    screen.on('display-removed', syncPondBounds);

    if (openGameImmediately) {
      setTimeout(() => openFeedingFrenzy(), 600);
    }
  });

  app.on('window-all-closed', (e) => {
    // Keep tray app alive unless explicitly quit
    e.preventDefault();
  });

  app.on('before-quit', () => {
    if (cursorTimer) clearInterval(cursorTimer);
    if (watchdogTimer) clearInterval(watchdogTimer);
    if (cpuLogTimer) clearInterval(cpuLogTimer);
    if (updateTimer) clearInterval(updateTimer);
  });
}

module.exports = { start };

// Allow direct launch for debugging (`electron main.js`)
if (require.main === module) {
  start({
    appRoot: __dirname,
    builtInRoot: __dirname,
    version: '1.0.0',
    appName: 'ducky',
    isUpdated: false
  });
}
