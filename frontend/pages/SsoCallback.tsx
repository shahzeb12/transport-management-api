import React, { useState, useEffect } from "react";
import { api, setTokens, formatApiError } from "../api";
import { readSsoSession, clearSsoSession } from "../sso";

export function SsoCallbackPage() {
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const providerError =
      params.get("error_description") ?? params.get("error");
    const { codeVerifier, state: expectedState, nonce } = readSsoSession();

    const cleanUrl = () => window.history.replaceState({}, "", "/");

    if (providerError) {
      setError(providerError);
      clearSsoSession();
      cleanUrl();
      return;
    }

    if (!code || !state || !codeVerifier || !nonce || state !== expectedState) {
      setError("Invalid SSO response. Please try signing in again.");
      clearSsoSession();
      cleanUrl();
      return;
    }

    api
      .post<{ data: { accessToken: string; refreshToken: string } }>(
        "/auth/sso/callback",
        {
          code,
          codeVerifier,
          nonce,
          redirectUri: window.location.origin,
        },
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setTokens(res.data.data.accessToken, res.data.data.refreshToken);
          clearSsoSession();
          cleanUrl();
          window.location.reload();
        } else {
          setError(formatApiError(res.data));
          clearSsoSession();
          cleanUrl();
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Network error");
        clearSsoSession();
        cleanUrl();
      });
  }, []);

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Single Sign-On</h1>
        {error ? (
          <>
            <div className="alert alert-error" style={{ marginTop: 16 }}>
              {error}
            </div>
            <a
              href="#/login"
              className="btn btn-primary"
              style={{ marginTop: 12, width: "100%", justifyContent: "center" }}
            >
              Back to login
            </a>
          </>
        ) : (
          <p className="subtitle">Completing sign-in…</p>
        )}
      </div>
    </div>
  );
}
