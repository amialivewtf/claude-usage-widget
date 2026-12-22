// Claude Usage — macOS menu bar item + floating widget.
// Signs in to claude.ai in its own isolated browser session (you log in yourself),
// then reads your plan usage from claude.ai's usage endpoint every minute.

const { app, BrowserWindow, Tray, Menu, nativeImage, session, ipcMain, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const PARTITION = 'persist:claude-usage';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const REFRESH_MS = 60_000;
const W = 320, H = 388;

let tray, win, loginWin, quitting = false;
let state = { status: 'loading', data: null, error: null, updatedAt: null, org: null };
const prefsFile = () => path.join(app.getPath('userData'), 'prefs.json');
let prefs = { pinned: false, pos: null, showPercentInMenuBar: true, org: null };

// Open at Login via a per-user LaunchAgent (works without packaging the app)
const agentFile = () => path.join(app.getPath("home"), "Library/LaunchAgents/com.claude-usage-widget.plist");
const isLoginItem = () => fs.existsSync(agentFile());
function setLoginItem(on) {
  if (!on) { try { fs.unlinkSync(agentFile()); } catch {} return; }
  const esc = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  fs.mkdirSync(path.dirname(agentFile()), { recursive: true });
  fs.writeFileSync(agentFile(), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.claude-usage-widget</string>
  <key>ProgramArguments</key><array><string>${esc(process.execPath)}</string><string>${esc(app.getAppPath())}</string></array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`);
}

function loadPrefs() { try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) }; } catch {} }
function savePrefs() { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch {} }

// ---------- menu bar icon: a ring drawn per-pixel, filled to the session % ----------
function ringIcon(pct) {
  const S = 2, size = 18 * S, buf = Buffer.alloc(size * size * 4);
  const c = size / 2, rOut = 7.5 * S, rIn = 5.5 * S;
  const frac = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy);
    // anti-aliased ring coverage
    const cov = Math.max(0, Math.min(1, rOut - d + 0.5)) * Math.max(0, Math.min(1, d - rIn + 0.5));
    if (cov <= 0) continue;
    let ang = Math.atan2(dx, -dy); if (ang < 0) ang += 2 * Math.PI;
    const filled = ang / (2 * Math.PI) <= frac;
    const a = Math.round(255 * cov * (filled ? 1 : 0.3));
    const i = (y * size + x) * 4; buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0; buf[i + 3] = a; // BGRA
  }
  const img = nativeImage.createFromBitmap(buf, { width: size, height: size, scaleFactor: S });
  img.setTemplateImage(true);
  return img;
}

function updateTray() {
  if (!tray) return;
  const pct = state.data?.five_hour?.utilization;
  tray.setImage(ringIcon(pct));
  tray.setTitle(prefs.showPercentInMenuBar && pct != null ? ` ${Math.round(pct)}%` : '', { fontType: 'monospacedDigit' });
  tray.setToolTip(pct != null ? `Claude session: ${Math.round(pct)}% used` : 'Claude Usage');
}

// ---------- data ----------
const ses = () => session.fromPartition(PARTITION);

async function api(p) {
  const r = await ses().fetch('https://claude.ai' + p, { headers: { accept: 'application/json', 'anthropic-client-platform': 'web_claude_ai' } });
  if (r.status === 401 || r.status === 403) { const e = new Error('signed_out'); e.code = 'signed_out'; throw e; }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function hasSession() {
  const cookies = await ses().cookies.get({ domain: 'claude.ai', name: 'sessionKey' });
  return cookies.length > 0;
}

async function refresh() {
  try {
    if (!(await hasSession())) { state = { ...state, status: 'signed_out', data: null, org: null }; return push(); }
    if (!state.org) {
      const all = (await api('/api/organizations')).map(o => ({ uuid: o.uuid, name: o.name, caps: o.capabilities || [] }));
      const chat = all.filter(o => o.caps.includes('chat'));
      state.orgs = chat.length ? chat : all;
      state.org = state.orgs.find(o => o.uuid === prefs.org) || state.orgs[0];
      if (!state.org) throw new Error('No Claude account found');
    }
    const { uuid } = state.org;
    const data = await api(`/api/organizations/${uuid}/usage`);
    if (state.org?.uuid !== uuid) return; // switched account or signed out while this was loading
    state = { ...state, status: 'ok', data, error: null, updatedAt: Date.now() };
  } catch (e) {
    if (e.code === 'signed_out') state = { ...state, status: 'signed_out', data: null, org: null };
    else state = { ...state, status: state.data ? 'ok' : 'error', error: String(e.message || e) };
  }
  push();
}

function push() { updateTray(); if (win && !win.isDestroyed()) win.webContents.send('state', { ...state, pinned: prefs.pinned }); }

// ---------- windows ----------
function createWin() {
  win = new BrowserWindow({
    width: W, height: H, show: false, frame: false, resizable: false, movable: true,
    fullscreenable: false, minimizable: false, maximizable: false, skipTaskbar: true,
    transparent: true, vibrancy: 'popover', visualEffectState: 'active', roundedCorners: true,
    hasShadow: true, alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile('index.html');
  win.on('blur', () => { if (!prefs.pinned && !win.webContents.isDevToolsOpened()) win.hide(); });
  // Cmd+W must hide the popover: once destroyed, the menu bar icon can't reopen it
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
  win.on('moved', () => { if (prefs.pinned) { const [x, y] = win.getPosition(); prefs.pos = { x, y }; savePrefs(); } });
  win.webContents.on('did-finish-load', push);
}

function positionUnderTray() {
  const tb = tray.getBounds();
  const disp = screen.getDisplayNearestPoint({ x: tb.x, y: tb.y }).workArea;
  let x = Math.round(tb.x + tb.width / 2 - W / 2);
  x = Math.max(disp.x + 8, Math.min(x, disp.x + disp.width - W - 8));
  win.setPosition(x, Math.round(tb.y + tb.height + 4), false);
}

// The pinned spot may be on a monitor that is no longer connected; check the header, which is what you drag
const onScreen = ({ x, y }) => screen.getAllDisplays().some(({ workArea: a }) =>
  x + W / 2 >= a.x && x + W / 2 < a.x + a.width && y + 20 >= a.y && y + 20 < a.y + a.height);

function showWin() {
  if (prefs.pinned && prefs.pos && onScreen(prefs.pos)) win.setPosition(prefs.pos.x, prefs.pos.y, false);
  else positionUnderTray();
  win.show(); win.focus(); refresh();
}

function switchOrg(uuid) {
  prefs.org = uuid; savePrefs();
  state = { ...state, status: 'loading', data: null, error: null, org: null };
  push(); refresh();
}

function toggleWin() { if (win.isVisible() && !prefs.pinned) win.hide(); else showWin(); }

function openLogin() {
  if (loginWin && !loginWin.isDestroyed()) return loginWin.focus();
  loginWin = new BrowserWindow({ width: 480, height: 720, title: 'Sign in to Claude', webPreferences: { partition: PARTITION } });
  loginWin.loadURL('https://claude.ai/login');
  const check = async () => {
    if (await hasSession()) {
      const u = loginWin.webContents.getURL();
      if (!/\/login|\/magic-link|\/onboarding/.test(u)) { loginWin.close(); state.org = null; refresh(); showWin(); }
    }
  };
  loginWin.webContents.on('did-navigate', check);
  loginWin.webContents.on('did-navigate-in-page', check);
  // Open non-claude links (e.g. Google SSO popups) in the system browser instead
  loginWin.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://') && !url.startsWith('https://claude.ai')) shell.openExternal(url); return { action: 'deny' }; });
  loginWin.on('closed', () => { loginWin = null; });
}

async function signOut() {
  await ses().clearStorageData();
  state = { status: 'signed_out', data: null, error: null, updatedAt: null, org: null };
  push();
}

function optionsMenu() {
  return Menu.buildFromTemplate([
    state.org && state.orgs.length > 1
      ? { label: `Account: ${state.org.name}`, submenu: state.orgs.map(o => ({ label: o.name, type: 'radio', checked: o.uuid === state.org.uuid, click: () => switchOrg(o.uuid) })) }
      : { label: state.org ? `Account: ${state.org.name}` : 'Not signed in', enabled: false },
    { type: 'separator' },
    { label: 'Show % in Menu Bar', type: 'checkbox', checked: prefs.showPercentInMenuBar, click: (m) => { prefs.showPercentInMenuBar = m.checked; savePrefs(); push(); } },
    { label: 'Open at Login', type: 'checkbox', checked: isLoginItem(), click: (m) => setLoginItem(m.checked) },
    { label: 'Open claude.ai Usage Settings', click: () => shell.openExternal('https://claude.ai/settings/usage') },
    { type: 'separator' },
    state.status === 'signed_out' ? { label: 'Sign In…', click: openLogin } : { label: 'Sign Out', click: signOut },
    { label: 'Quit Claude Usage', accelerator: 'Cmd+Q', click: () => app.quit() },
  ]);
}

ipcMain.on('resize', (_e, h) => {
  const max = screen.getDisplayMatching(win.getBounds()).workArea.height - 12;
  if (h > 80) win.setSize(W, Math.min(max, Math.ceil(h)), false);
});

ipcMain.on('action', (_e, a) => {
  if (a === 'refresh') refresh();
  else if (a === 'login') openLogin();
  else if (a === 'menu') optionsMenu().popup({ window: win });
  else if (a === 'pin') {
    prefs.pinned = !prefs.pinned;
    if (prefs.pinned) { const [x, y] = win.getPosition(); prefs.pos = { x, y }; }
    savePrefs(); push();
  } else if (a === 'hide') win.hide();
  else if (a === 'openSettings') shell.openExternal('https://claude.ai/settings/usage');
});

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock.hide();
  loadPrefs();
  ses().setUserAgent(UA);
  tray = new Tray(ringIcon(null));
  tray.on('click', toggleWin);
  tray.on('right-click', () => tray.popUpContextMenu(optionsMenu()));
  createWin();
  updateTray();
  refresh().then(() => { if (prefs.pinned || state.status === 'signed_out') showWin(); });
  setInterval(refresh, REFRESH_MS);
  // also refresh after the Mac wakes up
  require('electron').powerMonitor.on('resume', refresh);
});

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', (e) => e.preventDefault());
app.requestSingleInstanceLock() || app.quit();
