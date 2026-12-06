'use strict';
// ScrollWrite Studio desktop app: starts the bundled Next.js server on 127.0.0.1 and opens the Studio in a window.
const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, shell, utilityProcess } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { ffmpegEnv } = require('./lib/ffmpeg.cjs');
const care = require('./lib/care.cjs');

const APP_ID = 'com.creatiquemedia.scrollwrite';
// A stable port keeps the page's origin stable, and with it the project the Studio autosaves in browser storage.
const PREFERRED_PORT = 47213;
const DEV_URL = (process.env.SCROLLWRITE_DEV_URL || '').replace(/\/$/, '');
const PRODUCT_PAGE = 'https://theawakenedhybrid.com/scrollwrite';
const EXPORT_DIR = path.join(os.homedir(), 'Documents', 'ScrollWrite');

let mainWindow = null;
let server = null;
let baseUrl = '';
let quitting = false;
let updater = null;
let updateReady = null;
let state = {};
let logFile = '';

// ---------------- logging and saved state ----------------

function log(message) {
  const line = `[${new Date().toISOString()}] ${String(message).trimEnd()}\n`;
  process.stdout.write(line);
  if (!logFile) return;
  try {
    fs.appendFileSync(logFile, line);
  } catch {
    // logging must never stop the app
  }
}

function statePath() {
  return path.join(app.getPath('userData'), 'scrollwrite-desktop.json');
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(statePath(), 'utf8'));
  } catch {
    return {};
  }
}

function saveState() {
  try {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify(state, null, 2));
  } catch (err) {
    log(`could not save state: ${err.message}`);
  }
}

// ---------------- the local server ----------------

function portIsFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
  });
}

function anyFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function pickPort() {
  for (const candidate of [state.port, PREFERRED_PORT]) {
    if (Number.isInteger(candidate) && candidate > 1024 && (await portIsFree(candidate))) return candidate;
  }
  return anyFreePort();
}

function serverDir() {
  return app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(__dirname, '.stage', 'server');
}

function startServer(port) {
  const dir = serverDir();
  const entry = path.join(dir, 'server.js');
  if (!fs.existsSync(entry)) throw new Error(`The ScrollWrite server is missing (${entry}). Run "npm run desktop:build".`);

  const env = {
    ...process.env,
    ...ffmpegEnv(care.managedFfmpeg(state.care, app.getPath('userData'))),
    NODE_ENV: 'production',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    NEXT_TELEMETRY_DISABLED: '1',
    SCROLLWRITE_DESKTOP: '1',
    SCROLLWRITE_APP_VERSION: app.getVersion(),
    SCROLLWRITE_OS_VERSION: process.getSystemVersion(),
  };
  log(`starting server: ${entry} on 127.0.0.1:${port}; FFMPEG_PATH=${env.FFMPEG_PATH || '(none bundled)'}; FFPROBE_PATH=${env.FFPROBE_PATH || '(none bundled)'}`);

  const child = utilityProcess.fork(entry, [], { cwd: dir, env, stdio: 'pipe', serviceName: 'ScrollWrite server' });
  child.stdout?.on('data', (d) => log(`[server] ${d}`));
  child.stderr?.on('data', (d) => log(`[server] ${d}`));
  child.on('exit', (code) => {
    log(`server exited with code ${code}`);
    if (server === child) server = null;
    if (!quitting) {
      dialog.showErrorBox('ScrollWrite Studio stopped', `The ScrollWrite server stopped (code ${code}).\n\nLog: ${logFile}`);
      app.quit();
    }
  });
  server = child;
}

function getStatus(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode || 0);
    });
    req.on('error', () => resolve(0));
    req.on('timeout', () => {
      req.destroy();
      resolve(0);
    });
  });
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!DEV_URL && !server) throw new Error('The ScrollWrite server stopped while starting.');
    if ((await getStatus(`${url}/api/ffmpeg/status`)) === 200) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The ScrollWrite server did not answer at ${url} within ${Math.round(timeoutMs / 1000)} s.`);
}

// ---------------- window ----------------

const LOADING_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>ScrollWrite Studio</title></head>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#07090d;color:#cbd5e1;font:14px system-ui,sans-serif">
<div style="text-align:center"><div style="font-weight:800;letter-spacing:.2em;color:#67e8f9;font-size:12px">SCROLLWRITE STUDIO</div>
<p>Starting the studio on this computer…</p></div></body></html>`;

function isAppUrl(url) {
  try {
    return Boolean(baseUrl) && new URL(url).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

function openExternal(url) {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 900,
    minHeight: 640,
    title: 'ScrollWrite Studio',
    backgroundColor: '#07090d',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) return { action: 'allow' };
    openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    openExternal(url);
  });
  void mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(LOADING_HTML)}`);
}

function showPage(pathname) {
  if (!baseUrl) return;
  if (!mainWindow) createWindow();
  void mainWindow.loadURL(`${baseUrl}${pathname}`);
  mainWindow.show();
  mainWindow.focus();
}

// ---------------- updates ----------------

function notify(title, body) {
  log(`${title}: ${body}`);
  if (Notification.isSupported()) new Notification({ title, body }).show();
}

function careToken() {
  return care.verifyToken(state.care?.token) ? state.care.token : null;
}

/** Automatic updates are part of the ScrollWrite Care Plan; without it the installed version keeps working as is. */
function setupUpdater() {
  if (!app.isPackaged || process.env.SCROLLWRITE_DISABLE_UPDATES === '1') return null;
  const token = careToken();
  if (!token) {
    log('[updater] automatic updates are off: no active ScrollWrite Care Plan');
    return null;
  }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.setFeedURL({ provider: 'generic', url: care.updateFeedUrl(token) });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = {
    info: (m) => log(`[updater] ${m}`),
    warn: (m) => log(`[updater] ${m}`),
    error: (m) => log(`[updater] ${m}`),
    debug: () => {},
  };
  autoUpdater.on('update-available', (info) => notify('ScrollWrite Studio update', `Version ${info.version} is downloading in the background.`));
  autoUpdater.on('update-downloaded', (info) => {
    updateReady = info.version;
    notify('ScrollWrite Studio update ready', `Version ${info.version} installs when you quit ScrollWrite.`);
  });
  autoUpdater.on('error', (err) => log(`[updater] ${err?.stack || err}`));
  setTimeout(() => autoUpdater.checkForUpdates().catch((err) => log(`[updater] check failed: ${err.message}`)), 4000);
  return autoUpdater;
}

async function offerCarePlan(message) {
  const { response } = await dialog.showMessageBox({
    type: 'info',
    buttons: ['See the Care Plan', 'Not now'],
    defaultId: 0,
    cancelId: 1,
    message,
    detail:
      `Your copy of ScrollWrite Studio ${app.getVersion()} keeps working as it is, for good.\n\n` +
      'The ScrollWrite Care Plan installs new versions of the app automatically and keeps FFmpeg up to date with checked, ' +
      'verified builds. You can always install your own FFmpeg for free from Check System Requirements.',
  });
  if (response === 0) showPage('/plan');
}

async function checkForUpdatesManually() {
  if (!app.isPackaged) {
    await dialog.showMessageBox({ type: 'info', message: 'Updates are checked by the installed app.', detail: `This copy runs from source (version ${app.getVersion()}).` });
    return;
  }
  if (!updater) {
    await offerCarePlan('Automatic updates are part of the ScrollWrite Care Plan.');
    return;
  }
  if (!careToken()) {
    await offerCarePlan('Your ScrollWrite Care Plan is not active, so automatic updates are paused.');
    return;
  }
  updater.setFeedURL({ provider: 'generic', url: care.updateFeedUrl(careToken()) });
  if (updateReady) {
    const { response } = await dialog.showMessageBox({
      type: 'info',
      buttons: ['Restart and install', 'Later'],
      defaultId: 0,
      message: `ScrollWrite Studio ${updateReady} is ready to install.`,
      detail: 'It installs automatically when you quit, or now if you restart.',
    });
    if (response === 0) {
      quitting = true;
      updater.quitAndInstall();
    }
    return;
  }
  try {
    const result = await updater.checkForUpdates();
    const latest = result?.updateInfo?.version;
    const available = result?.isUpdateAvailable ?? (latest && latest !== app.getVersion());
    await dialog.showMessageBox({
      type: 'info',
      message: available ? `ScrollWrite Studio ${latest} is downloading.` : 'ScrollWrite Studio is up to date.',
      detail: available ? 'It installs when you quit ScrollWrite.' : `You have version ${app.getVersion()}.`,
    });
  } catch (err) {
    await dialog.showMessageBox({ type: 'warning', message: 'Could not check for updates.', detail: err.message });
  }
}

// ---------------- ScrollWrite Care Plan ----------------

function saveCare(next) {
  state.care = next;
  saveState();
  return care.careStatus(state.care);
}

/** Refreshes the entitlement, starts the updater if the plan is active, and brings FFmpeg up to date. */
async function runCare({ force = false } = {}) {
  if (!state.care?.key) return;
  saveCare(await care.refreshEntitlement(state.care, { force }));
  if (!careToken()) return;
  if (!updater) {
    updater = setupUpdater();
  } else if (!updateReady) {
    updater.setFeedURL({ provider: 'generic', url: care.updateFeedUrl(careToken()) });
    updater.checkForUpdates().catch((err) => log(`[updater] check failed: ${err.message}`));
  }
  try {
    const before = state.care.ffmpeg?.version;
    saveCare(await care.updateFfmpeg(state.care, app.getPath('userData'), log));
    const after = state.care.ffmpeg?.version;
    if (after && after !== before) notify('FFmpeg updated', `FFmpeg ${after} is ready and is used the next time you open ScrollWrite.`);
  } catch (err) {
    log(`[care] FFmpeg update failed: ${err.message}`);
  }
}

async function activateCare(key) {
  const trimmed = String(key || '').trim();
  if (!/^SWC-sub_[A-Za-z0-9]+-[A-Za-z0-9_-]{22}$/.test(trimmed)) {
    return { ...care.careStatus(state.care), lastError: 'That does not look like a ScrollWrite Care Plan key (it starts with SWC-).' };
  }
  saveCare({ ...(state.care || {}), key: trimmed, token: null, checkedAt: 0, lastError: null });
  await runCare({ force: true });
  return care.careStatus(state.care);
}

async function manageCare() {
  if (!state.care?.key) return { ok: false, error: 'No licence key is saved in this app.' };
  try {
    const res = await fetch(`${care.CARE_HOST}/api/care/portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: state.care.key }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (data.ok && data.url) {
      openExternal(data.url);
      return { ok: true };
    }
    return { ok: false, error: data.error || `The billing server answered ${res.status}.` };
  } catch (err) {
    return { ok: false, error: `Could not reach the billing server: ${err.message}` };
  }
}

// ---------------- menu ----------------

function openExportFolder() {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  void shell.openPath(EXPORT_DIR);
}

function noticesPath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'THIRD_PARTY_NOTICES.md') : path.join(__dirname, 'THIRD_PARTY_NOTICES.md');
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const studioItems = [
    { label: 'Check System Requirements…', click: () => showPage('/setup') },
    { label: 'Check for Updates…', click: () => void checkForUpdatesManually() },
    { label: 'ScrollWrite Care Plan…', click: () => showPage('/plan') },
  ];
  const template = [
    ...(isMac
      ? [{ label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, ...studioItems, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'Open ScrollWrite Folder', click: openExportFolder },
        { label: 'Studio Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => showPage('/') },
        ...(isMac ? [] : [{ type: 'separator' }, ...studioItems]),
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: 'ScrollWrite on TheAwakenedHybrid.com', click: () => openExternal(PRODUCT_PAGE) },
        { label: 'Third-Party Notices (FFmpeg)', click: () => void shell.openPath(noticesPath()) },
        { label: 'Show Log File', click: () => logFile && shell.showItemInFolder(logFile) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------- lifecycle ----------------

function fromAppPage(event) {
  return isAppUrl(event.senderFrame?.url || '');
}

async function start() {
  app.setAppUserModelId(APP_ID);
  try {
    app.setAppLogsPath();
    logFile = path.join(app.getPath('logs'), 'scrollwrite.log');
  } catch {
    logFile = path.join(app.getPath('userData'), 'logs', 'scrollwrite.log');
  }
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
  } catch {
    logFile = '';
  }
  log(`ScrollWrite Studio ${app.getVersion()} on ${process.platform} ${process.arch} (${process.getSystemVersion()})`);
  state = loadState();

  ipcMain.handle('scrollwrite:setup-complete', (event) => {
    if (!fromAppPage(event)) return;
    state.setupDone = true;
    saveState();
  });
  ipcMain.handle('scrollwrite:check-updates', (event) => (fromAppPage(event) ? checkForUpdatesManually() : undefined));
  ipcMain.handle('scrollwrite:care-status', (event) => (fromAppPage(event) ? care.careStatus(state.care) : undefined));
  ipcMain.handle('scrollwrite:care-activate', (event, key) => (fromAppPage(event) ? activateCare(key) : undefined));
  ipcMain.handle('scrollwrite:care-deactivate', (event) => {
    if (!fromAppPage(event)) return undefined;
    // Forgets the key on this computer only; the subscription itself is managed in the billing portal.
    return saveCare({ ffmpeg: state.care?.ffmpeg });
  });
  ipcMain.handle('scrollwrite:care-subscribe', (event) => (fromAppPage(event) ? openExternal(care.PLAN_URL) : undefined));
  ipcMain.handle('scrollwrite:care-manage', (event) => (fromAppPage(event) ? manageCare() : undefined));

  buildMenu();
  createWindow();

  if (DEV_URL) {
    baseUrl = DEV_URL;
  } else {
    const port = await pickPort();
    state.port = port;
    saveState();
    startServer(port);
    baseUrl = `http://127.0.0.1:${port}`;
  }
  await waitForServer(baseUrl, 90_000);
  log(`ScrollWrite server ready at ${baseUrl}`);

  showPage(state.setupDone ? '/' : '/setup?firstRun=1');
  // runCare refreshes the plan first, then starts the updater only for an active Care Plan.
  void runCare().catch((err) => log(`[care] ${err.message}`));
  // Long sessions refresh the plan (and so the update feed) a few times a day.
  setInterval(() => void runCare().catch((err) => log(`[care] ${err.message}`)), 6 * 60 * 60 * 1000).unref?.();
}

function fatal(err) {
  log(`fatal: ${err?.stack || err}`);
  dialog.showErrorBox('ScrollWrite Studio could not start', `${err?.message || err}\n\nLog: ${logFile}`);
  quitting = true;
  server?.kill();
  app.exit(1);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return showPage('/');
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  app.on('activate', () => {
    if (!mainWindow && baseUrl) showPage('/');
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('before-quit', () => {
    quitting = true;
  });
  app.on('will-quit', () => {
    server?.kill();
  });
  app.whenReady().then(start).catch(fatal);
}
