# Security

## Tenant Isolation

Tenant isolation is enforced at three layers:

1. **Middleware** (`src/middleware.ts`): Verifies the access JWT from the `accessToken` httpOnly cookie. Sets the `x-user-id` header for downstream routes. Does not validate workspace membership — that happens at the route level.

2. **Route Guard** (`src/lib/api.ts:requireMember`): Queries `WorkspaceMember` for the requesting user and the target workspace (via `x-workspace-id` header or resource's workspace). Returns `404 Not Found` if no membership exists. Returns `403 Forbidden` if the user's role is insufficient for the requested operation.

3. **Query Scoping**: All Prisma queries for workspace-scoped resources join through the workspace relationship. Projects are filtered by `workspaceId`. Tasks are looked up via `Task.project.workspaceId`. No query fetches a resource by ID alone without verifying workspace membership.

### Security Properties

- Cross-workspace resource access returns `404` (not `403`) to prevent resource ID enumeration attacks.
- Workspace membership is checked on every workspace-scoped request.
- Role-based permissions are enforced server-side; any client-side role checks are UI-only and not security boundaries.
- The `x-user-id` header is set by middleware and should never be trusted from client requests directly.

## Authentication

- **Access tokens**: JWT signed with HS256, 15-minute expiry, delivered via httpOnly cookie
- **Refresh tokens**: UUID stored in the database, 30-day sliding expiry, single-use rotation (old token deleted on refresh)
- **Passwords**: bcrypt with cost factor 12
- **Password reset tokens**: UUID, 1-hour expiry, single-use (marked with `usedAt`)

## Email (Mocked)

All emails are mocked to stdout in development:
- Password reset links are logged to the server console
- Workspace email invites are logged to the server console
- Nightly digest emails are logged to the server console

In production, replace `console.log` calls in `src/lib/jobs.ts` and auth routes with an actual email provider (e.g., Resend, SendGrid, AWS SES).

## Reporting Vulnerabilities

If you discover a security vulnerability, please open an issue or contact the maintainers directly.
