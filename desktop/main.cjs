const { app, BrowserWindow, ipcMain, clipboard, dialog, shell, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { readEncrypted, writeEncrypted, decryptLegacy, validateEncrypted, MAX_SIZE } = require('./encrypted-store.cjs');

// Preserve the original Electron app's userData directory and vault filename.
if (process.env.KEYSAVER_TEST_DATA && !app.isPackaged) app.setPath('userData', path.resolve(process.env.KEYSAVER_TEST_DATA));
app.setAppUserModelId('com.funnysoft.keysaver');
nativeTheme.themeSource = 'dark';
const singleInstance = app.requestSingleInstanceLock();
let win, timer, copied;
const entry = path.join(__dirname, '..', 'dist', 'index.html');
const entryURL = pathToFileURL(entry).href;

function clearCopied() {
  clearTimeout(timer);
  if (copied !== undefined && clipboard.readText() === copied) clipboard.clear();
  copied = undefined;
}
function handle(channel, action) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      if (event.sender !== win?.webContents || event.senderFrame?.url !== entryURL) throw new Error('页面无权访问本地保险库');
      return { ok: true, data: await action(...args) };
    } catch (error) { return { ok: false, error: error.message }; }
  });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 880, minWidth: 780, minHeight: 580,
    title: 'keySaver', icon: path.join(__dirname, 'icon.ico'), backgroundColor: '#0e1012',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#141619', symbolColor: '#d0d3d7', height: 68 },
    autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => { if (url !== entryURL) event.preventDefault(); });
  win.once('ready-to-show', () => win.show());
  win.loadFile(entry);
}
if (!singleInstance) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(() => {
    const file = path.join(app.getPath('userData'), 'vault.json');
    handle('vault:read', () => readEncrypted(file));
    handle('vault:write', request => writeEncrypted(file, request));
    handle('vault:decrypt-legacy', decryptLegacy);
    handle('clipboard:copy', secret => {
      if (typeof secret !== 'string' || secret.length > 16384) throw new Error('密钥内容有误');
      clipboard.writeText(secret); copied = secret; clearTimeout(timer);
      timer = setTimeout(clearCopied, 30000);
    });
    handle('backup:export', async text => {
      validateEncrypted(text);
      const result = await dialog.showSaveDialog(win, {
        defaultPath: `keySaver-backup-${new Date().toLocaleDateString('sv-SE')}.keysaver`,
        filters: [{ name: 'keySaver 加密备份', extensions: ['keysaver'] }],
      });
      if (result.canceled) return false;
      fs.writeFileSync(result.filePath, text, 'utf8'); return true;
    });
    handle('backup:open', async () => {
      const result = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'keySaver 加密备份', extensions: ['keysaver', 'json'] }] });
      if (result.canceled) return null;
      const selected = result.filePaths[0];
      if (fs.statSync(selected).size > MAX_SIZE) throw new Error('文件大小不能超过 15 MB');
      return fs.readFileSync(selected, 'utf8');
    });
    createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', clearCopied);
}
