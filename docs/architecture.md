# Transport Management API — Architecture

## 1. Project Overview

The Transport Management API is a TypeScript-based backend application built with 
Bun, Express 5, PostgreSQL, Prisma 7, and Redis.

It follows a **modular monolith architecture**, organizing business functionality 
into separate modules while sharing a common application layer, security 
controls, and infrastructure.

The system supports transport companies in managing:

- Company users and access permissions
- Vehicles and drivers
- Trip scheduling
- Passenger bookings
- Authentication and session management

The application uses company-level data isolation to support multiple transport 
companies within the same backend.

---

## 2. High-Level System Architecture

This diagram presents the overall application structure and its major components.

```mermaid
flowchart TB
    Client["API Clients<br/>Web · Mobile · Postman"]

    subgraph API["Transport Management API"]
        direction TB

        App["Express 5 Application<br/>Request Middleware · API Routing"]

        subgraph Middleware["Shared Middleware"]
            direction LR
            Audit["Audit Logging"]
            Idem["Idempotency"]
        end

        subgraph Modules["Business Modules"]
            direction LR
            Auth["Authentication"]
            Users["User Management<br/>GDPR"]
            Fleet["Fleet Management<br/>Vehicles · Drivers"]
            Trips["Trip Scheduling"]
            Bookings["Passenger Bookings"]
        end

        Security["Shared Security Controls<br/>JWT Authentication · RBAC · Tenant 
Isolation"]

        App --> Middleware
        Middleware --> Modules
        Modules --> Security
    end

    subgraph Infrastructure["Infrastructure & Data"]
        direction LR
        PostgreSQL[("PostgreSQL<br/>Prisma 7")]
        Redis[("Redis<br/>Rate Limiting · Idempotency Locks")]
        BullMQ["BullMQ Worker<br/>Booking Notifications"]
    end

    Client --> App
    Security --> PostgreSQL
    Auth --> Redis
    Idem --> Redis
    Bookings --> BullMQ
```

### Architecture Summary

| Layer | Responsibility |
|---|---|
| API Layer | Handles incoming HTTP requests and routes them to application 
modules |
| Audit Middleware | Records every mutating request (success and failure) to the 
`audit_logs` table |
| Idempotency Middleware | Enforces `Idempotency-Key` semantics on booking 
creation using Redis-backed locks |
| Authentication | Registration, login, current-user lookup, refresh, and logout 
|
| User Management | User-related operations, access control, and GDPR data 
rights |
| Fleet Management | Vehicle and driver management |
| Trip Scheduling | Trip creation, updates, scheduling, and retrieval |
| Passenger Bookings | Booking creation, retrieval, and cancellation |
| Security | JWT authentication, RBAC, and company-level tenant isolation |
| PostgreSQL | Primary relational database |
| Prisma | Database access and ORM |
| Redis | Authentication rate limiting and idempotency locks |
| BullMQ Worker | Asynchronous booking confirmation notification jobs |

---

## 3. Application Request Flow

The application uses Express middleware and versioned API routes.

### Application Entry Point

The application is initialized through `src/app.ts`.

Global middleware is registered in this order:

1. Request ID middleware
2. Request logging middleware
3. Helmet security middleware
4. CORS middleware
5. Express JSON body parser with a 1 MB limit

### API Routes

| Route | Module |
|---|---|
| `/api/v1/auth` | Authentication |
| `/api/v1/users` | User Management |
| `/api/v1/vehicles` | Vehicle Management |
| `/api/v1/drivers` | Driver Management |
| `/api/v1/trips` | Trip Scheduling |
| `/api/v1/bookings` | Passenger Bookings |
| `/api/v1/tracking` | Fleet Tracking |
| `/health` | Health Check |
| `/api-docs` | Swagger UI / OpenAPI Documentation |

### Request Lifecycle

```mermaid
flowchart TD
    Client["API Client"]
    Middleware["Global Express Middleware<br/>Request ID · Logging · Audit"]
    Router["API Route"]
    Auth["Authentication Middleware"]
    Role["Role Authorization"]
    Idem["Idempotency Middleware<br/>(POST /bookings only)"]
    Controller["Controller"]
    Service["Business Service"]
    Database[("PostgreSQL")]
    Response["HTTP Response"]
    Error["Central Error Handling"]
    AuditWrite["Audit Log Write<br/>(on finish)"]

    Client --> Middleware
    Middleware --> Router
    Router --> Auth
    Auth --> Role
    Role --> Idem
    Idem --> Controller
    Controller --> Service
    Service --> Database
    Database --> Service
    Service --> Controller
    Controller --> Response

    Middleware -. "mutating request" .-> AuditWrite
    Auth -. "Authentication failure" .-> Error
    Role -. "Authorization failure" .-> Error
    Idem -. "Idempotency conflict" .-> Error
    Service -. "Application error" .-> Error
```

Note: Authentication and role authorization are applied to protected routes. 
Public routes, such as registration and login, do not use the same route-level 
authentication flow. The audit middleware records every mutating request 
(POST/PUT/PATCH/DELETE), including failed ones, asynchronously on response 
finish. The idempotency middleware is applied only to `POST /api/v1/bookings`.

---

## 4. Business Modules

The application separates business functionality into independent modules.

### 4.1 Authentication Module

Location:

`src/modules/auth/`

Responsibilities:

- Passenger registration
- User login
- Current-user profile retrieval
- Access-token issuance
- Refresh-token issuance and rotation
- Refresh-token revocation
- Refresh-token reuse detection

Authentication endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Register a passenger |
| POST | `/api/v1/auth/login` | Authenticate a user |
| GET | `/api/v1/auth/me` | Retrieve current-user profile |
| POST | `/api/v1/auth/refresh` | Rotate refresh token |
| POST | `/api/v1/auth/logout` | Revoke supplied refresh token |

Public registration explicitly assigns the `PASSENGER` role.

### 4.2 User Management Module

Location:

`src/modules/users/`

Responsibilities:

- User-related administrative access
- Role-based access to user listing
- GDPR data export
- Account anonymization (GDPR erasure)

The reviewed routes restrict access to `SUPER_ADMIN` and `COMPANY_ADMIN` for 
user listing. GDPR self-service endpoints are available to any authenticated 
user.

GDPR endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/users/me/export` | Export the authenticated user's personal 
data |
| DELETE | `/api/v1/users/me` | Anonymize the authenticated account |

Anonymization strips name, email, and password hash, revokes all refresh 
tokens, clears linked driver license data, and deactivates the account while 
retaining bookings for operational integrity.

### 4.3 Fleet Management Module

Location:

`src/modules/vehicles/`

Responsibilities:

- Vehicle creation
- Vehicle listing
- Vehicle detail retrieval
- Vehicle updates
- Active/inactive vehicle management
- Company-scoped vehicle records

Vehicle operations use the authenticated user's company context to enforce tenant 
scoping.

### 4.4 Driver Management Module

Location:

`src/modules/drivers/`

Responsibilities:

- Driver creation
- Driver listing
- Driver detail retrieval
- Driver updates
- Driver availability
- License information
- Linking drivers to company users
- Company-scoped driver records

Driver creation validates linked users against company ownership, role, active 
status, and existing driver associations.

### 4.5 Trip Scheduling Module

Location:

`src/modules/trips/`

Responsibilities:

- Trip creation
- Trip listing and filtering
- Trip detail retrieval
- Trip updates
- Driver assignment
- Vehicle assignment
- Schedule conflict validation
- Trip status transitions

Trip creation validates that the driver and vehicle belong to the requesting 
company and are available for assignment.

The service also checks for overlapping schedules involving the same driver or 
vehicle.

Supported status transitions:

| Current Status | Allowed Next Status |
|---|---|
| SCHEDULED | IN_PROGRESS, CANCELLED |
| IN_PROGRESS | COMPLETED, CANCELLED |
| COMPLETED | None |
| CANCELLED | None |

### 4.6 Passenger Booking Module

Location:

`src/modules/bookings/`

Responsibilities:

- Passenger booking creation
- Booking listing
- Booking cancellation
- Seat availability validation
- Duplicate active booking prevention
- Company-scoped trip access
- Booking concurrency protection
- Idempotent booking creation via `Idempotency-Key` header
- Enqueue of booking confirmation notification job

Booking creation runs inside a database transaction and locks the corresponding 
trip row before checking available capacity.

This prevents concurrent booking requests from overselling seats under the 
implemented locking strategy.

After a successful booking commit, a notification job is enqueued on the 
BullMQ queue. The job is processed asynchronously by a worker that currently 
emits a structured log; the delivery channel (email/SMS) is deferred.

### 4.7 Audit Logging Middleware

Location:

`src/middleware/audit.middleware.ts`

Responsibilities:

- Record every mutating request (POST/PUT/PATCH/DELETE) to the `audit_logs` 
table
- Capture actor ID, role, company ID, entity type, entity ID, status code, and 
request ID
- Derive entity data from the request URL so that both successful and failed 
mutations are captured correctly
- Failures are logged best-effort without interrupting the request response

### 4.8 Idempotency Middleware

Location:

`src/middleware/idempotency.middleware.ts`

Responsibilities:

- Validate `Idempotency-Key` header format (UUID)
- Scope keys to the authenticated user
- Acquire a Redis-backed lock before processing the request
- Replay the original response for duplicate requests (with 
`Idempotency-Replayed: true` header)
- Release the lock on failure so the client can retry
- Return `409 Conflict` while an identical request is in progress

---

### 4.9 Fleet Tracking Module

Location:

`src/modules/tracking/`

Responsibilities:

- Company-scoped fleet snapshot combining vehicles, active trips, drivers, and bookings
- Route context from trip origin/destination coordinates
- Computed intelligence: remaining distance (haversine), ETA, delay detection, stale GPS, seat utilization
- Passenger active-ride lookup
- Server-Sent Events (SSE) stream for staff dashboards

Endpoints:

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/tracking/fleet` | COMPANY_ADMIN, DISPATCHER | Fleet snapshot |
| GET | `/api/v1/tracking/stream` | COMPANY_ADMIN, DISPATCHER | SSE stream |
| GET | `/api/v1/tracking/me` | Any authenticated user | Passenger's active ride |

Live updates:

1. `PATCH /api/v1/vehicles/:id/location` updates the vehicle position.
2. The vehicle service publishes a `vehicle:location` event to the Redis channel `fleet:{companyId}`.
3. Each API instance subscribes with a dedicated Redis connection and forwards events to connected SSE clients.
4. The stream also sends a fresh snapshot on connect and every 15 seconds, plus a heartbeat comment every 25 seconds.
5. Subscriptions are released when the client disconnects, and the subscriber connection is closed during graceful shutdown.

Geo utilities in `src/utils/geo.ts` provide haversine distance, ETA estimation, staleness checks, coordinate normalization, and stepwise movement toward a destination.

### 4.10 Vehicle Simulation Module

Location:

`src/modules/simulation/`

Purpose: demo live tracking by driving a vehicle along its active trip route.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/v1/vehicles/:id/simulation` | COMPANY_ADMIN, DISPATCHER | Start (body: `speedKmh`, 1-120, default 40) |
| GET | `/api/v1/vehicles/:id/simulation` | COMPANY_ADMIN, DISPATCHER | Read state |
| PATCH | `/api/v1/vehicles/:id/simulation` | COMPANY_ADMIN, DISPATCHER | Change speed |
| DELETE | `/api/v1/vehicles/:id/simulation` | COMPANY_ADMIN, DISPATCHER | Stop |

Execution flow:

1. Simulation state (`vehicleId`, `tripId`, `speedKmh`, `runId`, `active`) is stored in Redis with a 24-hour TTL.
2. Starting enqueues an `advance` job on the `vehicle-simulation` BullMQ queue.
3. The worker moves the vehicle `speedKmh × 2s` along the straight line toward the destination, updates the vehicle and trip in a transaction, publishes the fleet event, and re-enqueues itself with a 2-second delay.
4. `SCHEDULED` trips become `IN_PROGRESS` on the first step; arrival pins the vehicle to the destination, marks the trip `COMPLETED`, and clears the state.
5. The `runId` guards against a stopped run's delayed job continuing after a restart, and a stopped run's pending job exits without moving the vehicle.

---

## 5. Authentication and Security Architecture

Security is implemented through shared middleware, authentication services, and 
utility functions.

### 5.1 Password Security

Library: `bcryptjs`

Configuration:

- Password hashing uses bcrypt.
- Salt rounds: 12.
- Password verification uses `bcrypt.compare()`.

Passwords are stored as hashes rather than plain text.

### 5.2 Access Token Security

Library: `jsonwebtoken`

Configuration:

| Property | Implementation |
|---|---|
| Token type | JWT |
| Signing algorithm | HS256 |
| Expiration | 15 minutes |
| Secret | Environment variable |
| Payload validation | Zod |

The access-token payload contains:

- User ID
- User role
- Company ID

During authenticated requests, the middleware verifies the token and retrieves 
the current user record from PostgreSQL.

The current database role and company context are attached to the request rather 
than relying solely on the role and company values originally included in the 
token.

### 5.3 Refresh Token Security

Refresh tokens use Node.js cryptographic utilities.

| Property | Implementation |
|---|---|
| Generation | `crypto.randomBytes(64)` |
| Encoding | Hexadecimal |
| Hashing | SHA-256 |
| Storage | Token hash in PostgreSQL |
| Expiration | Configurable in days |
| Rotation | Transactional |
| Reuse detection | Token-family revocation |

The raw refresh token is returned to the client. Its SHA-256 hash is stored in 
the database.

When a refresh token is rotated:

1. The presented token is hashed.
2. The stored token record is located.
3. Its validity and revocation state are checked.
4. A replacement token is generated.
5. The previous token is revoked.
6. The replacement is stored in the same token family.
7. The replacement relationship is recorded.

If a revoked token is reused, active tokens in the affected family are revoked.

### 5.4 Role-Based Access Control

The application separates authentication from authorization.

- Authentication identifies the user and loads their current account context.
- Authorization checks whether the user's role is permitted to access a route.

Roles used in the application include:

- SUPER_ADMIN
- COMPANY_ADMIN
- DISPATCHER
- DRIVER
- PASSENGER

Actual permissions are defined by the route-level authorization middleware.

### 5.5 Redis-Backed Rate Limiting

Redis is used as the backing store for authentication rate limiting and for fleet event fan-out (pub/sub).

| Endpoint | Limit | Window |
|---|---:|---|
| Login | 5 attempts | 15 minutes |
| Registration | 5 attempts | 1 hour |
| Refresh | 10 attempts | 15 minutes |

Implementation:

- `express-rate-limit`
- `rate-limit-redis`
- Shared Redis client

Redis is used for rate limiting in this implementation, not as a general-purpose 
application cache.

---

## 6. Multi-Tenant Data Isolation

The application uses company-level tenant isolation.

Authenticated users carry a company context through the authentication 
middleware.

Business services use this company context when retrieving or modifying 
company-owned resources.

Examples include:

- Vehicles filtered by company ID
- Drivers filtered by company ID
- Trips filtered by company ID
- Bookings validated against company-owned trips

The purpose is to prevent one transport company from accessing another company's 
operational data through ordinary business operations.

---

## 7. Booking Concurrency and Data Integrity

Booking creation uses PostgreSQL transactions and row-level locking.

### Booking Creation Flow

```mermaid
flowchart TD
    Start["Passenger Creates Booking"]
    Transaction["Start Database Transaction"]
    Lock["Lock Trip Row<br/>SELECT FOR UPDATE"]
    Validate["Validate Trip and Company"]
    Vehicle["Check Vehicle Is Active"]
    Duplicate["Check Existing Active Booking"]
    Capacity["Calculate Available Seats"]
    Enough{"Seats Available?"}
    Create["Create PENDING Booking"]
    Reject["Return Conflict Error"]
    Commit["Commit Transaction"]

    Start --> Transaction
    Transaction --> Lock
    Lock --> Validate
    Validate --> Vehicle
    Vehicle --> Duplicate
    Duplicate --> Capacity
    Capacity --> Enough
    Enough -->|Yes| Create
    Enough -->|No| Reject
    Create --> Commit
```

### Concurrency Protection

The service locks the trip row using:

`SELECT id FROM trips WHERE id = ? FOR UPDATE`

This serializes booking operations for the same trip while the transaction is 
running.

The service then:

1. Validates the trip and company relationship.
2. Checks the trip status.
3. Checks vehicle availability.
4. Prevents duplicate active bookings by the same passenger.
5. Calculates remaining seat capacity.
6. Creates the booking with `PENDING` status.

Cancellation also uses a transaction and locks the associated trip row, 
coordinating cancellation with booking operations.

---

## 8. Trip Scheduling Integrity

Trip creation and updates validate resource availability and schedule conflicts.

### Trip Creation

The service:

1. Starts a transaction.
2. Locks the driver row.
3. Locks the vehicle row.
4. Validates driver company ownership and availability.
5. Validates vehicle company ownership and active status.
6. Checks for overlapping trips.
7. Creates the trip.

Driver and vehicle locks follow a consistent order during trip creation.

### Schedule Conflict Detection

The application checks whether an existing non-cancelled trip overlaps the 
requested schedule for the same driver or vehicle.

The overlap condition is:

`existingDeparture < requestedArrival AND existingArrival > requestedDeparture`

This prevents overlapping assignments in the checked scheduling paths.

---

## 9. Database and Infrastructure Architecture

### PostgreSQL

PostgreSQL is the primary relational database.

It stores:

- Users
- Companies
- Vehicles
- Drivers
- Trips
- Bookings
- Refresh tokens

### Prisma 7

Prisma provides database access through the Prisma PostgreSQL adapter 
(`PrismaPg`).

Responsibilities include:

- Database queries
- Transactions
- Data access
- Schema management
- Migrations

### Redis

Redis supports distributed authentication rate limiting through 
`rate-limit-redis`, and idempotency lock management through the idempotency 
middleware.

### BullMQ

BullMQ provides asynchronous background job processing for booking 
confirmation notifications.

| Property | Implementation |
|---|---|
| Queue | `booking-notification` |
| Job ID pattern | `booking-confirmation-{bookingId}` (colon-free) |
| Attempts | 3 |
| Backoff | Exponential, 1000 ms base |
| Offline queue | Disabled (`enableOfflineQueue: false`) |

The worker is started and gracefully shut down alongside the HTTP server in 
`src/server.ts`.

### Infrastructure Overview

```mermaid
flowchart TB
    App["Express 5 Application"]

    Prisma["Prisma 7<br/>PrismaPg Adapter"]
    RateLimit["Rate Limit Middleware<br/>express-rate-limit"]
    IdemMw["Idempotency Middleware<br/>Redis Locks"]
    AuditMw["Audit Middleware<br/>audit_logs Table"]
    BullMQWorker["BullMQ Worker<br/>Booking Notifications"]

    PostgreSQL[("PostgreSQL")]
    Redis[("Redis")]

    App --> Prisma
    App --> RateLimit
    App --> IdemMw
    App --> AuditMw
    App --> BullMQWorker

    Prisma --> PostgreSQL
    RateLimit --> Redis
    IdemMw --> Redis
    AuditMw --> PostgreSQL
    BullMQWorker --> Redis
```

---

## 10. Application Startup and Shutdown

The application entry point is `src/server.ts`.

### Startup Sequence

Before accepting HTTP requests, the application:

1. Checks the PostgreSQL connection.
2. Connects to Redis.
3. Starts the booking notification BullMQ worker.
4. Imports the Express application.
5. Creates the HTTP server.
6. Starts listening on the configured port.

The server listens on `0.0.0.0`.

### Graceful Shutdown

The application handles:

- SIGTERM
- SIGINT

During shutdown:

1. The HTTP server stops accepting new connections.
2. The BullMQ worker is closed gracefully.
3. Prisma disconnects from PostgreSQL.
4. Redis is closed.
5. The process exits.

Startup failures also trigger database and Redis cleanup attempts.

---

## 11. Technology Stack

| Category | Technology |
|---|---|
| Runtime | Bun |
| Language | TypeScript |
| Backend Framework | Express 5 |
| Database | PostgreSQL |
| ORM | Prisma 7 |
| PostgreSQL Adapter | PrismaPg |
| Cache / Rate Limiting Store | Redis |
| Background Jobs | BullMQ |
| Authentication | JWT |
| Password Hashing | bcryptjs |
| Validation | Zod |
| Security Middleware | Helmet |
| Rate Limiting | express-rate-limit |
| Redis Rate Limit Store | rate-limit-redis |
| API Documentation | Swagger / OpenAPI |
| Testing | Bun Test / Supertest |

---

## 12. Architectural Characteristics

### Architecture Style

Modular monolith.

### Design Characteristics

- Business functionality organized into modules
- Shared authentication and authorization middleware
- Company-level tenant isolation
- Centralized database access through Prisma
- PostgreSQL transactions for critical business operations
- Redis-backed authentication rate limiting
- Redis-backed idempotency locks for booking creation
- Audit logging of all mutating requests (success and failure)
- Asynchronous background job processing via BullMQ
- Environment-based configuration
- Centralized error handling
- API versioning through `/api/v1`

### Important Scope Boundaries

This project is a portfolio and learning project demonstrating backend 
engineering practices.

The architecture should not be interpreted as:

- A microservices deployment
- A production-hosted commercial service
- A distributed caching architecture
- A production-scale infrastructure deployment

The diagram describes the implemented logical application structure rather than a 
deployed infrastructure topology.

---

## 13. Project Architecture Summary

The Transport Management API demonstrates a modular backend architecture with 
clear separation between business modules, shared security controls, and 
infrastructure.

Its key engineering areas include:

- Multi-tenant backend design
- Real-time fleet tracking over SSE with Redis pub/sub fan-out
- ETA, delay, stale-GPS, and seat-utilization intelligence
- Passenger live-ride view
- JWT authentication and refresh-token rotation
- Refresh-token reuse detection
- Role-based authorization
- Redis-backed rate limiting
- Transactional booking operations
- PostgreSQL row-level locking
- Idempotent booking creation via `Idempotency-Key`
- Audit logging of all mutating requests
- Asynchronous booking notification jobs via BullMQ
- GDPR data export and account anonymization
- Driver and vehicle schedule validation
- Company-scoped data access
- Centralized application error handling

The project focuses on maintainable backend structure, secure access control, and 
data integrity for transport management workflows.
