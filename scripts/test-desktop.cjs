const { _electron: electron, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'keysaver-desktop-'));
const vaultFile = path.join(directory, 'vault.json');
const password = 'old123';
const secret = 'sk-fake-desktop-private-001';
const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
const key = crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const records = [{ id: 'legacy-id', name: 'OpenAI 旧版配置', tags: ['原有标签'], note: '原有备注', platform: 'OpenAI', expires: '2027-01-01', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-02-01T00:00:00Z', keys: [{ label: '原有主密钥', value: secret }, { label: '原有备用', value: 'sk-fake-backup-002' }] }];
const data = Buffer.concat([cipher.update(JSON.stringify(records)), cipher.final()]);
const legacy = JSON.stringify({ app: 'keySaver', version: 1, kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') }, null, 2);
fs.writeFileSync(vaultFile, legacy);
const legacyBackup = path.join(directory, 'old.keysaver'); fs.writeFileSync(legacyBackup, legacy);
const backup = path.join(directory, 'export.keysaver');

(async () => {
  let app, originalClipboard;
  try {
    const env = { ...process.env, KEYSAVER_TEST_DATA: directory };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await electron.launch({ executablePath: process.env.KEYSAVER_ELECTRON || require('electron'), args: [root], env });
    const page = await app.firstWindow();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    originalClipboard = await app.evaluate(({ clipboard }) => clipboard.readText());
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
    await expect(page.locator('.desktop-app .topbar')).toHaveCSS('-webkit-app-region', 'drag');
    await expect(page.getByRole('button', { name: '导入备份', exact: true })).toHaveCSS('-webkit-app-region', 'no-drag');
    await expect.poll(() => page.evaluate(() => navigator.windowControlsOverlay?.visible)).toBe(true);
    const titlebar = await page.evaluate(() => {
      const rect = navigator.windowControlsOverlay.getTitlebarAreaRect();
      return { width: rect.width, height: rect.height, viewport: innerWidth, contentRight: document.querySelector('.topbar-actions').getBoundingClientRect().right };
    });
    assert(titlebar.height > 0 && titlebar.width < titlebar.viewport, 'Native controls must overlay the page');
    assert(titlebar.contentRight <= titlebar.width, 'Page actions must stay clear of native window buttons');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize());
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized())).toBe(true);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize());
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized())).toBe(false);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized())).toBe(true);
    await app.evaluate(({ BrowserWindow }) => { const window = BrowserWindow.getAllWindows()[0]; window.restore(); window.focus(); });

    await expect(page.getByRole('heading', { name: '解锁保险库', exact: true })).toBeVisible();
    await page.getByLabel('主密码', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: '解锁保险库', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('主密码错误');
    assert.equal(fs.readFileSync(vaultFile, 'utf8'), legacy);
    await page.getByLabel('主密码', { exact: true }).fill(password);
    await page.getByRole('button', { name: '解锁保险库', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'OpenAI 旧版配置', exact: true })).toBeVisible();
    await expect(page.locator('.key-row')).toHaveCount(2);
    assert.equal(fs.readFileSync(`${vaultFile}.legacy.bak`, 'utf8'), legacy);
    const encrypted = fs.readFileSync(vaultFile, 'utf8');
    assert.equal(JSON.parse(encrypted).kdf, 'PBKDF2-SHA256');
    assert(!encrypted.includes(secret));
    assert.equal(await page.evaluate(() => localStorage.getItem('keysaver.vault.v1')), null);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(780, 660));
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(780);
    const compactHeader = await page.evaluate(() => ({
      navRight: document.querySelector('.main-nav').getBoundingClientRect().right,
      actionsLeft: document.querySelector('.topbar-actions').getBoundingClientRect().left,
      actionsRight: document.querySelector('.topbar-actions').getBoundingClientRect().right,
      nativeStart: navigator.windowControlsOverlay.getTitlebarAreaRect().width,
      overflow: document.body.scrollWidth > innerWidth,
    }));
    assert(compactHeader.navRight <= compactHeader.actionsLeft, 'Navigation must not overlap actions at minimum width');
    assert(compactHeader.actionsRight <= compactHeader.nativeStart, 'Native controls must remain clear at minimum width');
    assert(!compactHeader.overflow, 'Minimum desktop window must not overflow');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1320, 880));
    await page.getByRole('button', { name: '新建配置', exact: true }).click();
    await page.getByLabel('配置名称', { exact: true }).fill('新配置');
    await page.getByLabel('密钥名称 1', { exact: true }).fill('新的具名密钥');
    await page.getByLabel('API Key 1', { exact: true }).fill('sk-new-private-003');
    await page.getByRole('button', { name: '创建配置', exact: true }).click();
    await expect(page.locator('.key-row')).toHaveCount(3);
    await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }); }, backup);
    await page.getByRole('button', { name: '导出备份', exact: true }).click();
    await expect.poll(() => fs.existsSync(backup)).toBe(true);
    assert(!fs.readFileSync(backup, 'utf8').includes(secret));
    await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, legacyBackup);
    await page.getByRole('button', { name: '导入备份', exact: true }).click();
    await page.getByLabel('备份的主密码', { exact: true }).fill(password);
    await page.getByRole('button', { name: '解锁并合并备份', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('备份已合并');
    await expect(page.locator('.key-row')).toHaveCount(3);
    await page.getByRole('button', { name: '配置操作 OpenAI 旧版配置', exact: true }).click();
    await page.getByRole('button', { name: '编辑配置', exact: true }).click();
    await expect(page.getByLabel('配置名称', { exact: true })).toHaveValue('OpenAI 旧版配置');
    await page.screenshot({ path: path.join(root, 'test-results', 'keysaver-desktop-dialog.png') });
    await page.getByRole('button', { name: '取消', exact: true }).click();
    // Exercise the actual native cleanup callback without waiting 30 seconds.
    await app.evaluate(() => {
      globalThis.nativeSetTimeout = globalThis.setTimeout;
      globalThis.setTimeout = (fn, ms, ...args) => globalThis.nativeSetTimeout(fn, ms === 30000 ? 300 : ms, ...args);
    });
    await page.getByRole('button', { name: '复制 原有主密钥 密钥', exact: true }).click();
    assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), secret);
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('');
    await page.getByRole('button', { name: '复制 原有主密钥 密钥', exact: true }).click();
    await app.evaluate(({ clipboard }) => clipboard.writeText('unrelated clipboard value'));
    await page.waitForTimeout(400);
    assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), 'unrelated clipboard value');
    await app.evaluate(() => { globalThis.setTimeout = globalThis.nativeSetTimeout; });
    await page.reload();
    await expect(page.getByRole('heading', { name: '解锁保险库', exact: true })).toBeVisible();
    await page.getByLabel('主密码', { exact: true }).fill(password);
    await page.getByRole('button', { name: '解锁保险库', exact: true }).click();
    await expect(page.locator('.key-row')).toHaveCount(3);
    await page.getByRole('button', { name: '暂停动态背景', exact: true }).click();
    await expect(page.locator('.orb-mint')).toHaveCSS('animation-play-state', 'paused');
    await page.screenshot({ path: path.join(root, 'test-results', 'keysaver-electron.png') });
    assert.deepEqual(errors, []);
    console.log('Desktop passed: legacy migration, encrypted file persistence, multi-key panels, native backup merge/export, clipboard cleanup, reload, motion control and native controls integrated into the draggable header.');
  } finally {
    if (app) {
      if (originalClipboard !== undefined) await app.evaluate(({ clipboard }, value) => clipboard.writeText(value), originalClipboard).catch(() => {});
      await app.close();
    }
    fs.rmSync(directory, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
