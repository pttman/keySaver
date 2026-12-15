import { test, expect } from '@playwright/test';

test('list view persists, keeps filtering and fits a narrow viewport', async ({ page }) => {
  await page.goto('/');
  const list = page.getByRole('button', { name: '列表视图' });
  const cards = page.getByRole('button', { name: '卡片视图' });
  await expect(cards).toHaveAttribute('aria-pressed', 'true');
  await list.click();
  await page.reload();
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.list-view .key-row')).toHaveCount(12);
  await page.screenshot({ path: 'test-results/keysaver-list.png', fullPage: true, animations: 'disabled' });

  for (const width of [1024, 780, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width);
  }
  await page.getByLabel('使用环境筛选').selectOption('生产环境');
  await cards.click();
  await expect(page.locator('.key-row')).toHaveCount(6);
  await page.getByLabel('搜索配置和密钥').fill('no-such-service');
  await page.getByRole('button', { name: '清除筛选' }).click();
  await expect(page.locator('.key-row')).toHaveCount(12);
});
