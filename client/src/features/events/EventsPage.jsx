import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { listEvents, searchEvents } from '../../api/events.js';
import { formatMinorToInr, rupeesToPaise } from '../../utils/money.js';
import { EventCard } from './EventCard.jsx';
import { BookingDialog } from '../bookings/BookingDialog.jsx';
import { EventArtwork } from '../../components/EventArtwork.jsx';
import { SelectMenu } from '../../components/SelectMenu.jsx';
import { CategoryRail } from './CategoryRail.jsx';
import { eventCodeLabel, eventDescriptionLabel, eventNameLabel } from '../../utils/event-copy.js';

const DEBOUNCE_MS = 300;
const PAGE_SIZE = 7;
const SORT_OPTIONS = [
  { value: 'startsAt:asc', label: 'Soonest' },
  { value: 'startsAt:desc', label: 'Latest' },
  { value: 'price:asc', label: 'Price: low to high' },
  { value: 'price:desc', label: 'Price: high to low' },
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
  const [selection, setSelection] = useState(null);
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
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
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
  const isUpdating = query.isFetching && !query.isPending && !validationMessage;
  const pageCount = Math.max(1, Math.ceil((query.data?.total || 0) / pageSize));
  const closeBookingDialog = useCallback(() => setSelection(null), []);
  const openBooking = (event) => setSelection({ event, preview: false });
  const openPreview = (event) => setSelection({ event, preview: true });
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
        <SelectMenu
          align="right"
          ariaLabel="Sort events"
          className="sort-control"
          onChange={changeSort}
          options={SORT_OPTIONS}
          triggerClassName="sort-trigger"
          value={`${searchParams.get('sortBy') || 'startsAt'}:${searchParams.get('order') || 'asc'}`}
        />
      </div>

      <CategoryRail selected={filters.category} onSelect={changeCategory} />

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
        <div aria-label="Loading events" className="events-loading-skeleton" role="status">
          <span className="sr-only">Loading events…</span>
          <div className="spotlight-skeleton">
            <div className="skeleton-block spotlight-skeleton-art" />
            <div className="spotlight-skeleton-body">
              <div className="skeleton-line is-sm" />
              <div className="skeleton-line is-xl" />
              <div className="skeleton-line is-md" />
              <div className="skeleton-line is-lg" />
              <div className="spotlight-skeleton-footer">
                <div className="skeleton-line is-sm" />
                <div className="skeleton-block skeleton-pill" />
              </div>
            </div>
            <div className="skeleton-block spotlight-skeleton-date" />
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="event-skeleton-card" key={index}>
                <div className="skeleton-block event-skeleton-art" />
                <div className="event-skeleton-body">
                  <div className="skeleton-line is-sm" />
                  <div className="skeleton-line is-lg" />
                  <div className="skeleton-line is-md" />
                  <div className="event-skeleton-footer">
                    <div className="skeleton-line is-sm" />
                    <div className="skeleton-block skeleton-pill" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {query.isError && !validationMessage && (
        <div className="event-error content-reveal" role="alert">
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
        <div className="event-empty content-reveal">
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
        <div className={`events-results ${isUpdating ? 'is-updating' : 'is-ready'}`}>
          <div aria-hidden="true" className="fetching-progress" />
          {isUpdating && (
            <p className="updating-status" role="status">
              <span aria-hidden="true" className="loading-spinner" />
              Updating events…
            </p>
          )}
          <section aria-label="Featured upcoming event" className="spotlight">
            <button
              aria-label={`View details for ${eventNameLabel(featuredEvent.name)}`}
              className="spotlight-art event-art-button"
              onClick={() => openPreview(featuredEvent)}
              type="button"
            >
              <EventArtwork event={featuredEvent} eager />
              <span className="event-art-cta" aria-hidden="true">
                View details ↗
              </span>
            </button>
            <div className="spotlight-content">
              <p className="eyebrow">UPCOMING NEAR YOU · {featuredEvent.category}</p>
              <h2>{eventNameLabel(featuredEvent.name)}</h2>
              <p className="spotlight-description">
                {eventDescriptionLabel(featuredEvent.description) ||
                  `Make a night of it at ${featuredEvent.venue}.`}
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
                <span className="spotlight-code">{eventCodeLabel(featuredEvent.eventCode)}</span>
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
                  onClick={() => openBooking(featuredEvent)}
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
              <EventCard
                event={event}
                key={event.id}
                onBook={openBooking}
                onPreview={openPreview}
              />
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
          {selection && (
            <BookingDialog
              event={selection.event}
              preview={selection.preview}
              onClose={closeBookingDialog}
            />
          )}
        </div>
      )}
    </section>
  );
}
