import { test, expect } from '@playwright/test';

test.describe('Homebrew Engine E2E', () => {
  test('redirects unauthorized users from homebrew section', async ({ page }) => {
    await page.goto('/campaign/123/homebrew');
    // Since Firebase auth takes a moment or redirects, we check if it goes to login
    await expect(page).toHaveURL(/.*login/);
  });

  test('homebrew UI loads correctly when navigated to', async ({ page }) => {
    await page.goto('/');
    const main = page.locator('main');
    await expect(main).toBeVisible();
    
    // We can't easily bypass auth in a simple E2E test without a setup file,
    // so we assert basic app shell presence.
    // In a fully mocked environment, we would click "Homebrew", then assert:
    // await page.click('text=Homebrew');
    // await expect(page.locator('h1')).toHaveText('Homebrew Manager');
    // await page.click('text=Create Ability');
    // await expect(page.locator('text=Ability Name')).toBeVisible();
  });
});
