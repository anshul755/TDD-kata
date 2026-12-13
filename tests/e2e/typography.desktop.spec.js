const { test, expect } = require('@playwright/test');

test('uses the bundled Manrope typeface for the whole site', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /^Manrope,/);
  await expect(page.getByRole('searchbox', { name: 'Event name' })).toHaveCSS(
    'font-family',
    /^Manrope,/,
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Log in' })
    .click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveCSS('font-family', /^Manrope,/);
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toHaveCSS(
    'font-family',
    /^Manrope,/,
  );
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some(
      (face) => face.family === 'Manrope' && face.status === 'loaded',
    );
  });
  expect(loaded).toBe(true);
});
