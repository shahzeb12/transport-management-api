import React, { useState, useEffect } from "react";
import { api } from "../api";

interface Trip {
  id: string;
  origin: string;
  destination: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
}

export function TripsPage() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<{ data: { trips: Trip[] } }>("/trips")
      .then((res) => {
        if (res.status === 200 && Array.isArray(res.data?.data?.trips)) {
          setTrips(res.data.data.trips);
        } else {
          setError(res.data?.message ?? "Failed to load trips");
        }
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Network error",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      SCHEDULED: "badge-blue",
      IN_PROGRESS: "badge-yellow",
      COMPLETED: "badge-green",
      CANCELLED: "badge-red",
    };
    return map[status] ?? "badge-gray";
  };

  return (
    <div>
      <div className="page-header">
        <h1>Trips</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-title">Scheduled Trips</div>
        {loading ? (
          <div className="loading">Loading...</div>
        ) : trips.length === 0 ? (
          <div className="empty-state">
            <p>No trips scheduled</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Route</th>
                  <th>Departure</th>
                  <th>Arrival</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {t.id.slice(0, 8)}…
                    </td>
                    <td>
                      {t.origin} → {t.destination}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {new Date(t.departureAt).toLocaleString()}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {new Date(t.arrivalAt).toLocaleString()}
                    </td>
                    <td>
                      <span className={statusBadge(t.status)}>{t.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
