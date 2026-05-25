# Project Tracker (Linear-lite) — Design Spec

## Project Context

Greenfield build. Single repo, boots with `docker-compose up && pnpm install && pnpm prisma migrate deploy && pnpm dev`.

## Stack

- Next.js 14 App Router (strict TypeScript)
- Prisma + PostgreSQL
- Tailwind CSS
- jose (JWT)
- Zod (validation)
- pg-boss (background jobs)
- Vitest + Playwright (testing)

## Architecture

### Containers

```
Docker Compose Network
┌─────────────┐   ┌─────────────┐
│   Next.js   │◄──┤  Postgres   │
│   (App +    │   │  (Prisma +  │
│   pg-boss)  │   │   pg-boss)  │
└─────────────┘   └─────────────┘
```

- **Next.js:** App Router, REST API, SSE endpoint, pg-boss worker (same process).
- **Postgres:** Prisma migrations + pg-boss job queue tables (auto-created).

### App Router Structure

```
app/
  (auth)/
    login/page.tsx
    signup/page.tsx
    forgot-password/page.tsx
    reset-password/page.tsx
  (app)/
    layout.tsx              ← auth guard + workspace context
    page.tsx                ← redirect to last workspace
    workspaces/page.tsx     ← workspace list
    w/[slug]/
      layout.tsx            ← workspace shell (sidebar + top bar)
      projects/page.tsx     ← project list
      projects/[projectId]/page.tsx  ← kanban board
  api/v1/
    auth/...
    workspaces/...
    projects/...
    tasks/...
    stream/route.ts         ← SSE endpoint
```

### Key Abstractions

- `middleware.ts` — global request interceptor: verifies access JWT, sets `x-user-id`.
- `lib/auth.ts` — JWT creation/verification (jose), refresh token rotation (sliding 30d).
- `lib/permissions.ts` — role-based action guards + permission map.
- `lib/api.ts` — `requireMember(workspaceId, minimumRole?)`, standard response envelope helpers.
- `lib/stream.ts` — SSE connection manager: `Map<workspaceId, Set<Response>>`.
- `lib/jobs.ts` — pg-boss worker init + job definitions.

## Database Schema (Prisma)

### Enums

- `Role`: `OWNER`, `ADMIN`, `MEMBER`, `VIEWER`
- `TaskStatus`: `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`
- `TaskPriority`: `LOW`, `MED`, `HIGH`
- `ActivityType`: `CREATED`, `STATUS_CHANGED`, `ASSIGNED`, `UNASSIGNED`, `COMMENTED`
- `InviteType`: `OPEN_LINK`, `EMAIL`

### Models

```prisma
model User {
  id            String    @id @default(cuid())
  email         String    @unique
  name          String
  passwordHash  String
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  memberships   WorkspaceMember[]
  assignedTasks Task[]    @relation("TaskAssignee")
  comments      Comment[]
  refreshTokens RefreshToken[]
  passwordResets PasswordReset[]
  activities    Activity[]
}

model RefreshToken {
  id        String   @id @default(cuid())
  userId    String
  tokenHash String   @unique
  expiresAt DateTime
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model PasswordReset {
  id        String    @id @default(cuid())
  userId    String
  tokenHash String    @unique
  expiresAt DateTime
  createdAt DateTime  @default(now())
  usedAt    DateTime?
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Workspace {
  id          String   @id @default(cuid())
  name        String
  slug        String   @unique
  timezone    String   @default("UTC")
  inviteCode  String?  @unique
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  ownerId    String
  owner      User            @relation(fields: [ownerId], references: [id])
  members    WorkspaceMember[]
  projects   Project[]
  invites    WorkspaceInvite[]
}

model WorkspaceMember {
  id          String   @id @default(cuid())
  workspaceId String
  userId      String
  role        Role     @default(MEMBER)
  joinedAt    DateTime @default(now())
  lastDigestAt DateTime?

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([workspaceId, userId])
}

model WorkspaceInvite {
  id          String     @id @default(cuid())
  workspaceId String
  type        InviteType
  email       String?
  code        String     @unique
  role        Role       @default(MEMBER)
  expiresAt   DateTime
  usedAt      DateTime?
  createdAt   DateTime   @default(now())

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@unique([workspaceId, code])
}

model Project {
  id          String   @id @default(cuid())
  workspaceId String
  name        String
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  tasks       Task[]
}

model Task {
  id          String     @id @default(cuid())
  projectId   String
  title       String
  description String?
  status      TaskStatus @default(TODO)
  priority    TaskPriority @default(MED)
  assigneeId  String?
  dueDate     DateTime?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt

  project     Project    @relation(fields: [projectId], references: [id], onDelete: Cascade)
  assignee    User?      @relation("TaskAssignee", fields: [assigneeId], references: [id], onDelete: SetNull)
  comments    Comment[]
  activities  Activity[]
}

model Comment {
  id        String    @id @default(cuid())
  taskId    String
  authorId  String
  content   String
  parentId  String?
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  task      Task      @relation(fields: [taskId], references: [id], onDelete: Cascade)
  author    User      @relation(fields: [authorId], references: [id], onDelete: Cascade)
  parent    Comment?  @relation("CommentReplies", fields: [parentId], references: [id], onDelete: Cascade)
  replies   Comment[] @relation("CommentReplies")
}

model Activity {
  id        String       @id @default(cuid())
  taskId    String
  type      ActivityType
  actorId   String?
  oldValue  String?
  newValue  String?
  createdAt DateTime     @default(now())

  task      Task         @relation(fields: [taskId], references: [id], onDelete: Cascade)
  actor     User?        @relation(fields: [actorId], references: [id], onDelete: SetNull)
}
```

## REST API

All routes are prefixed with `/api/v1`. All responses are JSON envelope:

```json
{ "data": ..., "error": null }
{ "data": null, "error": { "code": "...", "message": "..." } }
```

### Auth Routes (no workspace header)

| Method | Route | Body | Response |
|--------|-------|------|----------|
| POST | `/auth/signup` | `{ email, name, password }` | `{ user }` + `Set-Cookie: accessToken; refreshToken` |
| POST | `/auth/login` | `{ email, password }` | `{ user }` + cookies |
| POST | `/auth/refresh` | (reads `refreshToken` cookie) | `{ user }` + new cookies (sliding 30d) |
| POST | `/auth/logout` | (reads cookies) | clears cookies |
| POST | `/auth/forgot-password` | `{ email }` | 204 (email logged to console) |
| POST | `/auth/reset-password` | `{ token, password }` | 204 |

### Workspace Routes

| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/workspaces` | access token | list user's workspaces |
| POST | `/workspaces` | access token | create workspace, auto `OWNER` |
| GET | `/workspaces/:id` | access token + member | full workspace data |
| POST | `/workspaces/:id/invites` | access token + admin/owner | `{ type, email?, role }` → `{ invite }` |
| POST | `/workspaces/:id/join` | access token | `{ code }` → joins workspace |

### Project Routes (`x-workspace-id` required)

| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/projects` | member+ | list workspace projects |
| POST | `/projects` | admin+ | create |
| GET | `/projects/:id` | member+ | with tasks summary |
| PATCH | `/projects/:id` | admin+ | update name/description |
| DELETE | `/projects/:id` | owner/admin | delete |

### Task Routes (`x-workspace-id` required)

| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/projects/:id/tasks` | member+ | list/filter by status/assignee |
| POST | `/projects/:id/tasks` | member+ | create, auto `TODO` |
| GET | `/tasks/:id` | member+ | full task with comments + activities |
| PATCH | `/tasks/:id` | member+ | status, priority, assignee, due, title, description; **enforces state machine** |
| DELETE | `/tasks/:id` | admin+ | hard delete |
| POST | `/tasks/:id/comments` | member+ | create comment; threaded one level |

### SSE Route

| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/stream` | access token | `x-workspace-id` header filters events. Stream format: `event: <type>\ndata: <json>\n\n` |

### Error Codes

| HTTP | Code | When |
|------|------|------|
| 401 | `UNAUTHORIZED` | missing/invalid access token |
| 403 | `FORBIDDEN` | valid token but no membership / insufficient role |
| 404 | `NOT_FOUND` | resource doesn't exist OR is in another workspace (no existence leak) |
| 409 | `INVALID_STATUS_TRANSITION` | state machine violation |
| 422 | `VALIDATION_ERROR` | Zod schema failure |

## Authorization & Tenant Isolation

### Three-Layer Enforcement

1. **Middleware (`middleware.ts`):** Verifies access JWT from `accessToken` cookie. Sets `x-user-id` on request. Does NOT validate workspace.

2. **Route Handler Guard (`lib/api.ts: requireMember`):** Every workspace-scoped handler calls this first. Queries `WorkspaceMember` for `(userId, workspaceId)` and checks role.

3. **Query Scoping:** All Prisma queries for workspace-scoped resources join through `Project.workspaceId` or `Task → Project → workspaceId`. No query ever fetches by ID alone without workspace filter.

### Permission Map

```typescript
const PERMISSIONS = {
  OWNER:  ['workspace:delete', 'workspace:update', 'member:remove', 'project:*', 'task:*'],
  ADMIN:  ['member:invite', 'member:update', 'project:*', 'task:*'],
  MEMBER: ['project:read', 'task:create', 'task:update:own', 'task:comment', 'task:assign:self'],
  VIEWER: ['project:read', 'task:read'],
};
```

- Only `OWNER` can delete workspace or remove the owner.
- `ADMIN` can manage members but cannot remove owner.
- `404` returned for cross-workspace access (prevents ID enumeration).

## UI Design

### Layout

```
┌────────────────────────────────────────────────────┐
│  [Logo]  [Workspace ▼]  [Projects ▼]    [Profile ▼] │
├──────┬───────────────────────────────────────────┤
│      │                                       │
│ Side │   Content area (route-dependent)      │
│ nav  │                                       │
│      │                                       │
└──────┴───────────────────────────────────────────┘
```

- **Left sidebar:** workspace navigation (Projects list, Members, Settings)
- **Top bar:** Workspace switcher, project breadcrumb, user avatar menu
- **(app) layout:** auth guard; redirects to `/login` if no valid token

### Pages

| Route | Content |
|-------|---------|
| `/` | redirect to last-used workspace or workspace list |
| `/workspaces` | workspace cards + create/join |
| `/w/[slug]/projects` | project list |
| `/w/[slug]/projects/[projectId]` | **Kanban board** — 4 columns (Todo / In Progress / In Review / Done). Cards show title, priority badge, assignee avatar, due date. Drag-and-drop via `@dnd-kit` |
| `/w/[slug]/projects/[projectId]?task=[taskId]` | **Task Detail Panel** (side drawer, modal on mobile). Title, description (markdown), status/priority/assignee/due date pickers, comments, activity log |

### Real-Time Updates (SSE)

- Client opens `EventSource('/api/v1/stream', { headers: { 'x-workspace-id': ... } })` on workspace load.
- Events: `task_created`, `task_updated`, `task_deleted`, `comment_added`, `member_joined`.
- On event, client optimistically updates or refetches affected data.

### Error Handling

- API errors → toast notification.
- 401 → redirect to login.
- 403 → "You don't have permission."
- Network errors → "Connection lost" banner, auto-reconnect SSE.

## State Machine

Valid transitions:

```
TODO ──────► IN_PROGRESS ──────► IN_REVIEW ──────► DONE
                ▲                                   │
                └───────────────────────────────────┘
                              (reopen: DONE → IN_PROGRESS)
```

All other backward transitions return `409 INVALID_STATUS_TRANSITION`.

## Activity Log

Append-only. Every task mutation writes one `Activity` row:

| Action | `Activity` fields |
|--------|-------------------|
| Task created | `CREATED`, `actorId` |
| Status changed | `STATUS_CHANGED`, `oldValue`, `newValue` |
| Assignee changed | `ASSIGNED` (or `UNASSIGNED`), `newValue` (userId or null) |
| Comment added | `COMMENTED`, `newValue` (commentId) |

No update or delete endpoints for `Activity`.

## Background Jobs (pg-boss)

### Job: `nightly-digest`

- **Schedule:** Single pg-boss cron `0 2 * * *` runs in UTC. The handler queries all workspaces, adjusts to each workspace's `timezone`, and spawns per-user digest jobs for workspaces whose local 2 AM falls in the execution window.
- **Per-user digest:** Collects (since `lastDigestAt`):
  - Unread comments on tasks the user is assigned to or has commented on.
  - Status changes on assigned tasks.
  - New tasks assigned to the user.
- **Output:** Composes plaintext email body, logs to `console.log` (mocked email).
- **Tracking:** Updates `WorkspaceMember.lastDigestAt` on success.
- **Resilience:** pg-boss retries 3× with backoff, dead-letter queue for permanent failures.

## Testing Strategy

### Vitest (Integration)

1. **State machine enforcement:** All 12 possible transitions. Valid → 200. Invalid → 409 `INVALID_STATUS_TRANSITION`.
2. **Tenant isolation:** Two workspaces, separate users. Cross-workspace ID queries → 404 (not 403).
3. **Role-based authorization:** Each permission boundary (viewer can't create, member can't delete project, admin can't remove owner, etc.).
4. **Invite flow:** Open link join + email invite join + expired/reused invite rejection.
5. **Digest job composition:** Mock Prisma, run compose function, assert email body contains expected items.

### Playwright (E2E)

1. **Full flow:** signup → login → create workspace → create project → create task.
2. **Kanban DnD:** drag task between columns, reload page, verify status persisted.
3. **Comments:** post comment, reply, verify one-level nesting (no nested reply button on replies).

## Open Questions / Deferrals

1. **Task ordering within columns:** The schema has no `position` field. Drag-and-drop between columns changes status; ordering within a column is not persisted (always sorted by `updatedAt` desc). Add `position` field later if needed.
2. **Email delivery:** Currently stdout-only. SMTP integration is a future enhancement.
3. **File attachments:** Not in scope.
4. **Workspace deletion:** Only OWNER can delete. Soft-delete vs hard-delete TBD when implementing.
