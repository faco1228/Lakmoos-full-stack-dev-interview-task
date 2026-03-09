import axios from 'axios';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

// ─── Types ────────────────────────────────────────────────────────────────────
// Shared TypeScript interfaces used across the entire frontend.
// Must match the shape of data returned by the backend.

export interface Event {
  id: number;
  name: string;
  description: string | null;
  from: string; // ISO date string
  to: string;   // ISO date string
}

export interface Filters {
  name?: string;     // partial name search
  dateFrom?: string; // events starting on or after this date
  dateTo?: string;   // events starting on or before this date
}

// ─── Form validation ──────────────────────────────────────────────────────────
// Zod schema validates form inputs on the client side before sending to backend.
// This gives instant feedback to the user without waiting for a server response.
// Note: backend also validates independently for security.

export const schema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  description: z.string().optional(),
  from: z.string().min(1, 'Start is required'),
  to: z.string().min(1, 'End is required'),
}).refine(d => !d.from || !d.to || new Date(d.to) > new Date(d.from), {
  message: 'End must be after start',
  path: ['to'],
});

export type FormValues = z.infer<typeof schema>;

// ─── HTTP client ──────────────────────────────────────────────────────────────
// Axios instance with base URL pointing to the API.
// The Vite dev server proxies /api → http://localhost:3000 (see vite.config.ts).
// The response interceptor extracts readable error messages from backend errors.

const http = axios.create({ baseURL: '/api' });

http.interceptors.response.use(
  r => r,
  err => {
    // Backend may return a single string or an array of validation messages
    const msg = err.response?.data?.message;
    return Promise.reject(new Error(Array.isArray(msg) ? msg.join(', ') : msg ?? err.message));
  }
);

// API functions — each maps to one backend endpoint
export const api = {
  list:   (f?: Filters) => http.get<Event[]>('/events', { params: f }).then(r => r.data),
  create: (data: Omit<Event, 'id'>) => http.post<Event>('/events', data).then(r => r.data),
  update: (id: number, data: Partial<Omit<Event, 'id'>>) => http.patch<Event>(`/events/${id}`, data).then(r => r.data),
  remove: (id: number) => http.delete(`/events/${id}`),
};

// ─── TanStack Query hooks ─────────────────────────────────────────────────────
// Hooks wrap API calls with caching, loading states and automatic refetching.
// After any mutation (create/update/delete) the event list is invalidated,
// which triggers an automatic refetch so the UI stays in sync with the server.

const KEY = 'events';

// Helper: invalidates the cached event list to trigger a fresh fetch
const invalidate = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ queryKey: [KEY] });

// Fetch events (re-runs automatically when filters change)
export const useEvents = (f?: Filters) => useQuery({ queryKey: [KEY, f], queryFn: () => api.list(f) });

// Create, update, delete — each invalidates the list on success
export const useCreate = () => { const qc = useQueryClient(); return useMutation({ mutationFn: api.create,                               onSuccess: () => invalidate(qc) }); };
export const useUpdate = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }: { id: number; data: Partial<Omit<Event, 'id'>> }) => api.update(id, data), onSuccess: () => invalidate(qc) }); };
export const useRemove = () => { const qc = useQueryClient(); return useMutation({ mutationFn: api.remove,                              onSuccess: () => invalidate(qc) }); };