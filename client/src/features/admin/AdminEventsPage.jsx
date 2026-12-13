import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listEvents } from '../../api/events.js';
import { addSeats, createEvent, deleteEvent, updateEvent } from '../../api/admin-events.js';
import { formatMinorToInr } from '../../utils/money.js';
import { AddSeatsForm } from './AddSeatsForm.jsx';
import { EventForm } from './EventForm.jsx';
import { EventArtwork } from '../../components/EventArtwork.jsx';
import { eventCodeLabel, eventNameLabel } from '../../utils/event-copy.js';

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const eventsQuery = useQuery({
    queryKey: ['events', 'admin'],
    queryFn: () => listEvents({ page: 1, pageSize: 100 }),
    refetchOnWindowFocus: false,
  });
  const [formMode, setFormMode] = useState(null);
  const [activeEvent, setActiveEvent] = useState(null);
  const [confirmationEvent, setConfirmationEvent] = useState(null);

  async function refreshEvents() {
    await queryClient.invalidateQueries({ queryKey: ['events'] });
    setFormMode(null);
    setActiveEvent(null);
    setConfirmationEvent(null);
  }

  const createMutation = useMutation({ mutationFn: createEvent, onSuccess: refreshEvents });
  const updateMutation = useMutation({
    mutationFn: ({ id, changes }) => updateEvent(id, changes),
    onSuccess: refreshEvents,
  });
  const deleteMutation = useMutation({ mutationFn: deleteEvent, onSuccess: refreshEvents });
  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seats }) => addSeats(id, { seats }),
    onSuccess: refreshEvents,
  });

  const events = eventsQuery.data?.items || [];

  return (
    <section aria-labelledby="admin-events-heading" className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-fuchsia-700">Management</p>
          <h1 className="mt-2 text-3xl font-black text-slate-950" id="admin-events-heading">
            Manage events
          </h1>
        </div>
        <button
          className="rounded-full bg-fuchsia-700 px-5 py-3 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700"
          onClick={() => {
            setFormMode('create');
            setActiveEvent(null);
          }}
          type="button"
        >
          New event
        </button>
      </header>

      {formMode === 'create' && (
        <EventForm
          isPending={createMutation.isPending}
          onCancel={() => setFormMode(null)}
          onSubmit={(payload) => createMutation.mutate(payload)}
          apiError={createMutation.error}
        />
      )}
      {formMode === 'edit' && activeEvent && (
        <EventForm
          event={activeEvent}
          isPending={updateMutation.isPending}
          onCancel={() => {
            setFormMode(null);
            setActiveEvent(null);
          }}
          onSubmit={(changes) => updateMutation.mutate({ id: activeEvent.id, changes })}
          apiError={updateMutation.error}
        />
      )}

      {eventsQuery.isPending && (
        <div className="grid gap-4" role="status">
          <span className="sr-only">Loading events…</span>
          {Array.from({ length: 3 }, (_, index) => (
            <div className="admin-skeleton-row" key={index}>
              <div className="skeleton-block admin-skeleton-art" />
              <div className="admin-skeleton-body">
                <div className="skeleton-line is-sm" />
                <div className="skeleton-line is-lg" />
                <div className="skeleton-line is-md" />
              </div>
            </div>
          ))}
        </div>
      )}
      {eventsQuery.isError && (
        <div className="content-reveal rounded-2xl bg-rose-50 p-5 text-rose-900" role="alert">
          <p>Could not load events.</p>
          <button
            className="mt-3 font-bold underline"
            onClick={() => eventsQuery.refetch()}
            type="button"
          >
            Try again
          </button>
        </div>
      )}
      {eventsQuery.isSuccess && events.length === 0 && (
        <p className="content-reveal rounded-2xl bg-white p-8 text-center text-slate-600">
          No events found.
        </p>
      )}
      {events.length > 0 && (
        <div className="content-reveal grid gap-4">
          {events.map((event) => (
            <article
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              key={event.id}
            >
              <EventArtwork event={event} className="event-list-photo" />
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-fuchsia-700">
                    {eventCodeLabel(event.eventCode)}
                  </p>
                  <h2 className="mt-1 text-xl font-black text-slate-950">
                    {eventNameLabel(event.name)}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {event.venue} · {event.category}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    {formatMinorToInr(event.unitPriceMinor)} · {event.availableSeats} seats
                    available of {event.capacity}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="rounded-full border border-slate-300 px-4 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-fuchsia-700"
                    onClick={() => {
                      setFormMode('edit');
                      setActiveEvent(event);
                    }}
                    type="button"
                  >
                    Edit
                  </button>
                  <button
                    aria-label={`Delete ${eventNameLabel(event.name)}`}
                    className="rounded-full border border-rose-300 px-4 py-2 text-sm font-bold text-rose-700 focus-visible:outline-2 focus-visible:outline-rose-700"
                    onClick={() => setConfirmationEvent(event)}
                    type="button"
                  >
                    Delete
                  </button>
                  <button
                    aria-label={`Add seats to ${eventNameLabel(event.name)}`}
                    className="rounded-full bg-slate-950 px-4 py-2 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-fuchsia-700"
                    onClick={() => {
                      setFormMode('seats');
                      setActiveEvent(event);
                    }}
                    type="button"
                  >
                    Add seats
                  </button>
                </div>
              </div>
              {formMode === 'seats' && activeEvent?.id === event.id && (
                <AddSeatsForm
                  apiError={addSeatsMutation.error}
                  eventName={eventNameLabel(event.name)}
                  isPending={addSeatsMutation.isPending}
                  onCancel={() => {
                    setFormMode(null);
                    setActiveEvent(null);
                  }}
                  onSubmit={(seats) => addSeatsMutation.mutate({ id: event.id, seats })}
                />
              )}
            </article>
          ))}
        </div>
      )}

      {confirmationEvent && (
        <div
          aria-labelledby="delete-event-heading"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-black text-slate-950" id="delete-event-heading">
              Delete event?
            </h2>
            <p className="mt-2 text-slate-600">
              Delete {eventNameLabel(confirmationEvent.name)}? This event will no longer appear in
              discovery.
            </p>
            {deleteMutation.isError && (
              <p className="mt-3 text-sm text-rose-700" role="alert">
                {deleteMutation.error.message || 'Could not delete event.'}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                className="rounded-full border border-slate-300 px-4 py-2 font-bold"
                onClick={() => setConfirmationEvent(null)}
                type="button"
              >
                Keep event
              </button>
              <button
                className="rounded-full bg-rose-700 px-4 py-2 font-bold text-white disabled:opacity-50"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(confirmationEvent.id)}
                type="button"
              >
                Confirm delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
