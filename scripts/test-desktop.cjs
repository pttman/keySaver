const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
fs.mkdirSync(path.join(root, 'test-results'), { recursive: true });
const directory = fs.mkdtempSync(path.join(root, 'test-results', 'keysaver-desktop-'));
const { spawn, execFileSync } = require('node:child_process');
const vaultFile = path.join(directory, 'keysaver', 'vault.json');
fs.mkdirSync(path.dirname(vaultFile));
const profile = path.join(directory, 'profile');
const exe = path.join(root, 'release', 'tauri', 'keySaver.exe');
const password = 'old123';
const secret = 'sk-fake-desktop-private-001';
const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
const key = crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const records = [{ id: 'legacy-id', name: 'OpenAI 旧版配置', tags: ['原有标签'], note: '原有备注', platform: 'OpenAI', expires: '2027-01-01', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-02-01T00:00:00Z', keys: [{ label: '原有主密钥', value: secret }, { label: '原有备用', value: 'sk-fake-backup-002' }] }];
const data = Buffer.concat([cipher.update(JSON.stringify(records)), cipher.final()]);
const legacy = JSON.stringify({ app: 'keySaver', version: 1, kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') }, null, 2);
fs.writeFileSync(vaultFile, legacy);


(async () => {
  const app = spawn(exe, [], { windowsHide: true, env: {
    ...process.env, APPDATA: directory, WEBVIEW2_USER_DATA_FOLDER: profile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0',
  }});
  let browser;
  try {
    const portFile = path.join(profile, 'EBWebView', 'DevToolsActivePort');
    await expect.poll(() => fs.existsSync(portFile), { timeout: 15000 }).toBe(true);
    const port = fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    await expect.poll(() => browser.contexts()[0].pages().length).toBeGreaterThan(0);
    const page = browser.contexts()[0].pages()[0];
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.waitForSelector('.desktop-app', { timeout: 6000 });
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
    // Verify the old one-key record shape as well as modern named-key records.
    const singleIv = crypto.randomBytes(12);
    const single = crypto.createCipheriv('aes-256-gcm', key, singleIv);
    const oldBytes = Buffer.concat([single.update(JSON.stringify([{ key: secret }])), single.final()]);
    const singleFile = { ...JSON.parse(legacy), iv: singleIv.toString('base64'), tag: single.getAuthTag().toString('base64'), data: oldBytes.toString('base64') };
    const migrated = await page.evaluate(args => window.__TAURI__.core.invoke('decrypt_legacy', args), { envelope: singleFile, password });
    assert.deepEqual(migrated, [{ keys: [{ label: '', value: secret }] }]);
    const initialWidth = await page.evaluate(() => innerWidth);
    const windowButton = name => page.getByRole('button', { name, exact: true });
    await windowButton('最大化或还原').click();
    await expect.poll(() => page.evaluate(() => innerWidth)).not.toBe(initialWidth);
    await windowButton('最大化或还原').click();
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(initialWidth);
    await page.screenshot({ path: path.join(root, 'test-results', 'keysaver-tauri.png'), scale: 'css' });
    await page.getByRole('button', { name: '新建配置', exact: true }).click();
    await page.getByLabel('配置名称', { exact: true }).fill('新配置');
    await page.getByLabel('密钥名称 1', { exact: true }).fill('新的具名密钥');
    await page.getByLabel('API Key 1', { exact: true }).fill('sk-new-private-003');
    await page.getByRole('button', { name: '创建配置', exact: true }).click();
    await expect(page.locator('.key-row')).toHaveCount(3);
    // Feed a legacy backup directly through the file input. No native dialogs in tests.
    await page.getByLabel('导入加密备份').setInputFiles({
      name: 'legacy.keysaver', mimeType: 'application/json', buffer: Buffer.from(legacy)
    });
    await page.getByLabel('备份的主密码', { exact: true }).fill(password);
    await page.getByRole('button', { name: '解锁并合并备份', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('备份已合并');
    await expect(page.locator('.key-row')).toHaveCount(3);
    await page.getByRole('button', { name: '配置操作 OpenAI 旧版配置', exact: true }).click();
    await page.getByRole('button', { name: '编辑配置', exact: true }).click();
    await expect(page.getByLabel('配置名称', { exact: true })).toHaveValue('OpenAI 旧版配置');
    await page.screenshot({ path: path.join(root, 'test-results', 'keysaver-tauri-dialog.png'), scale: 'css' });
    await page.getByRole('button', { name: '取消', exact: true }).click();

    await page.reload();
    await page.getByLabel('主密码', { exact: true }).fill(password);
    await windowButton('解锁保险库').click();
    await expect(page.locator('.key-row')).toHaveCount(3);
    await windowButton('暂停动态背景').click();
    await expect(page.locator('.orb-mint')).toHaveCSS('animation-play-state', 'paused');
    assert.deepEqual(errors, []);
    console.log('Tauri migration, window controls, backup merge and reload passed');
    if (process.env.KEYSAVER_TEST_CLIPBOARD === '1') {
      const readClipboard = () => execFileSync('powershell.exe', [
        '-NoProfile', '-Command', '[Console]::Write((Get-Clipboard -Raw))'
      ], { windowsHide: true, encoding: 'utf8' });
      const copy = async () => {
        await windowButton('复制 原有主密钥 密钥').click();
        await expect(page.getByRole('status')).toContainText('已复制');
      };
      await copy();
      await expect.poll(() => readClipboard() === secret).toBe(true);
      await expect.poll(() => readClipboard() === '', { timeout: 36000, intervals: [29000, 1000] }).toBe(true);
      console.log('Clipboard timeout verified');
      await copy();
      await expect.poll(() => readClipboard() === secret, { timeout: 10000 }).toBe(true);
      await windowButton('关闭窗口').click();
      await expect.poll(() => app.exitCode).toBe(0);
      assert(readClipboard() === '');
      console.log('Windows clipboard timeout and cleanup on exit passed');
    }
  } finally {
    await browser?.close().catch(() => {});
    if (app.exitCode === null) app.kill();
    await new Promise(r => setTimeout(r, 600));
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
