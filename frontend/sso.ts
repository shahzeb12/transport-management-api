const VERIFIER_KEY = "sso_code_verifier";
const STATE_KEY = "sso_state";
const NONCE_KEY = "sso_nonce";

export interface SsoConfig {
  enabled: boolean;
  issuer?: string;
  clientId?: string;
  redirectUri?: string;
  scopes?: string;
  authorizationEndpoint?: string;
}

export interface SsoSession {
  codeVerifier: string | null;
  state: string | null;
  nonce: string | null;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return new Uint8Array(digest);
}

/**
 * Starts the Authorization Code + PKCE flow: generates and stores the
 * verifier/state/nonce, then redirects to the provider's authorize endpoint.
 */
export async function beginSso(config: SsoConfig): Promise<void> {
  if (
    !config.authorizationEndpoint ||
    !config.clientId ||
    !config.redirectUri
  ) {
    throw new Error("SSO is not configured");
  }

  const verifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));
  const nonce = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));

  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);
  sessionStorage.setItem(NONCE_KEY, nonce);

  const challenge = base64UrlEncode(await sha256(verifier));

  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: config.scopes ?? "openid profile email",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });

  window.location.href = `${config.authorizationEndpoint}?${params.toString()}`;
}

export function readSsoSession(): SsoSession {
  return {
    codeVerifier: sessionStorage.getItem(VERIFIER_KEY),
    state: sessionStorage.getItem(STATE_KEY),
    nonce: sessionStorage.getItem(NONCE_KEY),
  };
}

export function clearSsoSession(): void {
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(NONCE_KEY);
}
