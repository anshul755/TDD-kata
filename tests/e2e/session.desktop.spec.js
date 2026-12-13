const { randomUUID } = require('node:crypto');
const { test, expect } = require('@playwright/test');

test('refresh preserves a browser login until explicit logout', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Session Test');
  await page.getByLabel('Email', { exact: true }).fill('session-' + randomUUID() + '@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Demo' + randomUUID() + '1');
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/events$/);
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page).toHaveURL(/\/bookings$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: /your bookings/i })).toBeVisible();
  await page.getByRole('button', { name: /log out/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/bookings');
  await expect(page).toHaveURL(/\/login$/);
});
