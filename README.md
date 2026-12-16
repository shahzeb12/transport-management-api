# Transport Management API

A multi-tenant backend API for transport and fleet management, built with Bun, TypeScript, Express 5, Prisma, and PostgreSQL.

The platform provides company-scoped management of users, drivers, vehicles, trips, and passenger bookings, with authentication, role-based access control, and booking capacity protection.

## Features

- **Multi-tenant architecture:** Company-scoped data access and tenant isolation.
- **Authentication & authorization:** JWT authentication and role-based access control.
- **User management:** User accounts and role management.
- **Fleet management:** Create, view, search, and update vehicles and drivers.
- **Trip management:** Manage scheduled trips with assigned drivers and vehicles.
- **Schedule conflict prevention:** Prevent overlapping trips for the same driver or vehicle.
- **Booking management:** Passenger bookings with seat-capacity validation.
- **Concurrency protection:** PostgreSQL transactions and row-level locking to protect booking capacity and trip scheduling.
- **Redis-backed rate limiting:** Uses Redis to store rate-limit data for login and registration endpoints.
- **API security:** Request validation, password hashing, security headers, and rate limiting.
- **API documentation:** Swagger UI and OpenAPI documentation.
- **Database management:** Prisma schema, migrations, and seed data.

## Tech Stack

| Category | Technologies |
|---|---|
| Runtime | Bun |
| Language | TypeScript |
| Backend | Express 5 |
| Database | PostgreSQL |
| ORM | Prisma 7 |
| Cache & Rate Limiting | Redis |
| Authentication | JWT |
| Validation | Zod |
| Security | Helmet, bcryptjs, express-rate-limit |
| API Documentation | Swagger, OpenAPI |
| Testing | Bun Test, Supertest |

## Project Structure

```text
transport-management-api/
├── prisma/
│   ├── migrations/
│   ├── schema/
│   │   ├── booking.prisma
│   │   ├── company.prisma
│   │   ├── driver.prisma
│   │   ├── enums.prisma
│   │   ├── schema.prisma
│   │   ├── trip.prisma
│   │   ├── user.prisma
│   │   └── vehicle.prisma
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
│   ├── utils/
│   ├── app.ts
│   ├── server.ts
│   └── swagger.ts
├── tests/
│   └── integration/
├── .env.example
├── prisma.config.ts
├── package.json
└── README.md
```

## Prerequisites

Make sure the following are installed and available:

- [Bun](https://bun.com/)
- PostgreSQL
- Redis

## Getting Started

### 1. Install dependencies

```bash
bun install
```

### 2. Configure environment variables

Create your local environment file from the example:

```bash
cp .env.example .env
```

Configure the following variables in `.env`:

| Variable | Description |
|---|---|
| `PORT` | API server port (default: 3000) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | JWT signing secret (minimum 32 characters) |
| `REDIS_URL` | Redis connection URL |

Example configuration:

```env
PORT=3000
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/transport_db"
JWT_ACCESS_SECRET="your-random-secret-at-least-32-characters"
REDIS_URL="redis://localhost:6379"
```

Replace the example database credentials and JWT secret with your own values. Never commit `.env` or other files containing real credentials.

### 3. Set up the database

Apply existing migrations:

```bash
bunx prisma migrate deploy
```

Generate the Prisma Client:

```bash
bunx prisma generate
```

### 4. Seed the database (optional)

Run the seed script:

```bash
bun prisma/seed.ts
```

### 5. Start the development server

```bash
bun run dev
```

The API runs on:

```text
http://localhost:3000
```

The port can be changed using the `PORT` environment variable.

## API Documentation

Swagger UI is available at:

```text
http://localhost:3000/api-docs
```

The API uses the `/api/v1` prefix.

### API Modules

| Module | Base Path |
|---|---|
| Authentication | `/api/v1/auth` |
| Users | `/api/v1/users` |
| Vehicles | `/api/v1/vehicles` |
| Drivers | `/api/v1/drivers` |
| Trips | `/api/v1/trips` |
| Bookings | `/api/v1/bookings` |

Refer to Swagger UI for available operations, request schemas, response formats, and authorization requirements.

## Multi-Tenancy and Access Control

The application uses company-scoped data access to isolate transport operations between companies.

The supported user roles are:

- `SUPER_ADMIN`
- `COMPANY_ADMIN`
- `DISPATCHER`
- `DRIVER`
- `PASSENGER`

Protected endpoints use authentication and role-based authorization.

## Trip Scheduling and Booking

### Trip Scheduling

- Trips are created with an assigned driver and vehicle.
- Drivers must belong to the same company and be available.
- Vehicles must belong to the same company and be active.
- Scheduling validation prevents overlapping trips for the same driver or vehicle.
- Cancelled trips do not block future scheduling.

### Booking Capacity

- Bookings are validated against trip and vehicle availability.
- Pending and confirmed bookings count toward occupied seats.
- Database transactions and row-level locking protect capacity during concurrent booking requests.
- Duplicate active bookings by the same passenger for a trip are prevented.

## Database Migrations

The Prisma schema is organized into multiple files under `prisma/schema/`.

Create and apply a development migration:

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

Before running integration tests, configure the test database and apply its migrations:

```bash
NODE_ENV=test bunx prisma migrate deploy
```

**Important:** Keep the test database separate from development and production databases. Integration tests should never run against a production database.

## Production

Build the TypeScript application:

```bash
bun run build
```

Start the application:

```bash
bun run start
```

Ensure PostgreSQL and Redis are available and production environment variables are configured before starting the server.

## License

No license has been specified for this project.