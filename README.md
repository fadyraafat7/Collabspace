# CollabSpace

A team collaboration workspace — projects, kanban tasks, teams, meetings, files, chat, reports and an AI assistant — built with **React 19, TypeScript and Tailwind CSS 4** on top of the CollabSpace REST API.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
npm run lint
```

The API base URL defaults to `https://collabspace.huma-volve.com/api/v1`. To point at another backend, copy `.env.example` to `.env` and change `VITE_API_URL`.

## Features

| Area | What you can do |
| --- | --- |
| Auth | Sign in (with "Remember me"), sign up, Google sign-in, forgot password → 6-digit code → reset |
| Dashboard | Workspace counters, project overview chart with period filter, active projects, my tasks, meetings, files, activity |
| Projects | Search/filter, create, edit, delete. Per project: overview, kanban board, teams, chat, files, meetings |
| Tasks | Drag-and-drop kanban (with a keyboard/touch fallback), table with filters, inline status change, CRUD |
| Teams | CRUD, add/remove members with a role |
| Meetings | Schedule, attendance, private notes, threaded comments, AI summary, turn action items into tasks |
| Files | Drag-and-drop upload, authenticated download, delete |
| Reports | Project, task and team performance with charts |
| More | Global search, notifications, activity log, AI assistant, profile & password, user management (administrators) |

## Stack

- **Vite + React 19 + TypeScript** (strict)
- **Tailwind CSS 4** — design tokens live in `src/index.css` under `@theme`
- **React Router 7** for routing, **TanStack Query 5** for server state
- **Axios** with a bearer-token interceptor, **React Hook Form + Zod** for the auth forms
- **Recharts** for charts, **lucide-react** icons, **sonner** toasts

## Project structure

```
src/
  lib/          api client, endpoint services, hooks, helpers
  context/      auth session
  types/        API types
  components/   ui kit (Button, Form, Modal, …) and shared feature components
  layouts/      auth shell and app shell (top navigation bar)
  pages/        one file or folder per route
```

## Notes on the API

- The token is kept in `localStorage` when "Remember me" is ticked, otherwise in `sessionStorage`. A `401` on any request ends the session.
- A self-registered account is a **Team Member**: the API rejects create/edit/delete on projects, tasks, teams and meetings (`403`), so those controls are only shown to Administrators and Project Managers (`useCanManage`).
- File uploads must belong to a project, so the global Files page asks for one first.
- Several list and chart endpoints don't document their response shape. `normalizeList` (`src/lib/api.ts`), `normalizeKanban` (`src/lib/utils.ts`) and `AutoChart` accept the common envelopes, so check those first if a list or chart renders empty against real data.
- Google sign-in redirects to the URL the backend returns and expects to land back on `/auth/callback` with `?token=` or `?code=`. The backend's OAuth redirect URI must point there for the flow to complete.
