import React, { useState } from "react";
import { api, clearTokens } from "../api";
import { useAuth } from "../app";

export function GdprPage() {
  const { setUser, logout } = useAuth();
  const [exportData, setExportData] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [anonymizing, setAnonymizing] = useState(false);

  const handleExport = async () => {
    setError("");
    setMessage("");
    try {
      const res = await api.get("/users/me/export");
      if (res.status === 200) {
        setExportData(JSON.stringify(res.data, null, 2));
        setMessage("Data exported successfully");
      } else {
        setError(res.data?.message ?? "Export failed");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportData], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "personal-data-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAnonymize = async () => {
    if (
      !confirm(
        "This will permanently anonymize your account. Name, email, and password will be removed. This cannot be undone. Continue?",
      )
    ) {
      return;
    }

    setAnonymizing(true);
    setError("");
    setMessage("");

    try {
      const res = await api.delete("/users/me");
      if (res.status === 200) {
        setMessage("Account anonymized successfully. You will be logged out.");
        setTimeout(() => {
          clearTokens();
          setUser(null);
          window.location.reload();
        }, 2000);
      } else {
        setError(res.data?.message ?? "Anonymization failed");
      }
    } catch {
      setError("Network error");
    } finally {
      setAnonymizing(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>GDPR Data Rights</h1>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-title">Export Personal Data</div>
        <p style={{ color: "var(--text-muted)", fontSize: 14, marginBottom: 16 }}>
          Download a copy of all personal data associated with your account,
          including profile, bookings with trip and vehicle details, and driver
          record. Secrets such as password hashes and token hashes are excluded.
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-primary" onClick={handleExport}>
            Export Data
          </button>
          {exportData && (
            <button className="btn btn-outline" onClick={handleDownload}>
              Download JSON
            </button>
          )}
        </div>
        {exportData && (
          <div style={{ marginTop: 16 }}>
            <div className="card-title" style={{ marginBottom: 8 }}>
              Exported Data
            </div>
            <pre className="api-response">{exportData}</pre>
          </div>
        )}
      </div>

      <div className="card" style={{ borderColor: "rgba(239,68,68,0.3)" }}>
        <div
          className="card-title"
          style={{ color: "var(--danger)", marginBottom: 8 }}
        >
          Delete Account (Anonymize)
        </div>
        <p style={{ color: "var(--text-muted)", fontSize: 14, marginBottom: 16 }}>
          This will permanently anonymize your account: name, email, and password
          are stripped, all refresh tokens are revoked, linked driver license
          data is cleared, and the account is deactivated. Bookings are retained
          for operational integrity. This action cannot be undone.
        </p>
        <button
          className="btn btn-danger"
          onClick={handleAnonymize}
          disabled={anonymizing}
        >
          {anonymizing ? "Anonymizing..." : "Anonymize My Account"}
        </button>
      </div>
    </div>
  );
}
