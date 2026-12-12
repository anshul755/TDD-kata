import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { listEvents, searchEvents } from '../../api/events.js';
import { rupeesToPaise } from '../../utils/money.js';
import { EventCard } from './EventCard.jsx';
import { BookingDialog } from '../bookings/BookingDialog.jsx';

const DEBOUNCE_MS = 300;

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
  if (min !== null && max !== null && min > max) return 'Minimum price must be less than or equal to maximum price.';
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
  [['minPrice', filters.minPrice], ['maxPrice', filters.maxPrice]].forEach(([key, value]) => {
    if (value) next.set(key, value);
    else next.delete(key);
  });
  next.delete('page');
  return next;
}

function buildRequestParams(params) {
  const page = Number(params.get('page')) || 1;
  const pageSize = Number(params.get('pageSize')) || 20;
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
  return { result, hasSearch: Object.keys(result).some((key) => !['page', 'pageSize'].includes(key)) };
}

function updateParams(params, changes) {
  const next = new URLSearchParams(params);
  Object.entries(changes).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') next.delete(key);
    else next.set(key, String(value));
  });
  return next;
}

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsString = searchParams.toString();
  const [filters, setFilters] = useState(() => readFilters(searchParams));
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
    queryFn: () => hasSearch ? searchEvents(requestParams) : listEvents({ page, pageSize }),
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

  function changeSort(value) {
    const [sortBy, order] = value.split(':');
    setSearchParams(updateParams(searchParams, {
      sortBy: sortBy === 'startsAt' ? '' : sortBy,
      order: order === 'asc' ? '' : order,
      page: '',
    }));
  }

  const events = query.data?.items || [];
  const pageCount = Math.max(1, Math.ceil((query.data?.total || 0) / pageSize));
  const closeBookingDialog = useCallback(() => setSelectedEvent(null), []);

  return (
    <section aria-labelledby="events-heading" className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-fuchsia-700">Find your next plan</p>
          <h1 id="events-heading" className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Events in your city</h1>
        </div>
        <p className="text-sm text-slate-600">{query.data ? `${query.data.total} upcoming events` : 'Discover live experiences'}</p>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Event name</span>
            <input className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onChange={(event) => changeFilter('name', event.target.value)} value={filters.name} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Venue</span>
            <input className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onChange={(event) => changeFilter('venue', event.target.value)} value={filters.venue} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Category</span>
            <input className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onChange={(event) => changeFilter('category', event.target.value)} value={filters.category} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Sort events</span>
            <select aria-label="Sort events" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onChange={(event) => changeSort(event.target.value)} value={`${searchParams.get('sortBy') || 'startsAt'}:${searchParams.get('order') || 'asc'}`}>
              <option value="startsAt:asc">Soonest first</option>
              <option value="startsAt:desc">Latest first</option>
              <option value="price:asc">Price: low to high</option>
              <option value="price:desc">Price: high to low</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Date from</span>
            <input aria-label="Date from" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onChange={(event) => changeFilter('dateFrom', event.target.value)} type="date" value={filters.dateFrom} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Date to</span>
            <input aria-label="Date to" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" onChange={(event) => changeFilter('dateTo', event.target.value)} type="date" value={filters.dateTo} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Minimum price (₹)</span>
            <input aria-label="Minimum price" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" min="0" onChange={(event) => changeFilter('minPrice', event.target.value)} step="0.01" type="number" value={filters.minPrice} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            <span>Maximum price (₹)</span>
            <input aria-label="Maximum price" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700" min="0" onChange={(event) => changeFilter('maxPrice', event.target.value)} step="0.01" type="number" value={filters.maxPrice} />
          </label>
        </div>
        {validationMessage && <p aria-live="polite" className="mt-3 text-sm font-semibold text-rose-700">{validationMessage}</p>}
      </div>

      {query.isPending && !validationMessage && <p aria-live="polite" className="py-10 text-center text-slate-600">Finding events…</p>}
      {query.isError && !validationMessage && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center" role="alert">
          <p className="font-bold text-rose-900">Could not load events. Please try again.</p>
          <button className="mt-3 rounded-full bg-slate-950 px-5 py-2 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700" onClick={() => query.refetch()} type="button">Try again</button>
        </div>
      )}
      {query.isSuccess && !validationMessage && events.length === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center text-slate-600">No events found. Try changing your filters.</p>
      )}
      {query.isSuccess && events.length > 0 && !validationMessage && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => <EventCard event={event} key={event.id} onBook={setSelectedEvent} />)}
          </div>
          <nav aria-label="Event pages" className="flex items-center justify-center gap-4 pt-2">
            <button className="rounded-full border border-slate-300 px-4 py-2 text-sm font-bold hover:bg-white focus-visible:outline-2 focus-visible:outline-fuchsia-700 disabled:opacity-40" disabled={page <= 1} onClick={() => setSearchParams(updateParams(searchParams, { page: page - 1 }))} type="button">Previous</button>
            <span aria-live="polite" className="text-sm font-semibold text-slate-600">Page {page} of {pageCount}</span>
            <button className="rounded-full border border-slate-300 px-4 py-2 text-sm font-bold hover:bg-white focus-visible:outline-2 focus-visible:outline-fuchsia-700 disabled:opacity-40" disabled={page >= pageCount} onClick={() => setSearchParams(updateParams(searchParams, { page: page + 1 }))} type="button">Next</button>
          </nav>
        </>
      )}
      {selectedEvent && <BookingDialog event={selectedEvent} onClose={closeBookingDialog} />}
    </section>
  );
}
