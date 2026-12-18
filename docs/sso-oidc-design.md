# Transport Management API — SSO / OpenID Connect Design

**Status:** Backend + frontend flow implemented (provider setup pending)
**Last Updated:** December 18, 2026
**Related:** `future-roadmap.md` §2.2, `docs/architecture.md`

## Implementation Notes

The API and demo frontend implement the flow described here:

- `GET /api/v1/auth/sso/config` exposes the client-side settings (disabled when unconfigured).
- `POST /api/v1/auth/sso/callback` performs the server-side code exchange, `id_token`
  verification (JWKS via `jose`), nonce check, and account linking, then returns the
  application's own access/refresh tokens.
- `ExternalIdentity` model + migration (`external_identities` table).
- Frontend: "Sign in with SSO" on the login page, PKCE (S256) + state + nonce generated
  in the browser, and a callback handler at the root URL.

Configure with `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (optional for
public clients), `OIDC_REDIRECT_URI`, and `OIDC_SCOPES`. The `link`/`unlink` endpoints
(§4.3) remain future work.

---

## 1. Purpose

This document records the design decision for adding Single Sign-On (SSO) and
federated identity to the Transport Management API through OAuth 2.0 / OpenID
Connect (OIDC).

It covers:

- Identity provider evaluation and selection
- The authentication flow
- Account linking rules for existing password-based users
- Data model changes
- Token validation and session integration
- Security requirements and rollout phases

---

## 2. Goals

| Goal | Description |
|---|---|
| Single Sign-On | Users authenticate once through an external identity provider and access the API without separate passwords |
| Federated identity | Accounts can be proven by a trusted third party instead of a locally stored password |
| Backward compatibility | Existing email/password accounts and JWT sessions continue to work |
| Tenant integrity | SSO users still receive the same company scoping and role-based authorization as local users |
| Security | Prevent account takeover through provider-token misuse or careless account linking |

---

## 3. Identity Provider Evaluation

| Criterion | Keycloak | Auth0 | Clerk | Firebase Auth | Supabase Auth |
|---|---|---|---|---|---|
| Hosting | Self-hosted or managed | Managed | Managed | Managed | Managed |
| License / cost | Free (open source) | Paid by MAU | Paid by MAU | Free tier + usage | Free tier + usage |
| OIDC / OAuth 2.0 | Full | Full | Full | Partial (custom) | Full (GoTrue) |
| SAML 2.0 (enterprise SSO) | Yes | Yes | Yes (Enterprise) | No | No |
| Multi-tenancy | Organizations / realms | Organizations | Organizations | GCP projects | Multiple projects |
| Password / local accounts | Yes | Yes | Yes | Yes | Yes |
| Custom branding | Yes | Yes | Yes | Limited | Limited |
| Operational burden | Higher (you run it) | None | None | None | None |
| Vendor lock-in | Low | Medium | Medium | High | Medium |

### Decision

**Primary recommendation: Keycloak (self-hosted).**

Reasons:

1. **Cost** — no per-user licensing; suitable for a growing passenger base.
2. **Full standards support** — OIDC, OAuth 2.0, SAML 2.0, fine-grained client
   policies, and token exchange for future service-to-service needs.
3. **Tenant modeling** — Keycloak organizations map cleanly onto transport
   companies; company administrators can be given realm-management roles.
4. **Portability** — runs anywhere Docker runs (the deployment platform is
   still an open decision in `future-roadmap.md` §10).

**Managed alternative: Auth0** — chosen if the team decides operations effort
outweighs cost. The flow described below is identical for both; only issuer
URLs, client IDs, and JWKS endpoints change.

The rest of this document assumes Keycloak, but every section applies to Auth0
with configuration-level differences only.

---

## 4. Authentication Flow

### 4.1 Flow selection

**Authorization Code + PKCE (RFC 7636)** for all clients.

- Public clients (mobile apps, SPAs) cannot keep a client secret, so PKCE
  (`code_verifier` / `code_challenge`) is mandatory.
- Confidential clients (server-rendered web) use the same flow with an
  additional client secret. One flow everywhere keeps the integration simple.

Implicit and password grants are **not** used.

### 4.2 Sequence

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client App
    participant API as Transport API
    participant KC as Keycloak (OIDC)

    U->>C: Tap "Sign in with SSO"
    C->>C: Generate code_verifier + code_challenge (S256)
    C->>KC: /authorize?code_challenge=...&state=...&nonce=...
    KC->>U: Login / consent page
    U->>KC: Credentials
    KC->>C: Authorization code (redirect)
    C->>API: POST /api/v1/auth/sso/callback { code, code_verifier, state }
    API->>KC: /token (code + code_verifier + client_secret)
    KC-->>API: id_token + access_token
    API->>API: Validate id_token (signature, iss, aud, nonce, exp)
    API->>API: Resolve or link user account
    API-->>C: Existing internal accessToken + refreshToken pair
```

Key properties:

- **The external tokens never leave the backend.** The API exchanges the
  authorization code server-side, validates the `id_token`, and issues the
  application's own JWT access token and rotating refresh token. All existing
  middleware (`authenticate`, `authorize`, refresh-token rotation) continues
  unchanged.
- **State and nonce** are validated to prevent CSRF and replay.

### 4.3 Endpoints to add

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/auth/sso/authorize` | Returns the provider authorization URL (or 302-redirects) for a client |
| POST | `/api/v1/auth/sso/callback` | Exchanges the code, links/creates the user, returns internal tokens |
| POST | `/api/v1/auth/sso/link` | Links an external identity to the currently signed-in local account |

---

## 5. Account Linking Rules

The existing user base authenticates with email and password. SSO must be
added without taking over or orphaning those accounts.

| Case | Rule |
|---|---|
| No local account, provider email verified | Create a new `User` (role `PASSENGER`, `isActive: true`) and attach the external identity |
| Local account exists, same verified email, not yet linked | Require the user to sign in with the local password first (or complete a one-time email OTP), then link — **never auto-link on email alone** |
| Local account exists and is already linked | Sign in through SSO as usual |
| Email differs between provider and local account | Link only through the authenticated `POST /auth/sso/link` endpoint; never by callback alone |
| Provider email is not verified (`email_verified: false`) | Reject sign-in for new accounts; existing linked accounts may proceed by subject ID only |
| Local account is inactive or anonymized | Reject sign-in (existing `isActive` check applies) |

**Why no auto-link by email:** email-based auto-linking is a known account
takeover vector — an attacker who controls a victim's email at a weak provider
gains access to the local account. Linking always requires proof of control of
the existing account first.

---

## 6. Data Model Changes

A new table keeps provider identities separate from credentials so one user
can hold multiple identities later (Google + Microsoft, for example).

```prisma
model ExternalIdentity {
  id                String   @id @default(uuid())
  userId            String
  provider          String
  providerSubject   String
  providerEmail     String?
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerSubject])
  @@index([userId])
  @@map("external_identities")
}
```

`User.passwordHash` becomes optional in this phase (already nullable after the
GDPR anonymization change), allowing SSO-only accounts with no password.

Unlinking: a user must retain at least one credential — either a linked
external identity or a password — so `POST /auth/sso/unlink` is rejected when
it would leave the account with neither.

---

## 7. Token Validation

| Check | Value |
|---|---|
| Signature | RS256 verified against the provider JWKS endpoint (keys cached with refresh on `kid` miss) |
| `iss` | Exact match of the configured issuer (e.g. `https://sso.example.com/realms/transport`) |
| `aud` | Must contain this API's client ID |
| `exp` / `iat` | Enforced with a small clock-skew allowance (30 s) |
| `nonce` | Must match the value sent in the authorization request |
| `email_verified` | Required for account creation |

Access tokens from the provider are **not** used to call our API; only the
`id_token` claims are consumed during the callback exchange.

---

## 8. Security Requirements

1. **PKCE with S256** — plain PKCE is not accepted.
2. **Strict redirect URI allowlist** — exact match, no wildcards.
3. **State bound to a short-lived server-side session** (60 s TTL, single use).
4. **No token forwarding** — provider tokens are never returned to clients or
   logged.
5. **Rate limiting** — `/auth/sso/callback` joins the existing Redis-backed
   auth rate-limit group.
6. **Audit events** — successful/failed SSO sign-ins and link/unlink actions
   are recorded through the audit log.
7. **Key rotation** — JWKS caching tolerates provider key rotation without
   restarts.

---

## 9. Rollout Phases

| Phase | Work | Depends on |
|---|---|---|
| 1 | Stand up Keycloak (Docker), realm, client, redirect URIs | Deployment decision (`future-roadmap.md` §10) |
| 2 | `ExternalIdentity` model + migration | — |
| 3 | `/auth/sso/authorize` + `/auth/sso/callback` with validation | Phase 2 |
| 4 | Link/unlink endpoints for existing accounts | Phase 3 |
| 5 | Integration tests: callback success, invalid state, nonce replay, unverified email, link conflicts | Phase 3–4 |
| 6 | Optional: SAML for enterprise transport-company customers | Phase 1 |

---

## 10. Open Questions

| Question | Impact |
|---|---|
| Self-hosted Keycloak vs Auth0 budget approval | Hosting, cost, ops ownership |
| Deployment platform (Docker requirement) | Where Keycloak runs |
| Do transport companies bring their own IdP (customer SSO)? | Requires multi-realm/organization setup and SAML |
| Is phone-number login (common in Pakistan) in scope? | May require an OTP provider alongside OIDC |

---

**End of SSO / OpenID Connect Design**
