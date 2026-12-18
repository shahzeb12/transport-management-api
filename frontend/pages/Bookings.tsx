import React, { useState, useEffect } from "react";
import { api } from "../api";

interface Booking {
  id: string;
  status: string;
  seats: number;
  tripId: string;
  createdAt: string;
  trip?: {
    origin: string;
    destination: string;
    departureAt: string;
  };
}

export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [replayInfo, setReplayInfo] = useState<string>("");

  // Create form
  const [tripId, setTripId] = useState("");
  const [seats, setSeats] = useState(1);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchBookings = () => {
    setLoading(true);
    api
      .get<{ data: Booking[] }>("/bookings")
      .then((res) => {
        if (res.status === 200 && Array.isArray(res.data?.data)) {
          setBookings(res.data.data);
        } else {
          setError(res.data?.message ?? "Failed to load bookings");
        }
      })
      .catch(() => setError("Network error"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setReplayInfo("");
    setCreating(true);

    try {
      const key = idempotencyKey || crypto.randomUUID();
      const res = await api.post<{ data: Booking; message: string }>(
        "/bookings",
        { tripId, seats },
        { idempotencyKey: key },
      );

      const replayed = res.headers.get("Idempotency-Replayed") === "true";

      if (res.status === 201 || res.status === 200) {
        setSuccess(
          replayed
            ? "Duplicate request — original response replayed"
            : "Booking created successfully",
        );
        setReplayInfo(
          JSON.stringify(
            {
              status: res.status,
              idempotencyKey: key,
              replayed,
              bookingId: res.data?.data?.id,
            },
            null,
            2,
          ),
        );
        setIdempotencyKey("");
        fetchBookings();
      } else {
        setError(res.data?.message ?? "Failed to create booking");
      }
    } catch {
      setError("Network error");
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (!confirm("Cancel this booking?")) return;
    const res = await api.patch(`/bookings/${id}/cancel`);
    if (res.status === 200) {
      fetchBookings();
    } else {
      setError(res.data?.message ?? "Failed to cancel");
    }
  };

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
        <h1>Bookings</h1>
        <button className="btn btn-outline" onClick={fetchBookings}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="card-title">Create Booking</div>
        <form onSubmit={handleCreate}>
          <div className="grid-2">
            <div className="form-group">
              <label>Trip ID</label>
              <input
                type="text"
                value={tripId}
                onChange={(e) => setTripId(e.target.value)}
                placeholder="UUID of the trip"
                required
              />
            </div>
            <div className="form-group">
              <label>Seats</label>
              <input
                type="number"
                min={1}
                max={10}
                value={seats}
                onChange={(e) => setSeats(Number(e.target.value))}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label>Idempotency-Key (optional — leave blank to auto-generate)</label>
            <input
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={creating}
          >
            {creating ? "Creating..." : "Create Booking"}
          </button>
        </form>

        {replayInfo && (
          <div style={{ marginTop: 16 }}>
            <div className="card-title" style={{ marginBottom: 8 }}>
              Response Details
            </div>
            <pre className="api-response">{replayInfo}</pre>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">Your Bookings</div>
        {loading ? (
          <div className="loading">Loading...</div>
        ) : bookings.length === 0 ? (
          <div className="empty-state">
            <p>No bookings yet</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Trip</th>
                  <th>Seats</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {b.id.slice(0, 8)}…
                    </td>
                    <td>
                      {b.trip
                        ? `${b.trip.origin} → ${b.trip.destination}`
                        : b.tripId.slice(0, 8) + "…"}
                    </td>
                    <td>{b.seats}</td>
                    <td>
                      <span className={statusBadge(b.status)}>{b.status}</span>
                    </td>
                    <td style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {new Date(b.createdAt).toLocaleString()}
                    </td>
                    <td>
                      {(b.status === "PENDING" || b.status === "CONFIRMED") && (
                        <button
                          className="btn btn-danger"
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => handleCancel(b.id)}
                        >
                          Cancel
                        </button>
                      )}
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
