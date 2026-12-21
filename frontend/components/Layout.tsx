import React, { useState, useEffect } from "react";
import { useAuth } from "../app";

interface Props {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { path: "/", label: "Dashboard" },
  { path: "/bookings", label: "Bookings" },
  { path: "/trips", label: "Trips" },
  { path: "/notifications", label: "Notifications" },
  { path: "/profile", label: "Profile" },
  { path: "/gdpr", label: "GDPR" },
];

const STAFF_NAV_ITEMS = [
  { path: "/vehicles", label: "Vehicles" },
  { path: "/drivers", label: "Drivers" },
  { path: "/tracking", label: "Live Tracking" },
];

const ADMIN_NAV_ITEMS = [
  { path: "/users", label: "Users" },
  { path: "/audit", label: "Audit Log" },
];

export function Layout({ children }: Props) {
  const { user, logout } = useAuth();
  const [route, setRoute] = useState(
    window.location.hash.slice(1) || "/",
  );
  const [theme, setTheme] = useState(
    () => localStorage.getItem("theme") ?? "dark",
  );

  useEffect(() => {
    const onHash = () => setRoute(window.location.hash.slice(1) || "/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const isAdmin =
    user?.role === "COMPANY_ADMIN" || user?.role === "SUPER_ADMIN";
  const isStaff = isAdmin || user?.role === "DISPATCHER";
  const navItems = [
    ...NAV_ITEMS,
    ...(user?.role === "PASSENGER"
      ? [{ path: "/my-ride", label: "My Ride" }]
      : []),
    ...(isStaff ? STAFF_NAV_ITEMS : []),
    ...(isAdmin ? ADMIN_NAV_ITEMS : []),
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">TMA</div>
        <nav className="sidebar-nav">
          {navItems.map((item) => (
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
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <button
              onClick={logout}
              style={{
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
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Toggle color theme"
              style={{
                background: "none",
                border: "1px solid var(--border)",
                color: "var(--text-muted)",
                padding: "4px 10px",
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
