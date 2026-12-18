import React, { useState, useEffect } from "react";
import { api, setTokens, formatApiError } from "../api";
import { useAuth } from "../app";
import { beginSso, type SsoConfig } from "../sso";

export function LoginPage() {
  const { setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ssoConfig, setSsoConfig] = useState<SsoConfig | null>(null);

  useEffect(() => {
    api
      .get<{ data: SsoConfig }>("/auth/sso/config")
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setSsoConfig(res.data.data);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.post<{
        data: { accessToken: string; refreshToken: string; user: any };
      }>("/auth/login", { email, password });

      if (res.status === 200 && res.data?.data) {
        const { accessToken, refreshToken, user } = res.data.data;
        setTokens(accessToken, refreshToken);
        setUser(user);
        window.location.reload();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Transport Management</h1>
        <p className="subtitle">Sign in to your account</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {ssoConfig?.enabled && (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                margin: "18px 0 10px",
                color: "var(--text-muted)",
                fontSize: 12,
              }}
            >
              <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
              or
              <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
            </div>
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => {
                beginSso(ssoConfig).catch((err) =>
                  setError(err instanceof Error ? err.message : "SSO failed"),
                );
              }}
            >
              Sign in with SSO
            </button>
          </>
        )}

        <div className="auth-footer">
          Don't have an account? <a href="#/register">Register</a>
        </div>
      </div>
    </div>
  );
}
