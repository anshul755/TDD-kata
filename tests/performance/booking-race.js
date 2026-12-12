import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate } from 'k6/metrics';

const fixtures = JSON.parse(open('./fixtures.json'));
const insufficientSeats = new Counter('insufficient_seats_responses');
const unexpectedResponses = new Counter('unexpected_responses');
const unexpectedResponseRate = new Rate('unexpected_response_rate');

export const options = {
  scenarios: {
    last_seat_race: {
      executor: 'per-vu-iterations',
      vus: 100,
      iterations: 1,
      maxDuration: '2m',
    },
  },
  thresholds: { unexpected_response_rate: ['rate<0.005'] },
};

export default function () {
  const setup = fixtures;
  const customer = setup.customers[__VU - 1];
  const response = http.post(
    `${setup.apiBaseUrl}/api/events/${setup.raceEventId}/book`,
    JSON.stringify({ tickets: 1 }),
    {
      headers: {
        Authorization: `Bearer ${customer.token}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `perf-race-${setup.raceEventId}-${customer.id}`,
      },
    },
  );
  if (response.status === 409 && response.json('code') === 'INSUFFICIENT_SEATS') {
    insufficientSeats.add(1);
    unexpectedResponseRate.add(false);
    check(response, {
      'insufficient seats is expected business conflict': (value) => value.status === 409,
    });
  } else if (response.status === 201) {
    unexpectedResponseRate.add(false);
    check(response, { 'booking succeeds': (value) => Boolean(value.json('id')) });
  } else {
    unexpectedResponseRate.add(true);
    unexpectedResponses.add(1, {
      status: String(response.status),
      code: String(response.json('code') || 'unknown'),
    });
    check(response, { 'response is success or insufficient seats': () => false });
  }
}

export function handleSummary(data) {
  return {
    'docs/testing/reports/booking-race-summary.json': JSON.stringify(data, null, 2),
    stdout: `booking-race: requests=${data.metrics.http_reqs.values.count}, insufficient=${data.metrics.insufficient_seats_responses?.values.count || 0}, unexpected-rate=${data.metrics.unexpected_response_rate.values.rate}\n`,
  };
}
