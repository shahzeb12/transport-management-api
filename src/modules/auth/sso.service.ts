import { createRemoteJWKSet, jwtVerify } from "jose";

import type { PrismaClient } from "../../../generated/prisma/client";
import { prisma } from "../../config/database";
import { env } from "../../config/env";
import { ApiError } from "../../utils/api-error";
import { generateAccessToken } from "../../utils/jwt";
import { issueRefreshToken } from "./refresh-token.service";

export interface OidcSettings {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  scopes: string;
}

export function getOidcSettings(): OidcSettings | null {
  const { OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_REDIRECT_URI, OIDC_SCOPES } = env;

  if (!OIDC_ISSUER || !OIDC_CLIENT_ID || !OIDC_REDIRECT_URI) {
    return null;
  }

  return {
    issuer: OIDC_ISSUER.replace(/\/$/, ""),
    clientId: OIDC_CLIENT_ID,
    clientSecret: OIDC_CLIENT_SECRET,
    redirectUri: OIDC_REDIRECT_URI,
    scopes: OIDC_SCOPES,
  };
}

interface DiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
}

let discoveryCache:
  | { issuer: string; value: DiscoveryDocument; fetchedAt: number }
  | undefined;

const DISCOVERY_TTL_MS = 10 * 60 * 1000;

export async function getDiscovery(
  settings: OidcSettings,
  fetchFn: typeof fetch = fetch,
): Promise<DiscoveryDocument> {
  if (
    discoveryCache &&
    discoveryCache.issuer === settings.issuer &&
    Date.now() - discoveryCache.fetchedAt < DISCOVERY_TTL_MS
  ) {
    return discoveryCache.value;
  }

  const response = await fetchFn(
    `${settings.issuer}/.well-known/openid-configuration`,
  );

  if (!response.ok) {
    throw new ApiError(502, "Identity provider discovery failed");
  }

  const value = (await response.json()) as DiscoveryDocument;
  discoveryCache = { issuer: settings.issuer, value, fetchedAt: Date.now() };
  return value;
}

export interface SsoClaims {
  sub: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
}

/**
 * Resolves an OIDC identity to a local user following the linking rules in
 * docs/sso-oidc-design.md §5. Never auto-links to an existing local account
 * by email alone (account-takeover vector).
 */
export async function resolveSsoUser(
  claims: SsoClaims,
  provider: string,
  db: PrismaClient = prisma,
) {
  const existingIdentity = await db.externalIdentity.findUnique({
    where: {
      provider_providerSubject: {
        provider,
        providerSubject: claims.sub,
      },
    },
    include: { user: true },
  });

  if (existingIdentity) {
    if (!existingIdentity.user.isActive) {
      throw new ApiError(403, "Account is inactive");
    }
    return existingIdentity.user;
  }

  if (!claims.email) {
    throw new ApiError(400, "Identity provider did not return an email");
  }

  if (!claims.emailVerified) {
    throw new ApiError(403, "Provider email is not verified");
  }

  const localUser = await db.user.findUnique({
    where: { email: claims.email },
  });

  if (localUser) {
    throw new ApiError(
      409,
      "An account with this email already exists. Sign in and link SSO from your profile.",
    );
  }

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: claims.name ?? null,
        email: claims.email,
        passwordHash: null,
        role: "PASSENGER",
      },
    });

    await tx.externalIdentity.create({
      data: {
        userId: user.id,
        provider,
        providerSubject: claims.sub,
        providerEmail: claims.email ?? null,
      },
    });

    return user;
  });
}

export interface SsoCallbackInput {
  code: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
}

export interface SsoCallbackDeps {
  fetchFn?: typeof fetch;
  db?: PrismaClient;
}

export async function completeSsoCallback(
  input: SsoCallbackInput,
  deps: SsoCallbackDeps = {},
) {
  const settings = getOidcSettings();

  if (!settings) {
    throw new ApiError(503, "SSO is not configured");
  }

  if (input.redirectUri !== settings.redirectUri) {
    throw new ApiError(400, "Invalid redirect URI");
  }

  const fetchFn = deps.fetchFn ?? fetch;
  const db = deps.db ?? prisma;
  const discovery = await getDiscovery(settings, fetchFn);

  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    code_verifier: input.codeVerifier,
    redirect_uri: input.redirectUri,
    client_id: settings.clientId,
    ...(settings.clientSecret ? { client_secret: settings.clientSecret } : {}),
  });

  const tokenResponse = await fetchFn(discovery.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenBody,
  });

  if (!tokenResponse.ok) {
    throw new ApiError(401, "SSO code exchange failed");
  }

  const tokens = (await tokenResponse.json()) as { id_token?: string };

  if (!tokens.id_token) {
    throw new ApiError(401, "Identity provider did not return an id_token");
  }

  const jwks = createRemoteJWKSet(new URL(discovery.jwks_uri));

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(tokens.id_token, jwks, {
      issuer: settings.issuer,
      audience: settings.clientId,
      clockTolerance: 30,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    throw new ApiError(401, "Invalid id_token");
  }

  if (payload.nonce !== input.nonce) {
    throw new ApiError(401, "Invalid nonce");
  }

  const user = await resolveSsoUser(
    {
      sub: String(payload.sub),
      email: typeof payload.email === "string" ? payload.email : undefined,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : undefined,
    },
    "oidc",
    db,
  );

  const accessToken = generateAccessToken({
    userId: user.id,
    role: user.role,
    companyId: user.companyId,
  });
  const refreshToken = await issueRefreshToken(user.id, db);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    },
  };
}
