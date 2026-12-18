# Transport Management API — Future Development Roadmap

**Version:** 1.1  
**Status:** Planned and Deferred Work  
**Last Updated:** December 18, 2026

## 1. Purpose

This document contains only future development tasks for the Transport Management 
API.

It excludes:
- Completed implementation.
- Work already in progress.
- Previously completed milestones.
- Existing test results.
- Historical project decisions, except where a future decision is required.

Tasks should be moved out of this roadmap once implementation begins.

---

## 2. Authentication and Authorization Enhancements

### 2.1 Complete Authorization Coverage

- [ ] Define a complete role-to-endpoint permission matrix.
- [ ] Review and finalize permissions for `SUPER_ADMIN`.
- [ ] Review and finalize permissions for `COMPANY_ADMIN`.
- [ ] Review and finalize permissions for `DISPATCHER`.
- [ ] Define the permitted operations for `DRIVER`.
- [ ] Define the permitted operations for `PASSENGER`.
- [ ] Add missing route-level authorization tests.
- [ ] Verify cross-company access restrictions for all protected resources.

### 2.2 OAuth 2.0 / OpenID Connect

- [ ] Select an identity provider.
- [ ] Define the authentication flow.
- [ ] Define external account linking.
- [ ] Define external identity storage.
- [ ] Implement the OAuth/OIDC integration.
- [ ] Add authentication and callback integration tests.

---

## 3. Fleet and Driver Enhancements

### 3.1 Vehicle Management

- [ ] Add any missing vehicle filtering options.
- [ ] Finalize pagination behavior and response metadata.
- [ ] Define and enforce permitted vehicle status transitions.
- [ ] Add any missing validation for vehicle updates.
- [ ] Add tests for invalid status transitions and edge cases.

### 3.2 Driver Management

- [ ] Add any missing driver filtering options.
- [ ] Finalize pagination behavior and response metadata.
- [ ] Define and enforce permitted driver status transitions.
- [ ] Define how expired or soon-to-expire licenses affect assignments.
- [ ] Add tests for driver status and license-related edge cases.

---

## 4. Trip Scheduling Enhancements

### 4.1 Trip API

- [ ] Decide whether a dedicated `PATCH /trips/:id/status` endpoint is required.
- [ ] Implement the agreed status-update endpoint if required.
- [ ] Finalize trip filtering and pagination contracts.
- [ ] Document all trip request and response schemas.

### 4.2 Trip Lifecycle

- [ ] Define permitted trip status transitions.
- [ ] Enforce the agreed transition rules.
- [ ] Define behavior for cancelled and completed trips.
- [ ] Define whether trip updates are allowed after departure.
- [ ] Add tests for invalid lifecycle transitions.

### 4.3 Scheduling Rules

- [ ] Define scheduling buffer requirements between trips.
- [ ] Define how vehicle maintenance or unavailability affects scheduling.
- [ ] Define how driver leave or unavailability affects scheduling.
- [ ] Add tests for the agreed scheduling rules.

---

## 5. Booking Enhancements

### 5.1 Booking API

- [ ] Decide whether `GET /bookings/:id` is required.
- [ ] Decide whether cancellation should use `POST /bookings/:id/cancel` or 
another route.
- [ ] Implement any approved missing endpoints.
- [ ] Finalize booking response and error contracts.

### 5.2 Booking Rules

- [ ] Define booking restrictions for cancelled trips.
- [ ] Define booking restrictions for completed trips.
- [ ] Define cancellation deadlines and policies.
- [ ] Define whether passengers can modify existing bookings.
- [ ] Define refund-related behavior if payments are introduced.

### 5.3 Idempotency

- [ ] Decide whether booking creation requires idempotency keys.
- [ ] Define the idempotency-key format.
- [ ] Define key expiration and persistence.
- [ ] Define behavior for repeated requests.
- [ ] Implement idempotency support if approved.
- [ ] Add duplicate-request and concurrency tests.

---

## 6. Redis and Background Processing

### 6.1 BullMQ

- [ ] Configure BullMQ queues.
- [ ] Define queue names and job payload schemas.
- [ ] Configure worker connections.
- [ ] Define retry policies.
- [ ] Define failed-job handling.
- [ ] Implement worker startup and graceful shutdown.

### 6.2 Notifications

- [ ] Select notification delivery channels.
- [ ] Select notification providers if external delivery is required.
- [ ] Design notification event payloads.
- [ ] Implement booking confirmation notifications.
- [ ] Implement booking cancellation notifications.
- [ ] Implement trip status notifications.
- [ ] Add notification delivery retry handling.

### 6.3 Caching

- [ ] Identify suitable read-heavy API endpoints.
- [ ] Define cache keys and expiration policies.
- [ ] Implement approved Redis caching.
- [ ] Define cache invalidation rules.
- [ ] Ensure cache keys preserve company-level data isolation.
- [ ] Add cache behavior tests.

### 6.4 Reliability

- [ ] Define application behavior during Redis outages.
- [ ] Define worker reconnection behavior.
- [ ] Add structured logging for background jobs.
- [ ] Add failed-job visibility and recovery procedures.
- [ ] Test Redis and worker failure scenarios.

---

## 7. Security, Privacy, and Audit Improvements

### 7.1 Security Review

- [ ] Conduct a complete API security review.
- [ ] Review input validation across all endpoints.
- [ ] Review sensitive-data exposure in API responses.
- [ ] Review sensitive-data exposure in application logs.
- [ ] Review secret-management practices.
- [ ] Review authentication and authorization edge cases.
- [ ] Review database access and permissions.

### 7.2 Audit Logging

- [ ] Define which business actions require audit records.
- [ ] Define audit-event structure.
- [ ] Define audit retention requirements.
- [ ] Implement audit logging.
- [ ] Define audit-log access permissions.
- [ ] Add tests for required audit events.

Potential audit events include:
- Administrative user changes.
- Vehicle changes.
- Driver changes.
- Trip creation and status changes.
- Booking cancellation.
- Other sensitive administrative operations.

---

## 8. API Documentation and Developer Experience

### 8.1 OpenAPI

- [ ] Complete documentation for all API endpoints.
- [ ] Document request and response schemas.
- [ ] Document validation errors.
- [ ] Document authentication requirements.
- [ ] Document role permissions.
- [ ] Document pagination and filtering conventions.
- [ ] Regenerate the OpenAPI output after documentation updates.
- [ ] Verify documentation against actual route behavior.

### 8.2 README and Developer Setup

- [ ] Complete project setup instructions.
- [ ] Document required software and versions.
- [ ] Document Bun commands.
- [ ] Document environment configuration.
- [ ] Document database migration and seed procedures.
- [ ] Document test execution.
- [ ] Document API documentation access.
- [ ] Document known limitations and deferred features.

---

## 9. Performance and Scalability

- [ ] Identify performance bottlenecks through profiling.
- [ ] Review database query performance.
- [ ] Review indexes against actual query patterns.
- [ ] Optimize expensive database queries where evidence supports it.
- [ ] Evaluate pagination performance for large datasets.
- [ ] Define application-level request timeouts.
- [ ] Establish performance testing scenarios.
- [ ] Add performance benchmarks where useful.

---

## 10. Deployment and Operations

**Status: Deferred — deployment remains on hold.**

- [ ] Select a hosting platform.
- [ ] Define production infrastructure.
- [ ] Finalize Docker configuration if required.
- [ ] Define production environment configuration.
- [ ] Define database backup and recovery procedures.
- [ ] Define production logging and monitoring.
- [ ] Define health checks and readiness checks.
- [ ] Define deployment and rollback procedures.
- [ ] Document operational maintenance procedures.

---

## 11. Decisions Required

The following decisions must be made before the related implementation begins.

| Area | Required decision |
|---|---|
| OAuth/OIDC | Identity provider and authentication flow |
| Driver permissions | Exact driver capabilities |
| Trip lifecycle | Allowed status transitions |
| Scheduling | Buffer and availability rules |
| Booking API | Individual retrieval and cancellation contracts |
| Idempotency | Whether booking creation requires idempotency keys |
| Notifications | Delivery channels and providers |
| Caching | Endpoints and invalidation strategy |
| Audit logging | Events, retention, and access |
| Deployment | Hosting platform and infrastructure |

---

## 12. Roadmap Maintenance

- Keep this document limited to future work.
- Do not add completed features or historical progress.
- Move tasks into active development tracking when implementation begins.
- Remove tasks once completed.
- Add new items only when they are approved or identified as genuine future 
requirements.
- Do not treat optional ideas as committed requirements until approved.

**End of Future Development Roadmap**
