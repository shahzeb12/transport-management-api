/**
 * Local development OIDC provider for exercising the SSO flow.
 * Not for production use.
 *
 * Run: bun run idp   (http://localhost:8080)
 *
 * Demo accounts: any account id entered on the interaction page resolves
 * to a demo identity. Use "demo" to get demo@example.com.
 */
import express from "express";
import Provider from "oidc-provider";
import { exportJWK, generateKeyPair } from "jose";

const ISSUER = process.env.DEV_IDP_ISSUER ?? "http://localhost:8080";
const PORT = Number(process.env.DEV_IDP_PORT ?? 8080);

const { privateKey } = await generateKeyPair("RS256", { extractable: true });
const privateJwk = await exportJWK(privateKey);
privateJwk.kid = "dev-idp-key-1";
privateJwk.alg = "RS256";
privateJwk.use = "sig";

function buildAccount(accountId: string) {
  return {
    accountId,
    async claims() {
      return {
        sub: accountId,
        email: `${accountId}@example.com`,
        email_verified: true,
        name: `Dev User (${accountId})`,
        preferred_username: accountId,
      };
    },
  };
}

const provider = new Provider(ISSUER, {
  jwks: { keys: [privateJwk] },
  clients: [
    {
      client_id: "transport-web",
      redirect_uris: ["http://localhost:3001"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
  ],
  pkce: { required: () => true },
  cookies: {
    keys: ["dev-cookie-secret-change-me"],
    long: { sameSite: "lax" },
    short: { sameSite: "lax" },
  },
  claims: {
    openid: ["sub"],
    profile: ["name", "preferred_username"],
    email: ["email", "email_verified"],
  },
  findAccount: async (_ctx, id) => buildAccount(id),
  features: {
    devInteractions: { enabled: true },
  },
});

const app = express();
app.use(provider.callback());

app.listen(PORT, () => {
  console.log(`Dev OIDC provider running at ${ISSUER}`);
  console.log(`Client: transport-web | Redirect: http://localhost:3001`);
});
