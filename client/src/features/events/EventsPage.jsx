import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { listEvents, searchEvents } from '../../api/events.js';
import { formatMinorToInr, rupeesToPaise } from '../../utils/money.js';
import { EventCard } from './EventCard.jsx';
import { BookingDialog } from '../bookings/BookingDialog.jsx';

const DEBOUNCE_MS = 300;
const PAGE_SIZE = 20;
const categories = [
  { label: 'All plans', value: '', icon: '✦' },
  { label: 'Concerts', value: 'Music', icon: '♫' },
  { label: 'Comedy', value: 'Comedy', icon: '☺' },
  { label: 'Movies', value: 'Cinema', icon: '▣' },
  { label: 'Theatre', value: 'Theatre', icon: '✺' },
  { label: 'Nightlife', value: 'Nightlife', icon: '✧' },
  { label: 'Sports', value: 'Sports', icon: '◉' },
  { label: 'Festivals', value: 'Festivals', icon: '✺' },
  { label: 'Food & drink', value: 'Food & Drink', icon: '☕' },
  { label: 'Workshops', value: 'Workshops', icon: '✦' },
  { label: 'Exhibitions', value: 'Exhibitions', icon: '▧' },
  { label: 'Social', value: 'Social', icon: '♡' },
  { label: 'Experiences', value: 'Experiences', icon: '⌖' },
];

function readFilters(params) {
  return {
    name: params.get('name') || '',
    venue: params.get('venue') || '',
    category: params.get('category') || '',
    dateFrom: params.get('dateFrom') || '',
    dateTo: params.get('dateTo') || '',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
  };
}

function validateFilters(filters) {
  const min = filters.minPrice === '' ? null : rupeesToPaise(filters.minPrice);
  const max = filters.maxPrice === '' ? null : rupeesToPaise(filters.maxPrice);
  if (filters.minPrice !== '' && min === null) return 'Enter a valid minimum price in rupees.';
  if (filters.maxPrice !== '' && max === null) return 'Enter a valid maximum price in rupees.';
  if (min !== null && max !== null && min > max)
    return 'Minimum price must be less than or equal to maximum price.';
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    return 'Start date must be on or before end date.';
  }
  return '';
}

function writeFilters(params, filters) {
  const next = new URLSearchParams(params);
  ['name', 'venue', 'category', 'dateFrom', 'dateTo'].forEach((key) => {
    const value = filters[key].trim();
    if (value) next.set(key, value);
    else next.delete(key);
  });
  [
    ['minPrice', filters.minPrice],
    ['maxPrice', filters.maxPrice],
  ].forEach(([key, value]) => {
    if (value) next.set(key, value);
    else next.delete(key);
  });
  next.delete('page');
  return next;
}

function buildRequestParams(params) {
  const page = Number(params.get('page')) || 1;
  const pageSize = Number(params.get('pageSize')) || PAGE_SIZE;
  const sortBy = params.get('sortBy') || 'startsAt';
  const order = params.get('order') || 'asc';
  const result = { page, pageSize };
  ['name', 'venue', 'category', 'dateFrom', 'dateTo'].forEach((key) => {
    const value = params.get(key)?.trim();
    if (value) result[key] = value;
  });
  const minPrice = params.get('minPrice');
  const maxPrice = params.get('maxPrice');
  if (minPrice) result.minPriceMinor = rupeesToPaise(minPrice);
  if (maxPrice) result.maxPriceMinor = rupeesToPaise(maxPrice);
  if (sortBy !== 'startsAt' || order !== 'asc') {
    result.sortBy = sortBy;
    result.order = order;
  }
  return {
    result,
    hasSearch: Object.keys(result).some((key) => !['page', 'pageSize'].includes(key)),
  };
}

function updateParams(params, changes) {
  const next = new URLSearchParams(params);
  Object.entries(changes).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') next.delete(key);
    else next.set(key, String(value));
  });
  return next;
}

function featuredDate(value) {
  const date = new Date(value);
  return {
    weekday: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date),
    month: new Intl.DateTimeFormat(undefined, { month: 'short' }).format(date),
    day: new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(date),
  };
}

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsString = searchParams.toString();
  const [filters, setFilters] = useState(() => readFilters(searchParams));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const debounceTimer = useRef();
  const validationMessage = validateFilters(filters);
  const { result: requestParams, hasSearch } = useMemo(
    () => buildRequestParams(new URLSearchParams(paramsString)),
    [paramsString],
  );
  const page = requestParams.page;
  const pageSize = requestParams.pageSize;
  const query = useQuery({
    queryKey: ['events', requestParams],
    queryFn: () => (hasSearch ? searchEvents(requestParams) : listEvents({ page, pageSize })),
    enabled: !validationMessage,
  });

  useEffect(() => {
    setFilters(readFilters(new URLSearchParams(paramsString)));
  }, [paramsString]);

  useEffect(() => () => clearTimeout(debounceTimer.current), []);

  function changeFilter(key, value) {
    const nextFilters = { ...filters, [key]: value };
    setFilters(nextFilters);
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      if (validateFilters(nextFilters)) return;
      const nextParams = writeFilters(new URLSearchParams(paramsString), nextFilters);
      if (nextParams.toString() !== paramsString) setSearchParams(nextParams, { replace: true });
    }, DEBOUNCE_MS);
  }

  function changeCategory(value) {
    const nextFilters = { ...filters, category: value };
    setFilters(nextFilters);
    clearTimeout(debounceTimer.current);
    const nextParams = writeFilters(new URLSearchParams(paramsString), nextFilters);
    if (nextParams.toString() !== paramsString) setSearchParams(nextParams, { replace: true });
  }

  function changeSort(value) {
    const [sortBy, order] = value.split(':');
    setSearchParams(
      updateParams(searchParams, {
        sortBy: sortBy === 'startsAt' ? '' : sortBy,
        order: order === 'asc' ? '' : order,
        page: '',
      }),
    );
  }

  function clearFilters() {
    clearTimeout(debounceTimer.current);
    setFilters({
      name: '',
      venue: '',
      category: '',
      dateFrom: '',
      dateTo: '',
      minPrice: '',
      maxPrice: '',
    });
    setSearchParams(new URLSearchParams());
  }

  const events = query.data?.items || [];
  const featuredEvent = events[0];
  const pageCount = Math.max(1, Math.ceil((query.data?.total || 0) / pageSize));
  const closeBookingDialog = useCallback(() => setSelectedEvent(null), []);
  const activeFilterCount = ['name', 'venue', 'dateFrom', 'dateTo', 'minPrice', 'maxPrice'].filter(
    (key) => filters[key],
  ).length;

  return (
    <section aria-labelledby="events-heading" className="space-y-8 pb-8">
      <div className="discovery-heading">
        <div>
          <h1 id="events-heading">
            Find your next
            <br className="sm:hidden" /> <span>good time.</span>
          </h1>
          <p className="discovery-subtitle">
            Search upcoming events by category, venue, date or price.
          </p>
        </div>
        <div className="discovery-count" aria-live="polite">
          <span className="count-dot" />
          {query.data
            ? `${query.data.total} upcoming ${query.data.total === 1 ? 'plan' : 'plans'}`
            : 'Your next plan is here'}
        </div>
      </div>

      <div className="discovery-search-row">
        <label className="discovery-search">
          <span aria-hidden="true" className="search-glyph">
            ⌕
          </span>
          <span className="sr-only">Search by event name</span>
          <input
            aria-label="Search events, artists and venues"
            autoComplete="off"
            onChange={(event) => changeFilter('name', event.target.value)}
            placeholder="Search by event name"
            type="search"
            value={filters.name}
          />
        </label>
        <button
          aria-expanded={filtersOpen}
          aria-controls="event-filters"
          className={`filter-toggle ${filtersOpen ? 'is-active' : ''}`}
          onClick={() => setFiltersOpen((open) => !open)}
          type="button"
        >
          <span aria-hidden="true">☷</span> Filters
          {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
        </button>
        <label className="sort-control">
          <span className="sr-only">Sort events</span>
          <select
            aria-label="Sort events"
            onChange={(event) => changeSort(event.target.value)}
            value={`${searchParams.get('sortBy') || 'startsAt'}:${searchParams.get('order') || 'asc'}`}
          >
            <option value="startsAt:asc">Soonest</option>
            <option value="startsAt:desc">Latest</option>
            <option value="price:asc">Price: low to high</option>
            <option value="price:desc">Price: high to low</option>
          </select>
        </label>
      </div>

      <nav aria-label="Event categories" className="category-rail">
        {categories.map((category) => {
          const selected = (filters.category || '') === category.value;
          return (
            <button
              aria-pressed={selected}
              className={`category-chip ${selected ? 'is-selected' : ''}`}
              key={category.label}
              onClick={() => changeCategory(category.value)}
              type="button"
            >
              <span aria-hidden="true">{category.icon}</span>
              {category.label}
            </button>
          );
        })}
      </nav>

      {filtersOpen && (
        <div className="filter-panel" id="event-filters">
          <div className="filter-panel-heading">
            <div>
              <p className="eyebrow">MAKE IT YOURS</p>
              <h2>Filter events</h2>
            </div>
            <button className="text-button" onClick={clearFilters} type="button">
              Clear all
            </button>
          </div>
          <div className="filter-grid">
            <label className="field-label">
              <span>Venue</span>
              <input
                aria-label="Venue"
                onChange={(event) => changeFilter('venue', event.target.value)}
                placeholder="Neighbourhood or venue"
                value={filters.venue}
              />
            </label>
            <label className="field-label">
              <span>Date from</span>
              <input
                aria-label="Date from"
                onChange={(event) => changeFilter('dateFrom', event.target.value)}
                type="date"
                value={filters.dateFrom}
              />
            </label>
            <label className="field-label">
              <span>Date to</span>
              <input
                aria-label="Date to"
                onChange={(event) => changeFilter('dateTo', event.target.value)}
                type="date"
                value={filters.dateTo}
              />
            </label>
            <label className="field-label">
              <span>Min price · ₹</span>
              <input
                aria-label="Minimum price"
                min="0"
                onChange={(event) => changeFilter('minPrice', event.target.value)}
                placeholder="₹0"
                step="0.01"
                type="number"
                value={filters.minPrice}
              />
            </label>
            <label className="field-label">
              <span>Max price · ₹</span>
              <input
                aria-label="Maximum price"
                min="0"
                onChange={(event) => changeFilter('maxPrice', event.target.value)}
                placeholder="No limit"
                step="0.01"
                type="number"
                value={filters.maxPrice}
              />
            </label>
          </div>
        </div>
      )}
      {validationMessage && (
        <p aria-live="polite" className="validation-message">
          {validationMessage}
        </p>
      )}

      {query.isPending && !validationMessage && (
        <div aria-label="Loading events" className="event-skeleton-grid" aria-live="polite">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="event-skeleton" key={index} />
          ))}
        </div>
      )}
      {query.isError && !validationMessage && (
        <div className="event-error" role="alert">
          <span aria-hidden="true" className="error-spark">
            !
          </span>
          <div>
            <h2>We couldn&apos;t load the good stuff.</h2>
            <p>Check your connection and give it another try.</p>
          </div>
          <button className="primary-button" onClick={() => query.refetch()} type="button">
            Try again
          </button>
        </div>
      )}
      {query.isSuccess && !validationMessage && events.length === 0 && (
        <div className="event-empty">
          <span aria-hidden="true" className="empty-art">
            ✦
          </span>
          <h2>No plans match just yet.</h2>
          <p>Try another category or clear your filters to see more upcoming events.</p>
          <button className="secondary-button" onClick={clearFilters} type="button">
            Show all upcoming events
          </button>
        </div>
      )}
      {query.isSuccess && featuredEvent && !validationMessage && (
        <>
          {events.some((event) => event.description?.startsWith('DEMO LISTING:')) && (
            <p className="demo-catalog-notice" role="note">
              Demo catalog with sample ticket availability and prices. Demo bookings are not
              official tickets and do not grant entry.
            </p>
          )}
          <section aria-label="Featured upcoming event" className="spotlight">
            <div
              className={`spotlight-art category-art-${featuredEvent.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              aria-hidden="true"
            >
              {featuredEvent.category.toLowerCase() === 'music' && (
                <img className="spotlight-photo" src="/concert-night.jpg" alt="" />
              )}
              <span className="spotlight-orbit orbit-one" />
              <span className="spotlight-orbit orbit-two" />
              <span className="spotlight-glyph">
                {featuredEvent.category.toLowerCase().includes('com')
                  ? '☺'
                  : featuredEvent.category.toLowerCase().includes('cin')
                    ? '▣'
                    : '♫'}
              </span>
              <span className="spotlight-art-label">OUT THERE, WAITING</span>
            </div>
            <div className="spotlight-content">
              <p className="eyebrow">UPCOMING NEAR YOU · {featuredEvent.category}</p>
              <h2>{featuredEvent.name}</h2>
              <p className="spotlight-description">
                {featuredEvent.description || `Make a night of it at ${featuredEvent.venue}.`}
              </p>
              <div className="spotlight-meta">
                <span aria-hidden="true">⌖</span>
                <span>{featuredEvent.venue}</span>
                <span className="meta-divider">·</span>
                <span>
                  {new Intl.DateTimeFormat(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  }).format(new Date(featuredEvent.startsAt))}
                </span>
                <span className="meta-divider">·</span>
                <span>
                  {new Intl.DateTimeFormat(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'UTC',
                    timeZoneName: 'short',
                  }).format(new Date(featuredEvent.startsAt))}
                </span>
                <span className="spotlight-code">{featuredEvent.eventCode}</span>
              </div>
              <div className="spotlight-footer">
                <p>
                  From <strong>{formatMinorToInr(featuredEvent.unitPriceMinor)}</strong>
                </p>
                <button
                  className="primary-button"
                  disabled={
                    featuredEvent.availableSeats === 0 ||
                    Date.parse(featuredEvent.startsAt) <= Date.now()
                  }
                  onClick={() => setSelectedEvent(featuredEvent)}
                  type="button"
                >
                  {featuredEvent.availableSeats === 0 ? 'Sold out' : 'Book'}{' '}
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
            </div>
            <div
              aria-label={`Starts ${featuredDate(featuredEvent.startsAt).weekday}, ${featuredDate(featuredEvent.startsAt).month} ${featuredDate(featuredEvent.startsAt).day}`}
              className="spotlight-date"
            >
              <span>{featuredDate(featuredEvent.startsAt).weekday}</span>
              <strong>{featuredDate(featuredEvent.startsAt).day}</strong>
              <span>{featuredDate(featuredEvent.startsAt).month}</span>
            </div>
          </section>

          <div className="section-heading-row">
            <div>
              <p className="eyebrow">GOOD THINGS AHEAD</p>
              <h2>All upcoming events</h2>
            </div>
            <span className="section-total">
              {query.data.total} {query.data.total === 1 ? 'event' : 'events'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {events.slice(1).map((event) => (
              <EventCard event={event} key={event.id} onBook={setSelectedEvent} />
            ))}
          </div>
          {events.length === 1 && (
            <p className="single-event-note">
              You&apos;re all caught up. Check back soon for more plans.
            </p>
          )}
          <nav aria-label="Event pages" className="pagination-bar">
            <button
              className="secondary-button"
              disabled={page <= 1}
              onClick={() => setSearchParams(updateParams(searchParams, { page: page - 1 }))}
              type="button"
            >
              ← Previous
            </button>
            <span aria-live="polite">
              Page {page} of {pageCount}
            </span>
            <button
              className="secondary-button"
              disabled={page >= pageCount}
              onClick={() => setSearchParams(updateParams(searchParams, { page: page + 1 }))}
              type="button"
            >
              Next →
            </button>
          </nav>
          {selectedEvent && <BookingDialog event={selectedEvent} onClose={closeBookingDialog} />}
        </>
      )}
    </section>
  );
}
