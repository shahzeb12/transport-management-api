import React, { useState, useEffect } from "react";
import { useAuth } from "../app";

interface Props {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { path: "/", label: "Dashboard" },
  { path: "/bookings", label: "Bookings" },
  { path: "/trips", label: "Trips" },
  { path: "/gdpr", label: "GDPR" },
];

export function Layout({ children }: Props) {
  const { user, logout } = useAuth();
  const [route, setRoute] = useState(
    window.location.hash.slice(1) || "/",
  );

  useEffect(() => {
    const onHash = () => setRoute(window.location.hash.slice(1) || "/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">TMA</div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.path}
              href={`#${item.path}`}
              className={route === item.path ? "active" : ""}
            >
              {item.label}
            </a>
          ))}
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
