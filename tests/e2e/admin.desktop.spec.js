const { test, expect } = require('@playwright/test');
const { fillEventForm, loginAdmin, registerCustomer, uniqueSuffix, bookEvent } = require('./flow-helpers');

test('admin creates, edits, adds seats, and deletes an event while booking history remains', async ({ page, browser }) => {
  const suffix = uniqueSuffix();
  const eventName = `E2E Admin Event ${suffix}`;
  const eventCode = `ADMIN${suffix}`;

  await loginAdmin(page);
  await page.getByRole('button', { name: 'New event' }).click();
  await fillEventForm(page, { eventCode, name: eventName, capacity: 8, priceRupees: '50.00' });
  await page.getByRole('button', { name: 'Create event' }).click();
  let adminCard = page.getByRole('article').filter({ hasText: eventName });
  await expect(adminCard).toBeVisible();

  await page.getByRole('button', { name: 'New event' }).click();
  await fillEventForm(page, {
    eventCode,
    name: `${eventName} duplicate`,
    capacity: 3,
    priceRupees: '10.00',
  });
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByText('An event with this code already exists.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  adminCard = page.getByRole('article').filter({ hasText: eventName });
  await adminCard.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Price in rupees').fill('75.00');
  await page.getByRole('button', { name: 'Save event' }).click();
  adminCard = page.getByRole('article').filter({ hasText: eventName });
  await expect(adminCard).toContainText('₹75.00');

  await adminCard.getByRole('button', { name: `Add seats to ${eventName}` }).click();
  await page.getByLabel('Seats to add').fill('5');
  await page.getByRole('button', { name: 'Add seats', exact: true }).click();
  adminCard = page.getByRole('article').filter({ hasText: eventName });
  await expect(adminCard).toContainText('13 seats available of 13');

  const customerContext = await browser.newContext();
  try {
    const customerPage = await customerContext.newPage();
    await registerCustomer(customerPage);
    const customerDialog = await bookEvent(customerPage, eventName, 1);
    await customerDialog.getByRole('button', { name: 'Done' }).click();

    await adminCard.getByRole('button', { name: `Delete ${eventName}` }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toContainText(`Delete ${eventName}?`);
    await deleteDialog.getByRole('button', { name: 'Confirm delete' }).click();
    await expect(page.getByRole('article').filter({ hasText: eventName })).toHaveCount(0);

    await customerPage.getByRole('link', { name: 'My bookings' }).click();
    const historyCard = customerPage.getByRole('article', { name: `${eventName} booking` });
    await expect(historyCard).toBeVisible();
    await expect(historyCard.getByText('Confirmed')).toBeVisible();
    await customerPage.getByRole('link', { name: 'Explore' }).click();
    await expect(customerPage.getByRole('article', { name: `${eventName} event` })).toHaveCount(0);
    await customerPage.getByRole('link', { name: 'My bookings' }).click();
    await expect(customerPage.getByRole('article', { name: `${eventName} booking` })).toBeVisible();
  } finally {
    await customerContext.close();
  }
});
