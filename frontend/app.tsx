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
  let page: React.ReactNode;
  switch (route) {
    case "/bookings":
      page = <BookingsPage />;
      break;
    case "/gdpr":
      page = <GdprPage />;
      break;
    case "/trips":
      page = <TripsPage />;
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
