import { test, expect } from '@playwright/test';

const password = 'test-password-123';
const secret = 'sk-test-private-928371024';
const secondSecret = 'sk-production-private-444444';
const config = page => page.getByRole('article', { name: '项目配置 配置', exact: true });
async function setup(page) {
  await page.goto('/');
  await page.getByRole('button', { name: '创建我的保险库', exact: true }).click();
  await page.getByLabel('设置主密码', { exact: true }).fill(password);
  await page.getByLabel('确认主密码', { exact: true }).fill(password);
  await page.getByRole('dialog').getByRole('button', { name: '创建保险库', exact: true }).click();
  await expect(page.getByRole('heading', { name: '暂无配置' })).toBeVisible();
}
async function createGroup(page, name = '项目配置', keys = true) {
  await page.getByRole('button', { name: '新建配置', exact: true }).click();
  await page.getByLabel('配置名称', { exact: true }).fill(name);
  await page.getByLabel('Base URL').fill('https://api.example.com/v1');
  if (keys) {
    await page.getByLabel('密钥名称 1', { exact: true }).fill('开发主密钥');
    await page.getByLabel('API Key 1', { exact: true }).fill(secret);
    await page.getByRole('button', { name: '添加一条', exact: true }).click();
    await page.getByLabel('密钥名称 2', { exact: true }).fill('线上密钥');
    await page.getByLabel('API Key 2', { exact: true }).fill(secondSecret);
  }
  await page.getByRole('button', { name: '创建配置', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
async function keyMenu(page, name = '开发主密钥') { await page.getByRole('button', { name: `密钥操作 ${name}`, exact: true }).click(); }
async function groupMenu(page, name = '项目配置') { await page.getByRole('button', { name: `配置操作 ${name}`, exact: true }).click(); }
async function unlock(page, pwd = password) { await page.getByLabel('主密码', { exact: true }).fill(pwd); await page.getByRole('button', { name: '解锁保险库', exact: true }).click(); }
async function navigate(page, name) { await page.getByRole('navigation', { name: '主要导航' }).getByRole('button', { name, exact: false }).click(); }

test('compact dashboard keeps named keys, search and environment filters without removed navigation', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('.config-card')).toHaveCount(6);
  await expect(page.locator('.key-row')).toHaveCount(12);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(page.getByRole('heading', { name: '个人开发', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/keysaver-desktop.png', fullPage: true, animations: 'disabled' });
  await expect(page.getByRole('navigation', { name: '主要导航' }).getByRole('button')).toHaveCount(3);
  await expect(page.getByRole('navigation', { name: '分类导航' })).toHaveCount(0);
  await expect(page.locator('.space-label, .category-heading, .group-star')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(收藏|归档|取消收藏|取消归档)/ })).toHaveCount(0);
  await page.getByRole('combobox', { name: '使用环境筛选' }).selectOption('生产环境');
  await expect(page.locator('.key-row')).toHaveCount(6);
  await page.getByRole('combobox', { name: '使用环境筛选' }).selectOption('全部环境');
  await page.getByRole('textbox', { name: '搜索配置和密钥' }).fill('团队共享');
  await expect(page.locator('.config-card')).toHaveCount(1);
  await expect(page.locator('.key-row')).toHaveCount(1);
  await page.getByRole('button', { name: '清除搜索' }).click();
  await navigate(page, '最近使用');
  await expect(page.locator('.key-row').first()).toBeVisible();
  await navigate(page, '全部配置');
  await expect(page.locator('.sidebar, .brand, .brand-logo')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
  await page.screenshot({ path: 'test-results/keysaver-mobile.png', fullPage: true, animations: 'disabled' });
  await navigate(page, '最近使用');
  await expect(page.locator('.key-row').first()).toBeVisible();
  await navigate(page, '全部配置');
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width);
  }
  expect(errors).toEqual([]);
});

test('animated background can be paused, persists preference, and respects reduced motion', async ({ page }) => {
  await page.goto('/');
  const orb = page.locator('.orb-mint');
  await expect(orb).toHaveCSS('animation-play-state', 'running');
  const original = await orb.evaluate(el => getComputedStyle(el).transform);
  await expect.poll(() => orb.evaluate(el => getComputedStyle(el).transform)).not.toBe(original);
  await page.getByRole('button', { name: '暂停动态背景', exact: true }).click();
  await expect(orb).toHaveCSS('animation-play-state', 'paused');
  await page.reload();
  await expect(orb).toHaveCSS('animation-play-state', 'paused');
  await page.getByRole('button', { name: '开启动态背景', exact: true }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(orb).toHaveCSS('animation-name', 'none');
});

test('create multiple named keys atomically, add more, copy, edit, encrypt, lock and reload', async ({ page }) => {
  await setup(page); await createGroup(page);
  await expect(config(page).locator('.key-row')).toHaveCount(2);
  await page.getByRole('button', { name: '添加密钥到 项目配置', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('备用密钥');
  await page.getByLabel('API Key', { exact: true }).fill('sk-backup-private-123');
  await page.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(config(page).locator('.key-row')).toHaveCount(3);
  const stored = await page.evaluate(() => localStorage.getItem('keysaver.vault.v1'));
  expect(stored).not.toContain(secret); expect(stored).not.toContain('项目配置'); expect(stored).not.toContain(password);
  await page.getByRole('button', { name: '复制 开发主密钥 密钥', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(secret);
  await page.getByRole('button', { name: '显示 开发主密钥 密钥', exact: true }).click();
  await expect(page.locator('.secret-text.visible')).toHaveText(secret);
  await keyMenu(page); await page.getByRole('button', { name: '编辑密钥', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('新的密钥名称');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByRole('heading', { name: '新的密钥名称', exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole('heading', { name: '解锁保险库', exact: true })).toBeVisible();
  await unlock(page, 'wrong-password'); await expect(page.getByRole('alert')).toContainText('主密码不正确');
  await unlock(page); await expect(config(page).locator('.key-row')).toHaveCount(3);
});

test('rename configurations, move keys between panels, and preserve metadata', async ({ page }) => {
  await setup(page); await createGroup(page); await createGroup(page, '第二个配置', false);
  await keyMenu(page); await page.getByRole('button', { name: '编辑密钥', exact: true }).click();
  await page.getByLabel('所属配置').selectOption({ label: '第二个配置' });
  await page.getByRole('combobox', { name: '使用环境', exact: true }).selectOption('生产环境');
  await page.getByLabel('备注', { exact: true }).fill('跨配置移动');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(config(page).locator('.key-row')).toHaveCount(1);
  await expect(page.getByRole('article', { name: '第二个配置 配置', exact: true }).locator('.key-row')).toHaveCount(1);
  await groupMenu(page, '第二个配置'); await page.getByRole('button', { name: '编辑配置', exact: true }).click();
  await page.getByLabel('配置名称').fill('已重命名配置');
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(page.getByRole('article', { name: '已重命名配置 配置', exact: true }).getByRole('heading', { name: '开发主密钥' })).toBeVisible();
  await page.getByRole('textbox', { name: '搜索配置和密钥' }).fill('跨配置移动');
  await expect(page.locator('.key-row')).toHaveCount(1);
});

test('configuration delete, restore and permanent delete preserve child keys', async ({ page }) => {
  await setup(page); await createGroup(page); await groupMenu(page);
  await page.getByRole('button', { name: '删除配置', exact: true }).click();
  await navigate(page, '回收站'); await expect(config(page).locator('.key-row')).toHaveCount(2);
  await config(page).getByRole('button', { name: '恢复配置', exact: true }).click();
  await navigate(page, '全部配置'); await expect(config(page).locator('.key-row')).toHaveCount(2);
  await groupMenu(page); await page.getByRole('button', { name: '删除配置', exact: true }).click();
  await navigate(page, '回收站'); await groupMenu(page); await page.getByRole('button', { name: '永久删除配置', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('2 把密钥');
  await page.getByRole('button', { name: '永久删除', exact: true }).click();
  await expect(page.locator('.config-card')).toHaveCount(0);
});

test('individual key trash, restore and delete do not affect siblings', async ({ page }) => {
  await setup(page); await createGroup(page);
  await keyMenu(page); await page.getByRole('button', { name: '删除密钥', exact: true }).click();
  await navigate(page, '回收站'); await keyMenu(page); await page.getByRole('button', { name: '恢复密钥', exact: true }).click();
  await navigate(page, '全部配置'); await expect(config(page).locator('.key-row')).toHaveCount(2);
  await keyMenu(page); await page.getByRole('button', { name: '删除密钥', exact: true }).click();
  await navigate(page, '回收站'); await keyMenu(page); await page.getByRole('button', { name: '永久删除密钥', exact: true }).click();
  await page.getByRole('button', { name: '永久删除', exact: true }).click();
  await navigate(page, '全部配置'); await expect(config(page).locator('.key-row')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: '线上密钥', exact: true })).toBeVisible();
});

test('encrypted backup retains configurations and all keys, password rotation works', async ({ page }) => {
  await setup(page); await createGroup(page);
  const promise = page.waitForEvent('download'); await page.getByRole('button', { name: '导出备份', exact: true }).click();
  const download = await promise; const file = await download.path();
  await page.getByLabel('导入加密备份', { exact: true }).setInputFiles(file);
  await page.getByLabel('备份的主密码', { exact: true }).fill('wrong-password');
  await page.getByRole('checkbox').check(); await page.getByRole('button', { name: '解锁并恢复备份', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('主密码不正确');
  await page.getByLabel('备份的主密码', { exact: true }).fill(password); await page.getByRole('button', { name: '解锁并恢复备份', exact: true }).click();
  await expect(config(page).locator('.key-row')).toHaveCount(2);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByLabel('当前主密码', { exact: true }).fill(password);
  await page.getByLabel('新主密码', { exact: true }).fill('new-password-456');
  await page.getByLabel('确认新主密码', { exact: true }).fill('new-password-456');
  await page.getByRole('button', { name: '更新主密码', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '锁定保险库', exact: true }).click();
  await unlock(page, password); await expect(page.getByRole('alert')).toContainText('主密码不正确');
  await unlock(page, 'new-password-456'); await expect(config(page).locator('.key-row')).toHaveCount(2);
});

test('cross-tab changes lock stale pages and timers hide secrets and lock the vault', async ({ page, context }) => {
  await setup(page); await createGroup(page);
  const other = await context.newPage(); await other.goto('/'); await unlock(other);
  await groupMenu(other); await other.getByRole('button', { name: '编辑配置', exact: true }).click();
  await other.getByLabel('配置名称', { exact: true }).fill('更新后的配置');
  await other.getByRole('button', { name: '保存配置', exact: true }).click();
  await expect(page.getByRole('heading', { name: '解锁保险库', exact: true })).toBeVisible();
  await unlock(page); await expect(page.getByRole('heading', { name: '更新后的配置', exact: true })).toBeVisible();
  await page.clock.install(); await page.getByRole('button', { name: '显示 开发主密钥 密钥', exact: true }).click();
  await expect(page.locator('.secret-text.visible')).toHaveText(secret);
  await page.clock.fastForward(16000); await expect(page.locator('.secret-text.visible')).toHaveCount(0);
  await page.clock.fastForward(300000); await expect(page.getByRole('heading', { name: '解锁保险库', exact: true })).toBeVisible();
});

test('legacy flat vaults migrate into groups without losing names or keys', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async ({ password, secret }) => {
    const { createVault } = await import('/src/vault.js');
    const entry = { id: 'legacy-1', name: '旧版密钥', secret, provider: 'openai', category: 'AI 模型', environment: '开发环境', notes: '旧版备注', url: '', tags: ['旧版'], favorite: true, status: 'active', createdAt: new Date().toISOString(), expiresAt: '', lastUsedAt: null };
    const { envelope } = await createVault(password, { entries: [entry, { ...entry, id: 'legacy-2', name: '旧版备用' }] });
    localStorage.setItem('keysaver.vault.v1', JSON.stringify(envelope));
  }, { password, secret });
  await page.reload(); await unlock(page);
  await expect(page.locator('.config-card')).toHaveCount(1); await expect(page.locator('.key-row')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: '旧版密钥', exact: true })).toBeVisible();
  await groupMenu(page, 'OpenAI'); await page.getByRole('button', { name: '编辑配置', exact: true }).click();
  await page.getByRole('button', { name: '保存配置', exact: true }).click();
  await page.reload(); await unlock(page); await expect(page.locator('.key-row')).toHaveCount(2);
});

test('previously archived configurations and keys remain usable in the simplified layout', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async ({ password, secret }) => {
    const { createVault } = await import('/src/vault.js');
    const stamp = new Date().toISOString();
    const group = { id: 'archived-group', name: '旧归档配置', provider: 'openai', category: 'AI 模型', baseUrl: '', favorite: true, status: 'archived', createdAt: stamp };
    const key = { id: 'archived-key', groupId: group.id, name: '旧归档密钥', secret, provider: 'openai', category: 'AI 模型', environment: '开发环境', notes: '', url: '', tags: [], favorite: true, status: 'archived', createdAt: stamp, expiresAt: '', lastUsedAt: null };
    const { envelope } = await createVault(password, { groups: [group], entries: [key] });
    localStorage.setItem('keysaver.vault.v1', JSON.stringify(envelope));
  }, { password, secret });
  await page.reload(); await unlock(page);
  await expect(page.getByRole('heading', { name: '旧归档密钥', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '添加密钥到 旧归档配置', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('新增密钥');
  await page.getByLabel('API Key', { exact: true }).fill('sk-new-in-old-group');
  await page.getByRole('button', { name: '保存密钥', exact: true }).click();
  await expect(page.locator('.key-row')).toHaveCount(2);
  await keyMenu(page, '旧归档密钥');
  await expect(page.getByRole('button', { name: /^(收藏|归档|取消收藏|取消归档)/ })).toHaveCount(0);
  await page.getByRole('button', { name: '编辑密钥', exact: true }).click();
  await page.getByLabel('密钥名称', { exact: true }).fill('已修改的旧密钥');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByRole('heading', { name: '已修改的旧密钥', exact: true })).toBeVisible();
  await page.reload(); await unlock(page);
  await expect(page.locator('.key-row')).toHaveCount(2);
});

test('corrupt stored data and invalid backups are retained without overwrite', async ({ page }) => {
  await page.goto('/'); await page.evaluate(() => localStorage.setItem('keysaver.vault.v1', '{corrupt-data')); await page.reload();
  await expect(page.getByRole('heading', { name: '保险库需要恢复', exact: true })).toBeVisible();
  await page.getByLabel('导入加密备份', { exact: true }).setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"secret":"not a backup"}') });
  await expect(page.getByRole('status')).toContainText('这不是有效的');
  expect(await page.evaluate(() => localStorage.getItem('keysaver.vault.v1'))).toBe('{corrupt-data');
});
