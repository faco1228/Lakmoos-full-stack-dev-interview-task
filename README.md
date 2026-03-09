# Events Manager

A full-stack CRUD app for managing events: create, edit, delete and filter them by name or date range.
Originally built as a take-home assignment for a full-stack developer position at Lakmoos AI.

**Stack:** NestJS · PostgreSQL · TypeORM · React · TypeScript · TanStack Query · Tailwind · Docker

![Event list](docs/screenshot.png)
![Editing an event](docs/edit-event.png)

## Features

- Full CRUD over a REST API
- Filtering by name (case-insensitive partial match) and date range
- Validation on both sides: Zod + React Hook Form on the client, `class-validator` DTOs on the server
- Business rule enforced on both sides: an event must end after it starts
- Server state handled by TanStack Query (caching, refetch after mutations)
- Backend and database run with one command via Docker Compose (multi-stage Dockerfile, DB health check)

## Getting started

Requirements: Docker, Node.js 20+

```bash
make start
```

or manually:

```bash
docker compose up -d --build        # PostgreSQL + backend on :3000
cd frontend && npm install && npm run dev   # frontend on :5173
```

Open **http://localhost:5173**.

| Command      | What it does                          |
|--------------|---------------------------------------|
| `make up`    | start backend + database              |
| `make dev`   | start frontend dev server             |
| `make down`  | stop containers (data is kept)        |
| `make clean` | stop containers and delete DB data    |
| `make logs`  | follow backend logs                   |

## API

| Method | Endpoint                                  | Description        |
|--------|-------------------------------------------|--------------------|
| GET    | `/api/events?name=&dateFrom=&dateTo=`     | list / filter      |
| POST   | `/api/events`                             | create             |
| PATCH  | `/api/events/:id`                         | partial update     |
| DELETE | `/api/events/:id`                         | delete             |

Event model: `id`, `name` (required, max 255), `description` (optional), `from`, `to` (ISO datetimes, `to > from`).

## Project structure

```
├── docker-compose.yml        # PostgreSQL + backend
├── Makefile
├── backend/
│   ├── Dockerfile            # multi-stage build
│   └── src/app.ts            # entity, DTOs, service, controller, bootstrap
└── frontend/src/
    ├── lib/api.ts            # types, Zod schema, API client, query hooks
    ├── components/           # UI components
    └── pages/EventsPage.tsx
```

## What I'd improve next

- Split the backend into proper NestJS modules (`events/` with its own module, controller, service)
- Database migrations instead of TypeORM `synchronize`
- Unit tests for the service and e2e tests for the API
- Pagination for the event list

---

Built with help from Claude AI and online documentation.