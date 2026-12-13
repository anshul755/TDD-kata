const { test, expect } = require('@playwright/test');

test('browses categories with the rail controls and applies a keyboard-selected filter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      json: { accessToken: 'ui-test', user: { id: 'test', role: 'customer' } },
    }),
  );
  await page.route('**/api/events**', (route) =>
    route.fulfill({
      json: { items: [], total: 0, page: 1, pageSize: 20 },
    }),
  );
  await page.goto('/events');
  const rail = page.getByRole('navigation', { name: 'Event categories' });
  const previous = rail.getByRole('button', { name: 'Scroll categories left' });
  const next = rail.getByRole('button', { name: 'Scroll categories right' });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(previous).toBeEnabled();
  const concerts = rail.getByRole('button', { name: 'Concerts' });
  await concerts.focus();
  await page.keyboard.press('End');
  const experiences = rail.getByRole('button', { name: 'Experiences' });
  await expect(experiences).toBeFocused();
  await expect(next).toBeDisabled();
  const search = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get('category') === 'Experiences',
  );
  await page.keyboard.press('Enter');
  await search;
  await expect(experiences).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/category=Experiences/);
  await previous.click();
  await expect(next).toBeEnabled();
});
