# Transport Management API — Project Specification

**Version:** 1.1  
**Project:** Transport Management API  
**Status:** Active Development  
**Last Updated:** December 18, 2026

---

## 1. Project Overview

The Transport Management API is a backend application for managing transport 
operations, including companies, users, vehicles, drivers, trips, and passenger 
bookings.

The project is being developed as a portfolio and learning project, with an 
emphasis on:

- RESTful API design.
- Authentication and authorization.
- Relational database design.
- Multi-company data isolation.
- Booking capacity and concurrency control.
- Background processing and reliability.
- API testing and documentation.
- Secure backend development practices.

The implementation should remain truthful to the features actually developed and 
tested. Features that are planned but not implemented must not be represented as 
complete.

## 2. Project Goals

The main goals are to:

1. Build a modular Transport Management API.
2. Support multiple transport companies.
3. Manage users, vehicles, drivers, trips, and bookings.
4. Implement secure authentication using JWT access and refresh tokens.
5. Enforce role-based access control.
6. Prevent unauthorized cross-company data access.
7. Prevent trip scheduling conflicts and booking overcapacity.
8. Add Redis-backed rate limiting and background processing.
9. Provide automated unit and integration tests.
10. Maintain clear API documentation.

## 3. Technology Stack

| Area | Technology |
|---|---|
| Runtime | Bun |
| Language | TypeScript |
| Backend framework | Express.js |
| Database | PostgreSQL |
| ORM | Prisma |
| Cache and rate limiting | Redis |
| Background jobs | BullMQ (planned) |
| Validation | Zod |
| Password hashing | bcrypt |
| Authentication | JWT access and refresh tokens |
| API documentation | Swagger / OpenAPI |
| Testing | Bun test |
| Integration testing | Supertest |
| Development environment | Docker Compose (where configured) |

**Runtime decision:** Bun is the project's runtime and package-management 
environment. Do not migrate the project to Node.js/npm.

**Framework decision:** Continue using Express.js.

## 4. Scope

### 4.1 In Scope

- User registration and login.
- Password hashing and validation.
- JWT access-token authentication.
- Refresh-token rotation and revocation.
- Role-based access control.
- Company-scoped data access.
- Vehicle management.
- Driver management.
- Trip scheduling and lifecycle management.
- Passenger bookings.
- Booking capacity enforcement.
- Concurrent booking protection.
- Redis-backed rate limiting.
- Background jobs and notifications.
- Audit and security improvements.
- Automated tests.
- Swagger/OpenAPI documentation.

### 4.2 Deferred or Not Yet Implemented

- OAuth/OIDC integration. An identity provider has not yet been selected.
- BullMQ background workers and notification jobs.
- Advanced caching.
- Full operational monitoring and recovery workflows.
- Production deployment and hosting.

Deployment remains on hold.

## 5. Architecture and Project Structure

The application follows a modular Express.js architecture.

The project separates:

- Configuration.
- Middleware.
- Authentication.
- Users.
- Vehicles.
- Drivers.
- Trips.
- Bookings.
- Shared utilities.
- Database access.
- API documentation.

The existing project structure includes:

```text
transport-management-api/
├── prisma/
│   ├── schema/
│   ├── migrations/
│   └── seed.ts
├── generated/
│   └── prisma/
├── src/
│   ├── config/
│   ├── middleware/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── vehicles/
│   │   ├── drivers/
│   │   ├── trips/
│   │   └── bookings/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
├── tests/
├── .env.example
├── prisma.config.ts
├── package.json
└── tsconfig.json
```

The structure may evolve as implementation needs change. Existing working modules 
should be preserved rather than rewritten unnecessarily.

## 6. Core Data Model

The database currently includes the following primary models:

- Company
- User
- Vehicle
- Driver
- Trip
- Booking
- RefreshToken

### 6.1 Company

Represents a transport company.

A company owns or manages its vehicles, drivers, and trips.

### 6.2 User

Represents an application user.

Users may have a company association and an assigned role.

Current roles:

- `SUPER_ADMIN`
- `COMPANY_ADMIN`
- `DISPATCHER`
- `DRIVER`
- `PASSENGER`

### 6.3 Vehicle

Represents a transport vehicle belonging to a company.

Vehicle information includes company association, registration number, capacity, 
and vehicle status.

Vehicle registration numbers are unique within a company.

### 6.4 Driver

Represents a driver associated with a company.

Driver information includes company association, license information, and driver 
status.

Driver license numbers are unique within a company.

### 6.5 Trip

Represents a scheduled transport journey.

Trip records associate a company, vehicle, and driver with departure and arrival 
information and a trip status.

Trip scheduling must prevent conflicting assignments.

### 6.6 Booking

Represents a passenger's booking for a trip.

Booking operations must enforce available capacity and protect against 
overbooking under concurrent requests.

### 6.7 RefreshToken

Stores hashed refresh-token records and supports:

- Token expiration.
- Token revocation.
- Token-family tracking.
- Token replacement.
- Refresh-token reuse detection.

Raw refresh tokens must not be stored in the database.

## 7. API Conventions

The API uses versioned routes under:

`/api/v1`

The API should maintain consistent:

- HTTP methods and status codes.
- Request validation.
- Response structures.
- Error handling.
- Authentication requirements.
- Authorization rules.

Validation should be performed using Zod where applicable.

Sensitive information, including password hashes and raw refresh tokens, must not 
be returned in API responses.

## 8. Authentication and Authorization

### 8.1 Registration and Login

The authentication module supports:

- User registration.
- Password hashing with bcrypt.
- User login.
- JWT access-token generation.
- Refresh-token generation.

### 8.2 Access Tokens

Access tokens currently use:

- JWT.
- HS256 signing.
- A 15-minute expiration.
- Algorithm-restricted verification.
- Payload validation.

### 8.3 Refresh Tokens

Refresh tokens currently support:

- Cryptographically generated tokens.
- SHA-256 token hashing before database storage.
- Seven-day expiration.
- Token rotation.
- Token-family tracking.
- Revocation.
- Reuse detection.
- Concurrent refresh protection.

When an already-revoked token is reused, its token family is revoked.

### 8.4 Logout

Logout revokes the supplied refresh token.

Repeated logout requests are handled idempotently.

### 8.5 Current User

The authenticated current-user endpoint is:

`GET /api/v1/auth/me`

It returns the current user's profile without exposing the password hash.

### 8.6 Role-Based Access Control

Authorization middleware distinguishes between:

- `401 Unauthorized`: missing or invalid authentication.
- `403 Forbidden`: authenticated user without sufficient permission.

Route-level authorization must remain consistent with the role and company-access 
rules.

### 8.7 OAuth/OIDC

OAuth/OIDC is a future extension.

Implementation is deferred until an identity provider and integration 
requirements have been selected.

## 9. Implementation Phases and Progress

Progress labels:

- **Complete:** Implemented and verified against the available checks.
- **Substantially Complete:** Core implementation exists, but some checks or 
requirements remain.
- **In Progress:** Part of the phase is implemented.
- **Not Started / Deferred:** Implementation remains outstanding or intentionally 
postponed.

### Phase 0 — Repository and Development Foundation

**Status: COMPLETE**

Requirements:

- Initialize the project.
- Configure TypeScript.
- Establish the source directory structure.
- Configure environment variables.
- Configure development and build scripts.
- Add a health-check endpoint.
- Exclude secrets and generated files from Git.

Completed implementation:

- Bun-based development workflow.
- TypeScript strict mode.
- Modular source structure.
- Environment configuration.
- `.env.example` retained in Git.
- Environment files excluded from Git.
- `/health` endpoint implemented.
- Build command verified.

Verification:

```bash
bun run build
```

Build completed successfully.

### Phase 1 — Database and Persistence

**Status: SUBSTANTIALLY COMPLETE**

Requirements:

- Configure PostgreSQL.
- Configure Prisma.
- Define the core database models.
- Add relationships and indexes.
- Implement migrations.
- Add seed data.
- Protect the test database.
- Verify repeatable seeding.

Completed implementation:

- PostgreSQL integration.
- Prisma 7 multi-file schema.
- Prisma configuration.
- Company, User, Vehicle, Driver, Trip, and Booking models.
- Tenant-scoped unique constraints.
- Relevant indexes.
- Seed script.
- Test database protection.
- Repeatable seed verification.
- RefreshToken model and migration.

Known follow-up items:

1. Positive vehicle capacity and booking seat validations are application-level 
checks; database CHECK constraints have not been added.
2. Trip arrival-after-departure validation remains an application-level 
responsibility.
3. The migration making `Trip.arrivalAt` required should be reviewed for existing 
NULL values before applying to a database containing such records.
4. The full migration chain should be tested from a clean database after adding 
the refresh-token migration.

### Phase 2 — Authentication and Authorization

**Status: SUBSTANTIALLY COMPLETE**

Requirements:

- Registration.
- Login.
- Password hashing.
- Access-token authentication.
- Refresh-token rotation.
- Logout.
- Current-user endpoint.
- Role-based authorization.
- Rate limiting.
- Authentication tests.

Completed implementation:

- Registration and login.
- bcrypt password hashing.
- JWT access tokens.
- Access-token verification.
- Authentication middleware.
- Active-user validation.
- Role-based authorization middleware.
- Refresh-token hashing and storage.
- Refresh-token rotation.
- Token-family revocation.
- Reuse detection.
- Concurrent refresh protection.
- Logout.
- `GET /api/v1/auth/me`.
- Redis-backed login, registration, and refresh rate limits.
- Unit and integration tests.

Known follow-up items:

1. Complete the route-level role and permission matrix.
2. Verify and document the intended logout authentication contract.
3. Review endpoint contracts against the original API requirements.
4. Synchronize Swagger/OpenAPI documentation with the implemented endpoints.
5. Select an identity provider before implementing OAuth/OIDC.

### Phase 3 — Fleet and Driver Management

**Status: CORE IMPLEMENTATION COMPLETE; FINAL AUDIT REQUIRED**

Requirements:

- Vehicle management.
- Driver management.
- Company ownership and isolation.
- Validation.
- Role-based access.
- Integration tests.

Implemented:

- Vehicle management endpoints.
- Driver management endpoints.
- Company-scoped relationships.
- Database constraints and indexes.
- Integration tests for vehicles and drivers.

Follow-up verification:

- Pagination behavior.
- Invalid vehicle capacity handling.
- Vehicle and driver status validation.
- Route-level authorization.
- Cross-company access restrictions.

### Phase 4 — Trip Scheduling

**Status: CORE IMPLEMENTATION COMPLETE; FINAL AUDIT REQUIRED**

Requirements:

- Trip creation and retrieval.
- Trip updates.
- Vehicle and driver assignment.
- Scheduling conflict prevention.
- Trip lifecycle management.
- Company isolation.
- Integration tests.

Implemented:

- Trip management.
- Trip scheduling.
- Conflict-prevention logic.
- Trip status lifecycle handling.
- Integration tests.

Follow-up verification:

- Filtering and pagination.
- Exact status-update endpoint contract.
- Route-level role permissions.
- Company-scoped access.
- Scheduling boundary conditions.

### Phase 5 — Passenger Booking and Concurrency

**Status: CORE IMPLEMENTATION COMPLETE; FINAL AUDIT REQUIRED**

Requirements:

- Passenger booking.
- Booking retrieval.
- Booking cancellation.
- Capacity enforcement.
- Concurrent booking protection.
- Booking status handling.
- Integration tests.

Implemented:

- Booking creation.
- Booking capacity enforcement.
- Concurrent booking protection.
- Booking-related integration tests.

Follow-up verification:

- Complete booking endpoint contract.
- Individual booking retrieval.
- Cancellation route and HTTP method.
- Idempotency behavior.
- Booking status transitions.
- Edge cases involving cancellation and capacity release.

### Phase 6 — Redis, Background Jobs, and Reliability

**Status: IN PROGRESS**

Requirements:

- Redis integration.
- Rate limiting.
- BullMQ configuration.
- Background workers.
- Notification jobs.
- Caching.
- Reliability and failure handling.

Implemented:

- Redis configuration.
- Redis-backed authentication rate limiting.
- Separate rate-limit namespaces.
- Lazy Redis rate-limiter initialization.
- Unit tests using an injectable in-memory store.

Outstanding:

- BullMQ queue configuration.
- Background worker implementation.
- Notification jobs.
- Cache implementation.
- Redis failure and recovery behavior.
- Background-job retry and failure handling.

### Phase 7 — Security, Privacy, and Audit

**Status: NOT YET AUDITED**

Requirements:

- Security review.
- Authorization review.
- Data privacy.
- Sensitive-data protection.
- Audit logging.
- Input validation.
- Error-handling review.

The following areas require a dedicated review:

- Cross-company data isolation.
- Authentication and authorization edge cases.
- Password and token handling.
- Sensitive information in logs and responses.
- Request validation.
- Error-response consistency.
- Audit-event requirements.

Do not mark this phase complete until the review and required tests are finished.

### Phase 8 — Testing and API Documentation

**Status: SUBSTANTIALLY COMPLETE**

Requirements:

- Unit tests.
- Integration tests.
- Authentication tests.
- Database tests.
- API documentation.
- README and setup instructions.

Latest verified results — December 18, 2026:

| Verification | Result |
|---|---:|
| TypeScript build | Passed |
| Full Bun test suite | 112 passed, 0 failed |
| Full test expectations | 253 |
| Test files | 16 |
| Integration tests | 67 passed, 0 failed |
| Integration expectations | 176 |
| Integration test files | 8 |

Integration coverage includes:

- Refresh-token behavior.
- Booking capacity and concurrency.
- Vehicle endpoints.
- Driver endpoints.
- Current-user endpoint.
- Authentication service.
- Database setup.
- Trip endpoints.

Outstanding:

- Verify Swagger/OpenAPI output against the current routes.
- Update endpoint documentation.
- Complete remaining endpoint and edge-case tests.
- Update README with accurate setup, environment, migration, seed, and test 
instructions.

### Phase 9 — Docker, Deployment, and Operations

**Status: ON HOLD**

Potential requirements:

- Docker configuration.
- PostgreSQL and Redis services.
- Application containerization.
- Environment-specific configuration.
- Deployment configuration.
- Operational monitoring.
- Health checks.
- Logging and operational documentation.

**Decision:** Deployment work is intentionally on hold. Do not start deployment 
tasks unless explicitly requested.

## 10. Environment Configuration

Environment variables should be documented in `.env.example`.

Expected configuration categories include:

- Application environment.
- Application port.
- Database connection.
- Redis connection.
- JWT access-token secret.
- Test database connection.

Actual variable names and validation must remain consistent with the existing 
environment configuration.

Never commit real `.env` files or credentials.

## 11. Testing Strategy

Testing uses Bun's test runner and Supertest for HTTP integration tests.

The test strategy includes:

### Unit Tests

Test individual functions and modules, including:

- Authentication utilities.
- Token handling.
- Middleware.
- Validation.
- Rate limiting.
- Business logic.

### Integration Tests

Test API behavior against the test database, including:

- Authentication.
- Authorization.
- Vehicles.
- Drivers.
- Trips.
- Bookings.
- Database relationships.
- Tenant isolation.
- Refresh-token lifecycle.

### Test Database Safety

Tests must use the dedicated test database.

The test setup must prevent accidental execution against the development 
database.

### Required Verification Commands

```bash
bun run build
bun test
bun run test:integration
```

## 12. Definition of Completion

The project can be considered complete when:

1. Core modules are implemented and tested.
2. Authentication and authorization are consistent.
3. Company data isolation is enforced.
4. Vehicle and driver operations work correctly.
5. Trip scheduling prevents conflicting assignments.
6. Booking capacity is enforced under concurrent requests.
7. Refresh-token rotation and revocation work correctly.
8. Redis-backed rate limiting works as expected.
9. Background jobs are implemented and tested.
10. Security and privacy requirements are reviewed.
11. Automated tests pass.
12. Swagger/OpenAPI documentation matches the implementation.
13. README documentation explains setup and usage.
14. Deployment requirements are addressed when deployment work resumes.

## 13. Current Project Priorities

Recommended implementation order:

1. Finish the Phase 2 authorization and endpoint-contract audit.
2. Finish the Phase 3 vehicle and driver audit.
3. Finish the Phase 4 trip endpoint and scheduling audit.
4. Finish the Phase 5 booking contract and idempotency audit.
5. Implement the remaining Phase 6 background-job requirements.
6. Complete the Phase 7 security and privacy review.
7. Synchronize Swagger/OpenAPI and finish README documentation.
8. Keep Phase 9 deployment work on hold.

## 14. Project Status Summary

| Phase | Description | Status |
|---|---|---|
| 0 | Repository and development foundation | Complete |
| 1 | Database and persistence | Substantially Complete |
| 2 | Authentication and authorization | Substantially Complete |
| 3 | Fleet and driver management | Core Complete; Audit Required |
| 4 | Trip scheduling | Core Complete; Audit Required |
| 5 | Passenger booking and concurrency | Core Complete; Audit Required |
| 6 | Redis, background jobs, reliability | In Progress |
| 7 | Security, privacy, audit | Not Yet Audited |
| 8 | Testing and API documentation | Substantially Complete |
| 9 | Docker, deployment, operations | On Hold |

---

**Specification maintenance rule:** Update this document when implementation 
status changes. A feature should only be marked complete when its implementation 
and relevant verification evidence are available. Do not describe deferred or 
unverified functionality as implemented.
