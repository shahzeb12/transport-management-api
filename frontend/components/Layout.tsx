import React from "react";
import { useAuth } from "../app";

interface Props {
  children: React.ReactNode;
}

export function Layout({ children }: Props) {
  const { user, logout } = useAuth();

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">TMA</div>
        <nav className="sidebar-nav">
          <a href="#/" className="active">Dashboard</a>
          <a href="#/bookings">Bookings</a>
          <a href="#/trips">Trips</a>
          <a href="#/gdpr">GDPR</a>
        </nav>
        <div className="sidebar-footer">
          <div>{user?.name ?? user?.email}</div>
          <div style={{ fontSize: 11, marginTop: 2 }}>{user?.role}</div>
          <button
            onClick={logout}
            style={{
              marginTop: 8,
              background: "none",
              border: "1px solid var(--border)",
              color: "var(--text-muted)",
              padding: "4px 10px",
              borderRadius: 4,
              cursor: "pointer",
              fontSize: 12,
            }}
          >
            Logout
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
