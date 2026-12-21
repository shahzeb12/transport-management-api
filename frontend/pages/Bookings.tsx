import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";
import { BusSeatMap } from "../components/BusSeatMap";

interface Trip {
  id: string;
  origin: string;
  destination: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
  vehicle?: {
    capacity: number;
  };
}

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
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [replayInfo, setReplayInfo] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Create form
  const [tripId, setTripId] = useState("");
  const [seats, setSeats] = useState(0);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [creating, setCreating] = useState(false);

  const selectedTrip = trips.find((t) => t.id === tripId);

  const fetchData = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get<{
        data: { data: Booking[]; pagination: any };
        message?: string;
      }>(`/bookings?page=${currentPage}&limit=20`),
      api.get<{ data: { trips: Trip[]; pagination: any } }>("/trips"),
    ])
      .then(([bookingsRes, tripsRes]) => {
        const bookingList = bookingsRes.data?.data?.data;
        if (bookingsRes.status === 200 && Array.isArray(bookingList)) {
          setBookings(bookingList);
          setTotalPages(bookingsRes.data.data.pagination.totalPages);
          setTotalRecords(bookingsRes.data.data.pagination.total);
        } else if (bookingsRes.status === 403) {
          setError(bookingsRes.data?.message ?? "Not authorized to view bookings");
        }
        const tripList = tripsRes.data?.data?.trips ?? [];
        if (tripsRes.status === 200 && Array.isArray(tripList)) {
          setTrips(tripList.filter((t) => t.status === "SCHEDULED"));
        }
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Network error",
        ),
      )
      .finally(() => setLoading(false));
  }, [currentPage]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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
            ? "Duplicate request — original response replayed (Idempotency-Replayed: true)"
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
        setTripId("");
        setSeats(0);
        fetchData();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (!confirm("Cancel this booking?")) return;
    const res = await api.patch(`/bookings/${id}/cancel`);
    if (res.status === 200) {
      fetchData();
    } else {
      setError(formatApiError(res.data));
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
        <button className="btn btn-outline" onClick={fetchData}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="card-title">Create Booking</div>
        {trips.length === 0 ? (
          <div className="empty-state" style={{ padding: 24 }}>
            <p>No scheduled trips available for your company.</p>
          </div>
        ) : (
          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label>Trip</label>
              <select
                value={tripId}
                onChange={(e) => {
                  setTripId(e.target.value);
                  setSeats(0);
                }}
                required
              >
                <option value="">Select a trip...</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.origin} → {t.destination} ·{" "}
                    {new Date(t.departureAt).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Seats</label>
              {selectedTrip ? (
                <BusSeatMap
                  key={selectedTrip.id}
                  capacity={selectedTrip.vehicle?.capacity ?? 30}
                  interactive
                  maxSelectable={10}
                  onSelectionChange={(ids) => setSeats(ids.length)}
                />
              ) : (
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  Select a trip to choose seats.
                </p>
              )}
            </div>
            <div className="form-group">
              <label>
                Idempotency-Key (optional — leave blank to auto-generate)
              </label>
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
              disabled={creating || !tripId || seats < 1}
            >
              {creating ? "Creating..." : "Create Booking"}
            </button>
          </form>
        )}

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
          <TableSkeleton />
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
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          total={totalRecords}
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
