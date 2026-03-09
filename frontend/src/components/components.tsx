import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { format, parseISO } from 'date-fns';
import { X, Plus, Pencil, Trash2, Search, CalendarDays } from 'lucide-react';
import { schema, type FormValues, type Event, type Filters } from '../lib/api';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt       = (iso: string) => format(parseISO(iso), 'dd MMM yyyy'); // "01 Jun 2024"
const fmtTime   = (iso: string) => format(parseISO(iso), 'HH:mm');       // "09:00"
const toLocal   = (iso: string) => iso.slice(0, 16);                     // ISO → datetime-local input format
const fromLocal = (s: string)   => new Date(s).toISOString();            // datetime-local input → ISO

// ─── Modal ────────────────────────────────────────────────────────────────────
// Generic overlay dialog used for create, edit and delete confirmation.
// Clicking the backdrop calls onClose to dismiss.

export function Modal({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <span className="text-sm font-medium text-zinc-100">{title}</span>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

// ─── EventForm ────────────────────────────────────────────────────────────────
// Reused for both creating and editing events.
// When `event` prop is passed, the form pre-fills with existing values (edit mode).
// React Hook Form manages field state; Zod handles validation via zodResolver.

// Returns dynamic input classes based on whether the field has an error
const inputCls = (err?: string) =>
  `w-full bg-zinc-800 border rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-1 transition-colors ${
    err ? 'border-red-500 focus:ring-red-500' : 'border-zinc-700 hover:border-zinc-500 focus:ring-zinc-500'
  }`;

export function EventForm({ event, onSubmit, onCancel, loading, error }: {
  event?: Event;          // if provided → edit mode, otherwise → create mode
  onSubmit: (v: FormValues) => Promise<void>;
  onCancel: () => void;
  loading: boolean;       // disables the submit button while request is in flight
  error?: string;         // server-side error message to display
}) {
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name:        event?.name ?? '',
      description: event?.description ?? '',
      from:        event ? toLocal(event.from) : '',
      to:          event ? toLocal(event.to)   : '',
    },
  });

  return (
    <form onSubmit={handleSubmit(v => onSubmit({ ...v, from: fromLocal(v.from), to: fromLocal(v.to) }))} className="flex flex-col gap-3">
      {/* Server-side error banner */}
      {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

      <div className="flex flex-col gap-1">
        <label className="text-xs text-zinc-400">Name <span className="text-red-500">*</span></label>
        <input placeholder="Event name" className={inputCls(errors.name?.message)} {...register('name')} />
        {errors.name && <p className="text-xs text-red-400">{errors.name.message}</p>}
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs text-zinc-400">Description</label>
        <textarea rows={2} placeholder="Optional..." className={`${inputCls()} resize-none`} {...register('description')} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-zinc-400">Start <span className="text-red-500">*</span></label>
          <input type="datetime-local" className={inputCls(errors.from?.message)} {...register('from')} />
          {errors.from && <p className="text-xs text-red-400">{errors.from.message}</p>}
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-zinc-400">End <span className="text-red-500">*</span></label>
          <input type="datetime-local" className={inputCls(errors.to?.message)} {...register('to')} />
          {errors.to && <p className="text-xs text-red-400">{errors.to.message}</p>}
        </div>
      </div>

      <div className="flex gap-2 justify-end pt-1">
        <button type="button" onClick={onCancel} disabled={loading}
          className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200 transition-colors disabled:opacity-40">
          Cancel
        </button>
        <button type="submit" disabled={loading}
          className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors disabled:opacity-40 flex items-center gap-2">
          {/* Spinner shown while request is in flight */}
          {loading && <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
          {event ? 'Save' : 'Create'}
        </button>
      </div>
    </form>
  );
}

// ─── EventRow ─────────────────────────────────────────────────────────────────
// Single row in the events list. Shows date, time, name and description.
// Edit/delete buttons appear on hover to keep the UI clean.
// Delete requires a confirmation step to prevent accidental deletion.

export function EventRow({ event, onEdit, onDelete }: {
  event: Event;
  onEdit: (e: Event) => void;
  onDelete: (id: number) => Promise<unknown>;
}) {
  const [confirm, setConfirm]   = useState(false);  // controls delete confirmation modal
  const [deleting, setDeleting] = useState(false);  // disables button during delete request

  // Derived display states
  const isPast  = new Date(event.to) < new Date();
  const isToday = fmt(event.from) === fmt(new Date().toISOString());
  const sameDay = fmt(event.from) === fmt(event.to); // used to shorten time display

  // Status badge — shown only for past and today events
  const badge = isPast
    ? <span className="text-[10px] text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded">past</span>
    : isToday
    ? <span className="text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded">today</span>
    : null;

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(event.id); }
    finally { setDeleting(false); setConfirm(false); }
  };

  return (
    <>
      <div className={`flex items-center gap-4 px-4 py-3 border-b border-zinc-800 hover:bg-zinc-800/50 transition-colors group ${isPast ? 'opacity-50' : ''}`}>
        {/* Date block — fixed width so all rows align */}
        <div className="w-24 shrink-0 text-right">
          <p className="text-xs font-medium text-zinc-300">{fmt(event.from)}</p>
          <p className="text-xs text-zinc-500">
            {fmtTime(event.from)}–{sameDay ? fmtTime(event.to) : `${fmt(event.to)} ${fmtTime(event.to)}`}
          </p>
        </div>

        {/* Visual separator */}
        <div className="w-px h-8 bg-zinc-700 shrink-0" />

        {/* Event name and optional description */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-zinc-100 truncate">{event.name}</p>
            {badge}
          </div>
          {event.description && (
            <p className="text-xs text-zinc-500 truncate mt-0.5">{event.description}</p>
          )}
        </div>

        {/* Action buttons — hidden by default, revealed on row hover via Tailwind group */}
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button onClick={() => onEdit(event)}
            className="p-1.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-700 rounded transition-colors">
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setConfirm(true)}
            className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Delete confirmation modal */}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Delete event">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-zinc-400">Delete <span className="text-zinc-100 font-medium">"{event.name}"</span>? This cannot be undone.</p>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setConfirm(false)} className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200 transition-colors">
              Cancel
            </button>
            <button onClick={handleDelete} disabled={deleting}
              className="px-4 py-2 text-sm bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors disabled:opacity-40 flex items-center gap-2">
              {deleting && <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

// ─── FiltersBar ───────────────────────────────────────────────────────────────
// Search and date range filters. Calls onChange only when the user clicks Search
// (or presses Enter) — not on every keystroke — to avoid excessive API calls.

export function FiltersBar({ onChange }: { onChange: (f: Filters) => void }) {
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo]     = useState('');

  // Build filter object and notify parent
  const apply = () => onChange({
    name:     name || undefined,
    dateFrom: from ? new Date(from).toISOString() : undefined,
    dateTo:   to   ? new Date(to).toISOString()   : undefined,
  });

  // Reset all fields and clear filters
  const clear = () => { setName(''); setFrom(''); setTo(''); onChange({}); };

  const fieldCls = 'h-9 bg-zinc-800 border border-zinc-700 hover:border-zinc-500 text-zinc-100 placeholder:text-zinc-500 text-sm rounded-lg px-3 focus:outline-none focus:ring-1 focus:ring-zinc-500 transition-colors';

  return (
    <div className="flex flex-wrap gap-2 items-center">
      {/* Name search with icon */}
      <div className="relative flex-1 min-w-[180px]">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500 pointer-events-none" />
        <input type="text" placeholder="Search events..." value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && apply()} // allow submitting with Enter
          className={`${fieldCls} pl-9 w-full`} />
      </div>

      {/* Date range inputs */}
      <input type="date" value={from} onChange={e => setFrom(e.target.value)} className={fieldCls} />
      <input type="date" value={to}   onChange={e => setTo(e.target.value)}   className={fieldCls} />

      <button onClick={apply} className="h-9 px-4 text-sm bg-zinc-700 hover:bg-zinc-600 text-zinc-100 rounded-lg transition-colors flex items-center gap-2">
        <Search className="w-3.5 h-3.5" />Search
      </button>

      {/* Clear button only shown when filters are active */}
      {(name || from || to) && (
        <button onClick={clear} className="h-9 px-3 text-sm text-zinc-500 hover:text-zinc-200 transition-colors flex items-center gap-1">
          <X className="w-3.5 h-3.5" />Clear
        </button>
      )}
    </div>
  );
}

// ─── Empty ────────────────────────────────────────────────────────────────────
// Shown when the event list is empty (no results or no events yet).

export function Empty({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-3 text-center">
      <CalendarDays className="w-10 h-10 text-zinc-700" />
      <div>
        <p className="text-sm font-medium text-zinc-400">No events</p>
        <p className="text-xs text-zinc-600 mt-1">Create your first event</p>
      </div>
      <button onClick={onAdd} className="mt-2 px-4 py-2 text-sm bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-lg transition-colors flex items-center gap-2">
        <Plus className="w-4 h-4" />New Event
      </button>
    </div>
  );
}