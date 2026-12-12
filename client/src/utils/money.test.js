import { describe, expect, it } from 'vitest';
import { formatMinorToInr } from './money.js';

describe('formatMinorToInr', () => {
  it.each([
    [0, '₹0.00'],
    [150000, '₹1,500.00'],
    [99, '₹0.99'],
    [12345678900, '₹1,23,45,678.90'],
  ])('formats %s paise', (paise, expected) => {
    expect(formatMinorToInr(paise)).toBe(expected);
  });
});
