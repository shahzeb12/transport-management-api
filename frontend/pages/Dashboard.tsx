import React, { useState, useEffect } from "react";
import { api } from "../api";
import { useAuth } from "../app";

interface Booking {
  id: string;
  status: string;
  seats: number;
  createdAt: string;
  trip?: { origin: string; destination: string };
}

export function DashboardPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    api
      .get<{ data: { data: Booking[] } }>("/bookings")
      .then((res) => {
        const list = res.data?.data?.data;
        if (res.status === 200 && Array.isArray(list)) {
          setBookings(list);
        }
      })
      .catch(() => {});
  }, []);

  const activeCount = bookings.filter(
    (b) => b.status === "PENDING" || b.status === "CONFIRMED",
  ).length;
  const recent = bookings.slice(0, 5);

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      PENDING: "badge-yellow",
      CONFIRMED: "badge-green",
      CANCELLED: "badge-red",
      COMPLETED: "badge-blue",
    };
    return map[status] ?? "badge-gray";
  };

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
          <div className="stat-label">Total Bookings</div>
          <div className="stat-value">{bookings.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Bookings</div>
          <div className="stat-value" style={{ color: "var(--success)" }}>
            {activeCount}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-title">Quick Actions</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href="#/bookings" className="btn btn-primary">
            Book a Trip
          </a>
          <a href="#/trips" className="btn btn-outline">
            View Trips
          </a>
          <a href="#/gdpr" className="btn btn-outline">
            Export My Data
          </a>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 20 }}>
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
          <div className="card-title">Recent Bookings</div>
          {recent.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>
              <p>No bookings yet</p>
              <a href="#/bookings" className="btn btn-primary">
                Create your first booking
              </a>
            </div>
          ) : (
            <table>
              <tbody>
                {recent.map((b) => (
                  <tr key={b.id}>
                    <td>
                      {b.trip
                        ? `${b.trip.origin} → ${b.trip.destination}`
                        : b.id.slice(0, 8) + "…"}
                    </td>
                    <td>{b.seats} seat(s)</td>
                    <td>
                      <span className={statusBadge(b.status)}>
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
