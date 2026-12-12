import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const fixtures = JSON.parse(open('./fixtures.json'));
const unexpectedResponses = new Counter('unexpected_responses');
const bookingDuration = new Trend('booking_duration', true);
const cancellationWithoutBooking = new Counter('cancellation_without_booking');
const unexpectedResponseRate = new Rate('unexpected_response_rate');
let latestBooking = null;

export const options = {
  scenarios: {
    mixed_customer_workload: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '30s', target: 50 },
        { duration: '90s', target: 50 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    booking_duration: ['p(95)<500'],
    unexpected_response_rate: ['rate<0.005'],
  },
};

function authOptions(customer, extra = {}) {
  return {
    headers: { Authorization: `Bearer ${customer.token}`, ...extra },
  };
}

function unexpected(response, label) {
  const isExpected = (response.status >= 200 && response.status < 300) || response.status === 409;
  unexpectedResponseRate.add(!isExpected);
  if (!isExpected) {
    unexpectedResponses.add(1, {
      route: label,
      status: String(response.status),
      code: String(response.json('code') || 'unknown'),
    });
  }
  return check(response, {
    [`${label} returns expected response`]: (value) =>
      (value.status >= 200 && value.status < 300) || value.status === 409,
  });
}

export default function () {
  const setup = fixtures;
  const customer = setup.customers[(__VU - 1) % setup.customers.length];
  const listIndex = __ITER % 10;
  if (listIndex < 7) {
    const response = http.get(
      `${setup.apiBaseUrl}/api/events?page=1&pageSize=20`,
      authOptions(customer),
    );
    unexpected(response, 'list');
    return;
  }
  if (listIndex < 9) {
    const event =
      setup.events[1 + ((__VU + __ITER) % Math.max(1, setup.events.length - 1))] || setup.events[0];
    const response = http.post(
      `${setup.apiBaseUrl}/api/events/${event.id}/book`,
      JSON.stringify({ tickets: 1 }),
      authOptions(customer, {
        'Content-Type': 'application/json',
        'Idempotency-Key': `mixed-${customer.id}-${__ITER}-${event.id}`,
      }),
    );
    bookingDuration.add(response.timings.duration);
    unexpected(response, 'book');
    if (response.status === 201) latestBooking = response.json();
    return;
  }
  if (!latestBooking) {
    cancellationWithoutBooking.add(1);
    const fallback = http.get(
      `${setup.apiBaseUrl}/api/events?page=1&pageSize=20`,
      authOptions(customer),
    );
    unexpected(fallback, 'cancel_fallback_list');
    return;
  }
  const response = http.post(
    `${setup.apiBaseUrl}/api/bookings/${latestBooking.id}/cancel`,
    null,
    authOptions(customer),
  );
  unexpected(response, 'cancel');
  if (response.status === 200) latestBooking = null;
}

export function handleSummary(data) {
  return {
    'docs/testing/reports/booking-mixed-summary.json': JSON.stringify(data, null, 2),
    stdout: `booking-mixed: requests=${data.metrics.http_reqs.values.count}, booking-p95=${data.metrics.booking_duration?.values['p(95)']}ms, unexpected-rate=${data.metrics.unexpected_response_rate.values.rate}, unexpected=${data.metrics.unexpected_responses.values.count}, cancel-fallbacks=${data.metrics.cancellation_without_booking.values.count}\n`,
  };
}
