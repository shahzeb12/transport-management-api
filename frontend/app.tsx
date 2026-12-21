import React, { useState, useEffect, createContext, useContext } from "react";
import { createRoot } from "react-dom/client";
import { api, isLoggedIn, clearTokens, getAccessToken } from "./api";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/Login";
import { RegisterPage } from "./pages/Register";
import { DashboardPage } from "./pages/Dashboard";
import { BookingsPage } from "./pages/Bookings";
import { GdprPage } from "./pages/Gdpr";
import { TripsPage } from "./pages/Trips";
import { AuditLogPage } from "./pages/AuditLog";
import { UsersPage } from "./pages/Users";
import { VehiclesPage } from "./pages/Vehicles";
import { DriversPage } from "./pages/Drivers";
import { ProfilePage } from "./pages/Profile";
import { NotificationsPage } from "./pages/Notifications";
import { TrackingPage } from "./pages/Tracking";
import { MyRidePage } from "./pages/MyRide";
import { SsoCallbackPage } from "./pages/SsoCallback";

// Simple hash-based router
function useRoute() {
  const [route, setRoute] = useState(window.location.hash.slice(1) || "/");

  useEffect(() => {
    const onHash = () => setRoute(window.location.hash.slice(1) || "/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return route;
}

interface User {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  companyId: string | null;
}

interface AuthContextValue {
  user: User | null;
  setUser: (u: User | null) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  setUser: () => {},
  logout: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

function App() {
  const route = useRoute();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = () => {
    // Best-effort server-side logout
    const refreshToken = localStorage.getItem("refreshToken");
    if (refreshToken) {
      api.post("/auth/logout", { refreshToken }).catch(() => {});
    }
    clearTokens();
    setUser(null);
    window.location.reload();
  };

  useEffect(() => {
    if (!isLoggedIn()) {
      setLoading(false);
      return;
    }

    api
      .get<{ data: User }>("/auth/me")
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setUser(res.data.data);
        } else if (res.status === 401) {
          // Only clear tokens when the server explicitly rejects them.
          clearTokens();
        }
        // Network errors keep tokens so a reload after the backend is
        // back up restores the session.
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const authValue: AuthContextValue = { user, setUser, logout };

  // OIDC redirect back from the identity provider carries ?code&state
  // (or ?error) on the root URL. Handle it before any auth gating.
  const callbackParams = new URLSearchParams(window.location.search);
  if (callbackParams.get("code") || callbackParams.get("error")) {
    return <SsoCallbackPage />;
  }

  if (loading) {
    return (
      <div className="loading">
        <span>Loading...</span>
      </div>
    );
  }

  // Public routes (no auth)
  if (!isLoggedIn() || !user) {
    if (route === "/register") {
      return <RegisterPage />;
    }
    return <LoginPage />;
  }

  // Protected routes
  const isAdmin =
    user.role === "COMPANY_ADMIN" || user.role === "SUPER_ADMIN";
  const isStaff = isAdmin || user.role === "DISPATCHER";

  let page: React.ReactNode;
  switch (route) {
    case "/bookings":
      page = <BookingsPage />;
      break;
    case "/my-ride":
      page = <MyRidePage />;
      break;
    case "/gdpr":
      page = <GdprPage />;
      break;
    case "/profile":
      page = <ProfilePage />;
      break;
    case "/notifications":
      page = <NotificationsPage />;
      break;
    case "/trips":
      page = <TripsPage />;
      break;
    case "/users":
      page = isAdmin ? <UsersPage /> : <DashboardPage />;
      break;
    case "/vehicles":
      page = isStaff ? <VehiclesPage /> : <DashboardPage />;
      break;
    case "/tracking":
      page = isStaff ? <TrackingPage /> : <DashboardPage />;
      break;
    case "/drivers":
      page = isStaff ? <DriversPage /> : <DashboardPage />;
      break;
    case "/audit":
      page = isAdmin ? <AuditLogPage /> : <DashboardPage />;
      break;
    case "/login":
    case "/register":
    case "/":
    default:
      page = <DashboardPage />;
      break;
  }

  return (
    <AuthContext.Provider value={authValue}>
      <Layout>{page}</Layout>
    </AuthContext.Provider>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<App />);
