import React, { useState, useEffect } from "react";
import { api, clearTokens, formatApiError } from "../api";
import { useAuth } from "../app";

interface DriverRecord {
  id: string;
  licenseNo: string | null;
  licenseType: string | null;
  licenseExpiry: string | null;
  isAvailable: boolean;
}

export function ProfilePage() {
  const { user, setUser } = useAuth();

  const [name, setName] = useState(user?.name ?? "");
  const [nameMessage, setNameMessage] = useState("");
  const [nameError, setNameError] = useState("");
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [driver, setDriver] = useState<DriverRecord | null>(null);

  useEffect(() => {
    api
      .get<{ data: { driver: DriverRecord | null } }>("/users/me/export")
      .then((res) => {
        if (res.status === 200) {
          setDriver(res.data?.data?.driver ?? null);
        }
      })
      .catch(() => {});
  }, []);

  const handleNameUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError("");
    setNameMessage("");
    setSavingName(true);

    try {
      const res = await api.patch<{ data: any }>("/auth/profile", { name });
      if (res.status === 200 && res.data?.data) {
        setNameMessage("Name updated");
        setUser({ ...user!, name: res.data.data.name });
      } else {
        setNameError(formatApiError(res.data));
      }
    } catch (err) {
      setNameError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSavingName(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordMessage("");
    setSavingPassword(true);

    try {
      const res = await api.patch("/auth/password", {
        currentPassword,
        newPassword,
      });
      if (res.status === 200) {
        setPasswordMessage(
          "Password changed. All sessions were revoked — please sign in again.",
        );
        setCurrentPassword("");
        setNewPassword("");
        setTimeout(() => {
          clearTokens();
          window.location.reload();
        }, 2500);
      } else {
        setPasswordError(formatApiError(res.data));
      }
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Profile</h1>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">Account</div>
          <table>
            <tbody>
              <tr>
                <td style={{ color: "var(--text-muted)", width: 100 }}>Name</td>
                <td>{user?.name ?? "—"}</td>
              </tr>
              <tr>
                <td style={{ color: "var(--text-muted)" }}>Email</td>
                <td>{user?.email ?? "—"}</td>
              </tr>
              <tr>
                <td style={{ color: "var(--text-muted)" }}>Role</td>
                <td>
                  <span className="badge badge-blue">{user?.role}</span>
                </td>
              </tr>
              <tr>
                <td style={{ color: "var(--text-muted)" }}>Company</td>
                <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                  {user?.companyId ?? "None"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="card-title">Linked Driver Record</div>
          {driver ? (
            <table>
              <tbody>
                <tr>
                  <td style={{ color: "var(--text-muted)", width: 100 }}>License</td>
                  <td style={{ fontFamily: "monospace" }}>
                    {driver.licenseNo ?? "—"}
                  </td>
                </tr>
                <tr>
                  <td style={{ color: "var(--text-muted)" }}>Type</td>
                  <td>{driver.licenseType ?? "—"}</td>
                </tr>
                <tr>
                  <td style={{ color: "var(--text-muted)" }}>Expiry</td>
                  <td>
                    {driver.licenseExpiry
                      ? new Date(driver.licenseExpiry).toLocaleDateString()
                      : "—"}
                  </td>
                </tr>
                <tr>
                  <td style={{ color: "var(--text-muted)" }}>Availability</td>
                  <td>
                    <span
                      className={
                        driver.isAvailable ? "badge badge-green" : "badge badge-yellow"
                      }
                    >
                      {driver.isAvailable ? "AVAILABLE" : "UNAVAILABLE"}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <div className="empty-state" style={{ padding: 24 }}>
              <p>No driver record linked to this account</p>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <div className="card">
          <div className="card-title">Update Name</div>
          {nameMessage && <div className="alert alert-success">{nameMessage}</div>}
          {nameError && <div className="alert alert-error">{nameError}</div>}
          <form onSubmit={handleNameUpdate}>
            <div className="form-group">
              <label>Display Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingName}>
              {savingName ? "Saving..." : "Update Name"}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-title">Change Password</div>
          {passwordMessage && (
            <div className="alert alert-success">{passwordMessage}</div>
          )}
          {passwordError && <div className="alert alert-error">{passwordError}</div>}
          <form onSubmit={handlePasswordChange}>
            <div className="form-group">
              <label>Current Password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>New Password (min 8 chars)</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={savingPassword}
            >
              {savingPassword ? "Changing..." : "Change Password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
