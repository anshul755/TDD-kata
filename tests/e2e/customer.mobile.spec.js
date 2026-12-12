const { test, expect } = require('@playwright/test');
const { seedEvent } = require('./seed');
const { bookEvent, registerCustomer, uniqueSuffix } = require('./flow-helpers');

test('mobile customer journey has no horizontal overflow', async ({ page }) => {
  const suffix = uniqueSuffix();
  const eventName = `E2E Mobile ${suffix}`;
  await seedEvent({
    eventCode: `MOB${suffix}`,
    name: eventName,
    unitPriceMinor: 12500,
    capacity: 4,
    availableSeats: 4,
  });

  await registerCustomer(page);
  await expect(page.getByRole('article', { name: `${eventName} event` })).toBeVisible();
  let width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: innerWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);

  const dialog = await bookEvent(page, eventName, 1);
  await expect(dialog).toContainText('₹125.00');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByRole('article', { name: `${eventName} booking` })).toBeVisible();
  width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: innerWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);

  await page.getByRole('article', { name: `${eventName} booking` })
    .getByRole('button', { name: `Cancel booking for ${eventName}` }).click();
  const cancelDialog = page.getByRole('dialog');
  await cancelDialog.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByRole('status')).toContainText(`${eventName} booking cancelled.`);
  width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: innerWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);
});
