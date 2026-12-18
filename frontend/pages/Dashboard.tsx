import React, { useState, useEffect } from "react";
import { api } from "../api";
import { useAuth } from "../app";

export function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ bookings: 0, trips: 0 });

  useEffect(() => {
    api.get<{ data: any[] }>("/bookings").then((res) => {
      if (res.status === 200 && Array.isArray(res.data?.data)) {
        setStats((s) => ({ ...s, bookings: res.data.data.length }));
      }
    }).catch(() => {});
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Dashboard</h1>
      </div>

      <div className="grid-3">
        <div className="stat-card">
          <div className="stat-label">Role</div>
          <div className="stat-value" style={{ fontSize: 22 }}>
            {user?.role}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Your Bookings</div>
          <div className="stat-value">{stats.bookings}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Company</div>
          <div className="stat-value" style={{ fontSize: 16 }}>
            {user?.companyId ? "Assigned" : "None"}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 24 }}>
        <div className="card-title">Account</div>
        <table>
          <tbody>
            <tr>
              <td style={{ color: "var(--text-muted)", width: 120 }}>Name</td>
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
              <td style={{ color: "var(--text-muted)" }}>User ID</td>
              <td style={{ fontFamily: "monospace", fontSize: 13 }}>
                {user?.id}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
