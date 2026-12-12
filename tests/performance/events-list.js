import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate } from 'k6/metrics';

const fixtures = JSON.parse(open('./fixtures.json'));
const unexpectedResponses = new Counter('unexpected_responses');
const unexpectedResponseRate = new Rate('unexpected_response_rate');

export const options = {
  scenarios: {
    catalog_browse: {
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
    http_req_duration: ['p(95)<300'],
    unexpected_response_rate: ['rate<0.005'],
  },
};

function headers() {
  const customer = fixtures.customers[(__VU - 1) % fixtures.customers.length];
  return { headers: { Authorization: `Bearer ${customer.token}` } };
}

function record(response, label) {
  const passed = check(response, {
    [`${label} returns 200`]: (value) => value.status === 200,
  });
  unexpectedResponseRate.add(!passed);
  if (!passed && response.status !== 409)
    unexpectedResponses.add(1, { route: label, status: String(response.status) });
}

export default function () {
  const base = fixtures.apiBaseUrl;
  const auth = headers();
  const page = (__ITER % 5) + 1;
  if (__ITER % 2 === 0) {
    record(http.get(`${base}/api/events?page=${page}&pageSize=20`, auth), 'events_list');
    return;
  }
  const event = fixtures.events[(__VU + __ITER) % fixtures.events.length];
  const query = new URLSearchParams({
    name: event.name.slice(0, 8),
    venue: event.venue,
    category: event.category,
    minPriceMinor: String(Math.max(0, event.unitPriceMinor - 500)),
    maxPriceMinor: String(event.unitPriceMinor + 500),
    sortBy: __ITER % 4 === 1 ? 'price' : 'startsAt',
    order: __ITER % 3 === 0 ? 'desc' : 'asc',
    page: String(page),
    pageSize: '20',
  });
  record(http.get(`${base}/api/events/search?${query.toString()}`, auth), 'events_search');
}

export function handleSummary(data) {
  return {
    'docs/testing/reports/events-list-summary.json': JSON.stringify(data, null, 2),
    stdout: `events-list: requests=${data.metrics.http_reqs.values.count}, p95=${data.metrics.http_req_duration.values['p(95)']}ms, unexpected-rate=${data.metrics.unexpected_response_rate.values.rate}, unexpected=${data.metrics.unexpected_responses.values.count}\n`,
  };
}
