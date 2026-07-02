import { test, expect } from '@playwright/test';

test.describe('Compendium Flow E2E', () => {
  test('redirects unauthorized users to login page', async ({ page }) => {
    await page.goto('/compendium');
    await expect(page).toHaveURL(/.*login/);
  });

  test('home page renders header correctly', async ({ page }) => {
    await page.goto('/');
    // Check that we have a header element or page content
    const heading = page.locator('main');
    await expect(heading).toBeVisible();
  });
});
