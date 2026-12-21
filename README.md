# Transport Management API

A multi-tenant REST API for managing transportation operations, fleet resources, trip schedules, and passenger bookings.

Built with **Bun, TypeScript, Express 5, PostgreSQL, Prisma 7, and Redis**, this project demonstrates backend engineering practices for business applications, including tenant-scoped data access, role-based authorization, secure authentication, scheduling conflict prevention, and concurrency-safe booking management.

**GitHub:** https://github.com/shahzeb12/transport-management-api

## Business Problem

Transportation businesses need to coordinate vehicles, drivers, trips, and passenger bookings while maintaining accurate schedules and preventing resource conflicts.

This API provides a centralized backend for those workflows. It supports multiple companies, restricts access according to user roles, validates operational rules, and protects booking capacity when requests occur concurrently.

## Core Features

### Multi-Tenant Architecture
- Company-scoped data access.
- Tenant isolation across transport operations.
- Role-based access control.
- Support for multiple user roles: `SUPER_ADMIN`, `COMPANY_ADMIN`, `DISPATCHER`, `DRIVER`, and `PASSENGER`.

### Authentication and Security
- JWT-based access-token authentication.
- Refresh-token rotation.
- Hashed refresh-token storage.
- Refresh-token family tracking and reuse detection.
- Token-family revocation when reuse is detected.
- Password hashing.
- Request validation with Zod.
- Security headers with Helmet.
- Redis-backed rate limiting for authentication endpoints.

### Fleet and Driver Management
- Create, retrieve, search, and update vehicle records.
- Driver management.
- Company-scoped fleet resources.
- Driver and vehicle validation during trip scheduling.

### Trip Scheduling
- Create and manage scheduled trips.
- Assign drivers and vehicles to trips.
- Validate driver and vehicle availability.
- Prevent overlapping schedules for the same driver or vehicle.
- Exclude cancelled trips from scheduling conflicts.

### Passenger Booking
- Passenger booking management.
- Seat-capacity validation.
- Duplicate active-booking prevention.
- Transaction-based booking operations.
- PostgreSQL row-level locking to protect capacity during concurrent booking requests.
- Optional `Idempotency-Key` header for safe retries: duplicate requests replay the original response instead of creating another booking.

### GDPR Data Rights
- `DELETE /api/v1/users/me` — anonymizes the account: strips name, email, and password hash, revokes refresh tokens, clears linked driver license data, and deactivates the account while retaining bookings for operational integrity.
- `GET /api/v1/users/me/export` — returns the user's personal data (profile, bookings with trip and vehicle details, driver record) without secrets such as password hashes or token hashes.

### Background Notifications
- BullMQ queue with a worker for booking confirmations.
- Exponential retry policy (3 attempts) and structured failed-job logging.
- Worker startup and graceful shutdown wired into the server lifecycle.
- Delivery channel selection is deferred; the processor currently emits a structured log.

### Audit Logging
- Every mutating request (POST/PUT/PATCH/DELETE) is recorded in an `audit_logs` table.
- Captures actor, role, company, entity type/id, status code, and request ID.
- Failed mutations are recorded alongside successful ones for security review.
- Admin-only listing API with filters: method, status class (2xx/4xx/5xx), entity type, and text search.

### In-App Notifications
- Booking confirmations processed by the BullMQ worker are persisted per passenger.
- `GET /api/v1/notifications` lists own notifications with an unread count.
- Mark one (`PATCH /:id/read`) or all (`PATCH /read-all`) as read.

### Live Fleet Tracking
- Vehicles store their latest GPS coordinates (`currentLat`, `currentLng`, `lastLocationAt`).
- `PATCH /api/v1/vehicles/:id/location` records a position (company-scoped; admins, dispatchers, drivers).
- Trips can carry origin/destination coordinates, so routes are drawn on the map.
- `GET /api/v1/tracking/fleet` returns one snapshot for staff: vehicles, assigned driver, active trip, passenger/seat counts, remaining distance, ETA, and delay/stale-GPS flags.
- `GET /api/v1/tracking/stream` pushes the same data over Server-Sent Events; vehicle location updates are broadcast through Redis pub/sub (`fleet:{companyId}`), with a 15-second snapshot refresh and heartbeat.
- `GET /api/v1/tracking/me` returns a passenger's active ride (vehicle position, destination, ETA, seats).
- The demo frontend renders vehicles and trip routes on a Leaflet map with OpenStreetMap tiles (free, no API key), consumes the SSE stream (polling fallback), and includes a passenger "My Ride" page.

### Vehicle Movement Simulation
- Staff can drive a demo vehicle along its active trip route without leaving the browser:
  - `POST /api/v1/vehicles/:id/simulation` with `{ speedKmh }` (1-120, default 40) starts it.
  - `PATCH /api/v1/vehicles/:id/simulation` changes the speed while running.
  - `GET`/`DELETE /api/v1/vehicles/:id/simulation` inspect or stop it.
- Runs on BullMQ: every 2 seconds a job advances the vehicle toward the destination and re-enqueues itself, stopping on arrival.
- The trip moves `SCHEDULED → IN_PROGRESS` on the first step and `COMPLETED` on arrival.
- Each step publishes the same Redis fleet event as a real GPS update, so every connected map marker moves live.

### Single Sign-On (OIDC)
- Authorization Code + PKCE flow against any OIDC provider (Keycloak recommended; see `docs/sso-oidc-design.md`).
- `GET /api/v1/auth/sso/config` exposes the frontend configuration (disabled unless `OIDC_ISSUER`, `OIDC_CLIENT_ID`, and `OIDC_REDIRECT_URI` are set).
- `POST /api/v1/auth/sso/callback` exchanges the authorization code server-side, verifies the `id_token` against the provider JWKS, validates the nonce, and returns the application's own JWT + refresh token.
- External identities are stored in `external_identities`; existing local accounts are never auto-linked by email.
- The demo frontend shows "Sign in with SSO" when configured and handles the provider redirect.

Local SSO demo (no Keycloak required):

```bash
bun run idp        # dev OIDC provider on http://localhost:8080
```

Configure in the frontend of your `.env`:

```env
OIDC_ISSUER="http://localhost:8080"
OIDC_CLIENT_ID="transport-web"
OIDC_REDIRECT_URI="http://localhost:3001"
```

Then open `http://localhost:3001`, choose "Sign in with SSO", and sign in as the account `demo` (the dev provider issues `demo@example.com`). The dev IdP is for local testing only (`tools/dev-idp.ts`) and must never be used in production.

### Demo Frontend
- React single-page app served by a second Bun server (`bun run frontend`, port 3001) using Bun HTML imports.
- Pages: Login/Register, Dashboard, Bookings (with `Idempotency-Key`), Trips (with map/city origin and destination pickers), My Ride, Live Tracking, Notifications, Profile, GDPR, and admin views (Users, Vehicles, Drivers, Audit Log).
- Bus seat maps (`react-seat-select`, pinned to `1.0.0` because `1.0.2` was published without its build output) for seat selection when booking, trip occupancy in the dispatcher Trips view, and seat display on My Ride. Seat occupancy is shown from booking counts because bookings store a seat count, not individual seat numbers.
- Dark/light theme toggle, paginated tables, and loading skeletons.

## Engineering Highlights

### Concurrency-Safe Booking

Booking capacity must remain consistent even when multiple passengers attempt to reserve seats at the same time.

The booking workflow uses PostgreSQL transactions and row-level locking to protect trip capacity during concurrent requests.

This helps prevent overbooking and keeps booking operations consistent with the available seat count.

### Scheduling Conflict Prevention

Trip scheduling validates driver and vehicle availability before assigning resources.

The application prevents overlapping trips for the same driver or vehicle and excludes cancelled trips from conflict checks.

### Refresh-Token Rotation and Reuse Detection

The authentication module implements refresh-token rotation with token-family tracking.

- Refresh tokens are generated as random opaque values.
- Only token hashes are stored in the database.
- A successful refresh consumes the existing token and creates a replacement.
- Replacement tokens remain associated with the same token family.
- Reuse of a revoked token triggers revocation of the remaining active tokens in that family.
- Expired tokens and inactive user accounts are rejected.

Rotation and replacement operations are performed within a database transaction.

## Technology Stack

| Category | Technologies |
|---|---|
| Runtime | Bun |
| Language | TypeScript |
| Backend Framework | Express 5 |
| Database | PostgreSQL |
| ORM | Prisma 7 |
| Infrastructure / Rate Limiting | Redis |
| Background Jobs | BullMQ |
| Authentication | JWT, Refresh Tokens |
| Validation | Zod |
| Security | Helmet, bcryptjs |
| Rate Limiting | express-rate-limit, rate-limit-redis |
| API Documentation | Swagger UI, OpenAPI |
| Testing | Bun Test, Supertest |

## Project Structure

```text
transport-management-api/
├── prisma/
│   ├── migrations/
│   ├── schema/
│   └── seed/
├── src/
│   ├── config/
│   ├── middleware/
│   ├── modules/
│   │   ├── auth/
│   │   ├── bookings/
│   │   ├── drivers/
│   │   ├── trips/
│   │   ├── users/
│   │   └── vehicles/
│   ├── queues/
│   ├── workers/
│   ├── utils/
│   ├── app.ts
│   ├── server.ts
│   └── swagger.ts
├── docs/
│   ├── architecture.md
│   └── sso-oidc-design.md
├── tests/
│   └── integration/
├── .env.example
├── prisma.config.ts
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

Install the following:

- [Bun](https://bun.com/)
- PostgreSQL
- Redis

### 1. Clone the repository

```bash
git clone https://github.com/shahzeb12/transport-management-api.git
cd transport-management-api
```

### 2. Install dependencies

```bash
bun install
```

### 3. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Configure the following variables:

| Variable | Description |
|---|---|
| `NODE_ENV` | Application environment |
| `PORT` | API server port |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | JWT signing secret; minimum 32 characters |
| `REFRESH_TOKEN_EXPIRES_IN_DAYS` | Refresh-token lifetime in days |
| `REDIS_URL` | Redis connection URL |

Example:

```env
NODE_ENV=development
PORT=3000
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/transport_db"
JWT_ACCESS_SECRET="replace-with-a-random-secret-at-least-32-characters"
REFRESH_TOKEN_EXPIRES_IN_DAYS=7
REDIS_URL="redis://localhost:6379"
```

Replace example credentials and secrets with your own values. Never commit `.env` or files containing real credentials.

### 4. Apply database migrations

```bash
bunx prisma migrate deploy
```

Generate the Prisma Client:

```bash
bunx prisma generate
```

### 5. Seed the database

The seed operation is optional:

```bash
bun prisma/seed.ts
```

### 6. Start the development server

```bash
bun run dev
```

The API runs at:

```text
http://localhost:3000
```

The port can be changed through the `PORT` environment variable.

## API Documentation

Swagger UI:

```text
http://localhost:3000/api-docs
```

API base path:

```text
/api/v1
```

### API Modules

| Module | Base Path |
|---|---|
| Authentication | `/api/v1/auth` |
| Users | `/api/v1/users` |
| Vehicles | `/api/v1/vehicles` |
| Drivers | `/api/v1/drivers` |
| Trips | `/api/v1/trips` |
| Bookings | `/api/v1/bookings` |
| Notifications | `/api/v1/notifications` |
| Tracking | `/api/v1/tracking` |
| Audit Logs | `/api/v1/audit-logs` |

### Authentication Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/register` | Register an account |
| POST | `/api/v1/auth/login` | Authenticate a user |
| GET | `/api/v1/auth/me` | Retrieve the authenticated user |
| POST | `/api/v1/auth/refresh` | Rotate a refresh token |
| POST | `/api/v1/auth/logout` | Revoke a refresh token |
| PATCH | `/api/v1/auth/profile` | Update display name |
| PATCH | `/api/v1/auth/password` | Change password (revokes all sessions) |

### User and GDPR Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/users` | List company users (admin) |
| DELETE | `/api/v1/users/me` | Anonymize the authenticated account (GDPR erasure) |
| GET | `/api/v1/users/me/export` | Export the authenticated user's personal data (GDPR portability) |

Refer to Swagger UI for request schemas, response formats, and authorization requirements.

## Database and Migrations

The Prisma schema is organized into multiple files under `prisma/schema/`.

Create a development migration:

```bash
bunx prisma migrate dev --name migration_name
```

Apply pending migrations:

```bash
bunx prisma migrate deploy
```

Check migration status:

```bash
bunx prisma migrate status
```

Generate the Prisma Client:

```bash
bunx prisma generate
```

## Testing

Run the test suite:

```bash
bun test
```

Run integration tests:

```bash
bun run test:integration
```

Integration tests use a separate `.env.test` configuration and a dedicated test database.

Apply migrations to the test database before running integration tests:

```bash
NODE_ENV=test bunx prisma migrate deploy
```

**Important:** Keep the test database separate from development and production databases. Never run integration tests against a production database.

## Build

Compile the TypeScript application:

```bash
bun run build
```

Start the application:

```bash
bun run start
```

Ensure PostgreSQL, Redis, and the required environment variables are configured before starting the application.

## Project Scope

This repository is a backend engineering project demonstrating API architecture, database-driven business workflows, authentication, authorization, and concurrency handling.

Deployment and production hosting are not currently part of the project scope.

## License

No license has been specified for this project.