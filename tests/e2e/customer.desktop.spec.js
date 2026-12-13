const { test, expect } = require('@playwright/test');
const { seedEvent } = require('./seed');
const { bookEvent, registerCustomer, uniqueSuffix } = require('./flow-helpers');

test('customer registers, searches, books, sees history, cancels, and gets seats back', async ({ page }) => {
  const suffix = uniqueSuffix();
  const eventName = `E2E Gala ${suffix}`;
  await seedEvent({
    eventCode: `GALA${suffix}`,
    name: eventName,
    unitPriceMinor: 5000,
    capacity: 6,
    availableSeats: 6,
  });

  await registerCustomer(page);
  await page.getByLabel('Event name').fill(eventName);
  await page.getByLabel('Minimum price').fill('40');
  await page.getByLabel('Maximum price').fill('60');
  const eventCard = page.getByRole('article', { name: `${eventName} event` });
  await expect(eventCard).toBeVisible();
  await expect(page.getByText(/No events found/)).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('name')).toBe(eventName);

  const dialog = await bookEvent(page, eventName, 2);
  await expect(dialog.getByText('₹100.00')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'My bookings' }).click();
  const booking = page.getByRole('article', { name: `${eventName} booking` });
  await expect(booking).toBeVisible();
  await expect(booking.getByText('₹100.00')).toBeVisible();
  await expect(booking.getByText('2', { exact: true })).toBeVisible();

  await booking.getByRole('button', { name: `Cancel booking for ${eventName}` }).click();
  const cancelDialog = page.getByRole('dialog');
  await expect(cancelDialog.getByText(`Cancel 2 tickets for ${eventName}?`)).toBeVisible();
  await cancelDialog.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByRole('status')).toContainText(`${eventName} booking cancelled.`);
  await expect(booking.getByText('Cancelled', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Explore' }).click();
  await expect(page.getByRole('article', { name: `${eventName} event` })).toContainText('Only 6 left');
});

test('customer is forbidden from admin UI and API mutations', async ({ page }) => {
  let accessToken;
  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E Customer');
  await page.getByLabel('Email').fill(`forbidden-${uniqueSuffix().toLowerCase()}@example.test`);
  await page.getByLabel('Password').fill('CustomerPass123!');
  const loginResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Create account' }).click();
  const loginResponse = await loginResponsePromise;
  accessToken = (await loginResponse.json()).accessToken;
  await expect(page.getByRole('heading', { name: 'Events in your city' })).toBeVisible();

  await page.evaluate(() => {
    window.history.pushState({}, '', '/admin');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { name: 'Forbidden' })).toBeVisible();

  const response = await page.request.post('http://localhost:4000/api/events', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      eventCode: `BLOCK${uniqueSuffix()}`,
      name: 'Forbidden event',
      venue: 'E2E Hall',
      category: 'Theatre',
      startsAt: '2099-06-15T18:00:00.000Z',
      unitPriceMinor: 5000,
      capacity: 5,
    },
  });
  expect(response.status()).toBe(403);
  expect((await response.json()).code).toBe('FORBIDDEN');
});

test('sold-out and started events cannot be booked; stale availability is reported after a race', async ({ page, browser }) => {
  const soldOutName = `E2E Sold Out ${uniqueSuffix()}`;
  const raceName = `E2E Last Seat ${uniqueSuffix()}`;
  const startedName = `E2E Started ${uniqueSuffix()}`;
  const startsAt = new Date(Date.now() + 5 * 60_000).toISOString();
  await seedEvent({ eventCode: `SOLD${uniqueSuffix()}`, name: soldOutName, capacity: 1, availableSeats: 0 });
  const raceEvent = await seedEvent({ eventCode: `RACE${uniqueSuffix()}`, name: raceName, capacity: 1, availableSeats: 1 });
  await seedEvent({ eventCode: `START${uniqueSuffix()}`, name: startedName, startsAt, capacity: 2, availableSeats: 2 });

  await registerCustomer(page);
  const soldOutCard = page.getByRole('article', { name: `${soldOutName} event` });
  await expect(soldOutCard.getByRole('button', { name: 'Book' })).toBeDisabled();
  await expect(soldOutCard).toContainText('Sold out');

  const startedCard = page.getByRole('article', { name: `${startedName} event` });
  await expect(startedCard.getByRole('button', { name: 'Book' })).toBeEnabled();
  await page.clock.install({ time: new Date() });
  await page.clock.fastForward(6 * 60_000);
  await page.getByRole('article', { name: `${raceName} event` })
    .getByRole('button', { name: 'Book' }).click();
  await page.keyboard.press('Escape');
  await expect(startedCard.getByRole('button', { name: 'Event started' })).toBeDisabled();

  const firstCard = page.getByRole('article', { name: `${raceName} event` });
  await firstCard.getByRole('button', { name: 'Book' }).click();
  const firstDialog = page.getByRole('dialog');

  const secondContext = await browser.newContext();
  try {
    const secondPage = await secondContext.newPage();
    await registerCustomer(secondPage);
    const secondDialog = await bookEvent(secondPage, raceName, 1);
    await secondDialog.getByRole('button', { name: 'Done' }).click();

    await firstDialog.getByRole('button', { name: 'Confirm booking' }).click();
    await expect(firstDialog.getByRole('alert')).toContainText('Someone just took those seats');
  } finally {
    await secondContext.close();
  }
  expect(raceEvent.availableSeats).toBe(1);
});

test('login token stays out of browser storage', async ({ page }) => {
  await registerCustomer(page);
  const stored = await page.evaluate(() => ({
    localStorage: Object.values(localStorage),
    sessionStorage: Object.values(sessionStorage),
  }));
  expect(JSON.stringify(stored)).not.toMatch(/eyJ[a-zA-Z0-9_-]+\./);
  expect(stored.localStorage).toEqual([]);
  expect(stored.sessionStorage).toEqual([]);
});
