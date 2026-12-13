const { randomUUID } = require('node:crypto');
const { expect } = require('@playwright/test');

function uniqueSuffix() {
  return randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
}

async function registerCustomer(page, { name = 'E2E Customer', email } = {}) {
  const userEmail = email || `customer-${uniqueSuffix().toLowerCase()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(userEmail);
  await page.getByLabel('Password').fill('CustomerPass123!');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Events in your city' })).toBeVisible();
  return userEmail;
}

async function loginAdmin(page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.ADMIN_EMAIL);
  await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Events in your city' })).toBeVisible();
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByRole('heading', { name: 'Manage events' })).toBeVisible();
}

async function bookEvent(page, eventName, tickets = 1) {
  const card = page.getByRole('article', { name: `${eventName} event` });
  await card.getByRole('button', { name: 'Book' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: `Book ${eventName}` })).toBeVisible();
  if (tickets !== 1) await dialog.getByRole('spinbutton', { name: 'Tickets' }).fill(String(tickets));
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(dialog.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
  return dialog;
}

async function fillEventForm(page, event) {
  await page.getByLabel('Event code').fill(event.eventCode);
  await page.getByLabel('Name').fill(event.name);
  await page.getByLabel('Venue').fill(event.venue || 'E2E Hall');
  await page.getByLabel('Category').fill(event.category || 'Theatre');
  await page.getByLabel('Starts at').fill(event.startsAtLocal || '2099-06-15T18:00');
  await page.getByLabel('Price in rupees').fill(event.priceRupees || '50.00');
  if (event.capacity !== undefined) await page.getByLabel('Capacity').fill(String(event.capacity));
}

module.exports = { bookEvent, fillEventForm, loginAdmin, registerCustomer, uniqueSuffix };
