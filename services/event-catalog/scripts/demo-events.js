const { systemClock } = require('../src/platform/clock');
const publishedShows = require('./demo-schedule');

const SAMPLE_INVENTORY_NOTICE =
  'DEMO LISTING: sample inventory only; inspired by current India event categories. Not an official ticket or valid entry pass.';

const DEMO_EVENTS = Object.freeze([
  {
    eventCode: 'DEMO_GORILLA_27',
    name: 'Gorillaz — The Mountain Tour 2027 (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Music · Mumbai.`,
    venue: 'Jio World Garden, Mumbai',
    category: 'Music',
    startsAt: '2027-01-27T13:30:00.000Z',
    unitPriceMinor: 600000,
    capacity: 1200,
  },
  {
    eventCode: 'DEMO_SAMAY_27',
    name: 'Samay Raina Live — Delhi (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Stand-up comedy · Delhi NCR.`,
    venue: 'Yashobhoomi, Delhi NCR',
    category: 'Comedy',
    startsAt: '2027-02-05T14:00:00.000Z',
    unitPriceMinor: 299900,
    capacity: 1000,
  },
  {
    eventCode: 'DEMO_CINEMA_01',
    name: 'Friday Premiere Night — Mumbai (Demo screening)',
    description: `${SAMPLE_INVENTORY_NOTICE} Sample cinema screening · Mumbai.`,
    venue: 'PVR Jio World Drive, Mumbai',
    category: 'Cinema',
    startsAt: '2026-12-18T14:30:00.000Z',
    unitPriceMinor: 35000,
    capacity: 120,
  },
  {
    eventCode: 'DEMO_KRISHN_26',
    name: 'Mere Krishn — Mumbai (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Live theatrical experience · Mumbai.`,
    venue: 'The Grand Theatre, Mumbai',
    category: 'Theatre',
    startsAt: '2026-12-18T14:00:00.000Z',
    unitPriceMinor: 190000,
    capacity: 550,
  },
  {
    eventCode: 'DEMO_NYE_BLR',
    name: 'All That Glitters NYE 2027 — Bengaluru (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} New Year celebration · Bengaluru.`,
    venue: 'The Bier Library, Bengaluru',
    category: 'Nightlife',
    startsAt: '2026-12-31T13:30:00.000Z',
    unitPriceMinor: 99900,
    capacity: 600,
  },
  {
    eventCode: 'DEMO_ODI_BLR',
    name: 'India vs Sri Lanka — 2nd ODI (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Cricket · Bengaluru.`,
    venue: 'M. Chinnaswamy Stadium, Bengaluru',
    category: 'Sports',
    startsAt: '2026-12-16T08:30:00.000Z',
    unitPriceMinor: 250000,
    capacity: 1000,
  },
  {
    eventCode: 'DEMO_ANIME_27',
    name: 'Anime India 2027 — Bengaluru (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Anime and pop culture festival · Bengaluru.`,
    venue: 'Bangalore Palace Grounds, Bengaluru',
    category: 'Festivals',
    startsAt: '2027-02-06T04:30:00.000Z',
    unitPriceMinor: 29900,
    capacity: 1500,
  },
  {
    eventCode: 'DEMO_BRUNCH_26',
    name: 'Christmas Day Brunch — Bengaluru (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Food and drink · Bengaluru.`,
    venue: 'Four Seasons Hotel, Bengaluru',
    category: 'Food & Drink',
    startsAt: '2026-12-25T06:30:00.000Z',
    unitPriceMinor: 54900,
    capacity: 120,
  },
  {
    eventCode: 'DEMO_GINGER_26',
    name: 'Gingerbread Workshop — Bengaluru (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Seasonal hands-on workshop · Bengaluru.`,
    venue: 'Byg Brewski Brewing Company, Hennur, Bengaluru',
    category: 'Workshops',
    startsAt: '2026-12-20T05:00:00.000Z',
    unitPriceMinor: 29500,
    capacity: 80,
  },
  {
    eventCode: 'DEMO_BIENNALE_26',
    name: 'The India Biennale ’26 — Delhi (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Art and exhibitions · Delhi NCR.`,
    venue: 'Multiple venues, Delhi NCR',
    category: 'Exhibitions',
    startsAt: '2026-12-20T04:30:00.000Z',
    unitPriceMinor: 5000,
    capacity: 1500,
  },
  {
    eventCode: 'DEMO_SOLO_BLR',
    name: 'Solo Travellers — Bengaluru (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Social meetup · Bengaluru.`,
    venue: 'Church Street Social, Bengaluru',
    category: 'Social',
    startsAt: '2026-12-26T12:30:00.000Z',
    unitPriceMinor: 19900,
    capacity: 40,
  },
  {
    eventCode: 'DEMO_RED_FORT',
    name: 'Jai Hind — Sound & Light Show (Demo listing)',
    description: `${SAMPLE_INVENTORY_NOTICE} Heritage experience · Delhi.`,
    venue: 'Red Fort, Delhi',
    category: 'Experiences',
    startsAt: '2026-12-20T13:30:00.000Z',
    unitPriceMinor: 50000,
    capacity: 100,
  },
  ...publishedShows,
]);

async function seedDemoEvents({
  createEvent,
  events = DEMO_EVENTS,
  clock = systemClock,
  existingCodes = new Set(),
}) {
  const result = { created: [], skipped: [] };
  for (const event of events) {
    if (existingCodes.has(event.eventCode) || Date.parse(event.startsAt) <= clock.now().getTime()) {
      result.skipped.push(event.eventCode);
      continue;
    }
    try {
      await createEvent(event, { correlationId: `demo-seed-${event.eventCode}` });
      result.created.push(event.eventCode);
    } catch (error) {
      if (error.code !== 'EVENT_CODE_TAKEN') throw error;
      result.skipped.push(event.eventCode);
    }
  }
  return result;
}

function assertLocalTarget(value, protocols, label) {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (
    !url ||
    !protocols.includes(url.protocol) ||
    url.search ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  ) {
    throw new Error(`A local ${label} URL without query parameters is required for demo data.`);
  }
}

function assertSafeDemoSeed({ nodeEnv, confirmation, databaseUrl, inventoryServiceUrl, redisUrl }) {
  if (nodeEnv !== 'development') {
    throw new Error(
      'Demo seeding requires a development environment and is blocked in the production environment.',
    );
  }
  if (confirmation !== 'LOAD_DEMO_DATA') {
    throw new Error('Explicit confirmation is required: set DEMO_SEED_CONFIRM=LOAD_DEMO_DATA.');
  }
  assertLocalTarget(databaseUrl, ['postgres:', 'postgresql:'], 'database');
  if (inventoryServiceUrl) assertLocalTarget(inventoryServiceUrl, ['http:', 'https:'], 'Inventory');
  if (redisUrl) assertLocalTarget(redisUrl, ['redis:', 'rediss:'], 'Redis');
}

module.exports = { DEMO_EVENTS, SAMPLE_INVENTORY_NOTICE, assertSafeDemoSeed, seedDemoEvents };
