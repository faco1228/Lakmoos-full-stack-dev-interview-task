import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useEvents, useCreate, useUpdate, useRemove } from '../lib/api';
import type { Event, Filters, FormValues } from '../lib/api';
import { EventRow, EventForm, FiltersBar, Modal, Empty } from '../components/components';

/**
 * Main page — orchestrates the entire application.
 *
 * Responsibilities:
 * - Holds page-level state (active filters, which modal is open, form errors)
 * - Calls TanStack Query hooks to fetch and mutate data
 * - Passes data and callbacks down to child components
 *
 * Child components (EventRow, EventForm, FiltersBar) are kept "dumb" —
 * they receive props and call callbacks, but don't manage server state themselves.
 */
export default function App() {
  // Active filter state — passed to useEvents to re-fetch when changed
  const [filters, setFilters] = useState<Filters>({});

  // Modal visibility state
  const [creating, setCreating] = useState(false);
  const [editing, setEditing]   = useState<Event | null>(null); // null = closed, Event = open with data

  // Error message from the last failed create/update request
  const [formErr, setFormErr] = useState<string | undefined>();

  // Data fetching — automatically re-runs when filters change
  const { data: events, isLoading, isError } = useEvents(filters);

  // Mutation hooks — each invalidates the event list on success
  const createMut = useCreate();
  const updateMut = useUpdate();
  const removeMut = useRemove();

  // Open create modal and clear any previous error
  const openCreate = () => { setFormErr(undefined); setCreating(true); };

  // Open edit modal with the selected event
  const openEdit = (e: Event) => { setFormErr(undefined); setEditing(e); };

  // Handle create form submission
  const handleCreate = async (v: FormValues) => {
    setFormErr(undefined);
    try {
      await createMut.mutateAsync({ name: v.name, description: v.description ?? null, from: v.from, to: v.to });
      setCreating(false); // close modal on success
    } catch (e) { setFormErr(e instanceof Error ? e.message : 'Error'); }
  };

  // Handle edit form submission — only sends changed fields
  const handleUpdate = async (v: FormValues) => {
    if (!editing) return;
    setFormErr(undefined);
    try {
      await updateMut.mutateAsync({ id: editing.id, data: { name: v.name, description: v.description, from: v.from, to: v.to } });
      setEditing(null); // close modal on success
    } catch (e) { setFormErr(e instanceof Error ? e.message : 'Error'); }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">

      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <span className="text-sm font-semibold tracking-wide text-zinc-100">Events</span>
        <button onClick={openCreate}
          className="flex items-center gap-2 px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors">
          <Plus className="w-4 h-4" />New Event
        </button>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-6 flex flex-col gap-4">

        {/* Filter bar — calls setFilters which triggers a new API fetch */}
        <FiltersBar onChange={setFilters} />

        {/* Result count */}
        {events && (
          <p className="text-xs text-zinc-600">{events.length} event{events.length !== 1 ? 's' : ''}</p>
        )}

        {/* Loading spinner */}
        {isLoading && (
          <div className="flex justify-center py-20">
            <span className="w-6 h-6 border-2 border-zinc-700 border-t-zinc-400 rounded-full animate-spin" />
          </div>
        )}

        {/* Error state — shown when the API request fails (e.g. backend is down) */}
        {isError && (
          <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-3">
            Failed to load events. Is the backend running?
          </p>
        )}

        {/* Empty state */}
        {!isLoading && !isError && events?.length === 0 && <Empty onAdd={openCreate} />}

        {/* Events list */}
        {!isLoading && !isError && events && events.length > 0 && (
          <div className="border border-zinc-800 rounded-xl overflow-hidden">
            {events.map(e => (
              <EventRow
                key={e.id}
                event={e}
                onEdit={openEdit}
                onDelete={id => removeMut.mutateAsync(id)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Create modal */}
      <Modal open={creating} onClose={() => setCreating(false)} title="New Event">
        <EventForm onSubmit={handleCreate} onCancel={() => setCreating(false)} loading={createMut.isPending} error={formErr} />
      </Modal>

      {/* Edit modal — only renders EventForm when an event is selected */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Event">
        {editing && (
          <EventForm event={editing} onSubmit={handleUpdate} onCancel={() => setEditing(null)} loading={updateMut.isPending} error={formErr} />
        )}
      </Modal>
    </div>
  );
}