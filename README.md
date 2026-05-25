# Project Tracker

A Linear-lite project management tool with real-time kanban boards, workspace collaboration, and background job processing.

## Quick Start

```bash
# 1. Start PostgreSQL
docker-compose up -d

# 2. Install dependencies
pnpm install

# 3. Run database migrations
pnpm prisma:deploy

# 4. Start the dev server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Stack

- **Next.js 14** (App Router)
- **TypeScript** (strict mode)
- **Prisma** + **PostgreSQL**
- **Tailwind CSS**
- **jose** (JWT)
- **Zod** (validation)
- **pg-boss** (background jobs)
- **@dnd-kit/core** (drag-and-drop)
- **Vitest** + **Playwright** (testing)

## Project Structure

```
src/
  app/              # Next.js App Router pages
    (auth)/         # Auth pages (login, signup, password reset)
    (app)/          # Authenticated app shell
    api/v1/         # REST API routes
  components/       # React components
  lib/              # Utilities (auth, prisma, API helpers, jobs)
tests/
  integration/      # Vitest integration tests
  e2e/              # Playwright E2E tests
prisma/
  schema.prisma     # Database schema
docs/
  superpowers/
    specs/          # Design spec
    plans/          # Implementation plan
```

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start development server |
| `pnpm build` | Build for production |
| `pnpm test` | Run integration tests (Vitest) |
| `pnpm test:e2e` | Run E2E tests (Playwright) |
| `pnpm prisma:migrate` | Create a new migration |
| `pnpm prisma:deploy` | Deploy migrations |
| `pnpm prisma:studio` | Open Prisma Studio |

## Authentication

- JWT access tokens (15-minute expiry, httpOnly cookie)
- Refresh tokens (30-day sliding expiry, stored in database, single-use rotation)
- Passwords hashed with bcrypt (cost factor 12)
- Password reset via UUID token (1-hour expiry, single-use)

## Authorization

Workspace-scoped role-based access control:

| Role | Permissions |
|------|-------------|
| Owner | Full access |
| Admin | Manage projects, tasks, members |
| Member | Create tasks, comment |
| Viewer | Read-only |

## Real-Time Updates

Server-Sent Events (SSE) at `/api/v1/stream` broadcast workspace events:
- `task_created`
- `task_updated`
- `task_deleted`
- `comment_added`

## Background Jobs

pg-boss runs inside the Next.js process. Scheduled jobs:
- **nightly-digest** — runs at 2 AM in each workspace's timezone, emails a digest of unread comments, status changes, and new assignments (mocked to stdout in development).

## Testing

### Integration Tests

```bash
pnpm test
```

Covers:
- Task state machine enforcement
- Tenant isolation (cross-workspace access returns 404)
- Nightly digest composition

### E2E Tests

```bash
pnpm test:e2e
```

Covers:
- Full auth flow (signup, login, logout)
- Kanban board navigation

## Architecture

- REST API under `/api/v1` with JSON envelope responses (`{ data, error }`)
- SSE at `/api/v1/stream` for real-time workspace events
- pg-boss worker runs inside the Next.js process
- JWT auth with httpOnly cookies and sliding 30-day refresh tokens
- Three-layer tenant isolation: middleware (JWT) → route guard (`requireMember`) → query scoping

## License

MIT
