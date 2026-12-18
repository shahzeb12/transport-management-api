import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";
import { useAuth } from "../app";

interface Trip {
  id: string;
  origin: string;
  destination: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
  driverId: string;
  vehicleId: string;
}

interface Option {
  id: string;
  label: string;
}

const PAGE_SIZE = 20;

const EMPTY_FORM = {
  driverId: "",
  vehicleId: "",
  origin: "",
  destination: "",
  departureAt: "",
  arrivalAt: "",
};

export function TripsPage() {
  const { user } = useAuth();
  const isAdmin =
    user?.role === "COMPANY_ADMIN" || user?.role === "DISPATCHER";

  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [driverOptions, setDriverOptions] = useState<Option[]>([]);
  const [vehicleOptions, setVehicleOptions] = useState<Option[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);

  const fetchTrips = useCallback(() => {
    setLoading(true);
    api
      .get<{ data: { trips: Trip[]; pagination: any } }>(
        `/trips?page=${currentPage}&limit=${PAGE_SIZE}`,
      )
      .then((res) => {
        if (res.status === 200 && res.data?.data) {
          setTrips(res.data.data.trips);
          setTotalPages(res.data.data.pagination.totalPages);
          setTotalRecords(res.data.data.pagination.total);
        } else {
          setError(formatApiError(res.data));
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Network error"),
      )
      .finally(() => setLoading(false));
  }, [currentPage]);

  useEffect(() => {
    fetchTrips();
  }, [fetchTrips]);

  // Load drivers/vehicles for the create form (admins only)
  useEffect(() => {
    if (!isAdmin) return;

    api
      .get<{ data: { drivers: any[] } }>("/drivers?limit=100")
      .then((res) => {
        if (res.status === 200) {
          setDriverOptions(
            (res.data.data?.drivers ?? []).map((d) => ({
              id: d.id,
              label: d.licenseNo ?? d.id.slice(0, 8),
            })),
          );
        }
      })
      .catch(() => {});

    api
      .get<{ data: { vehicles: any[] } }>("/vehicles?limit=100")
      .then((res) => {
        if (res.status === 200) {
          setVehicleOptions(
            (res.data.data?.vehicles ?? []).map((v) => ({
              id: v.id,
              label: `${v.registrationNo} (${v.capacity} seats)`,
            })),
          );
        }
      })
      .catch(() => {});
  }, [isAdmin]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setCreating(true);

    try {
      const res = await api.post("/trips", {
        driverId: form.driverId,
        vehicleId: form.vehicleId,
        origin: form.origin,
        destination: form.destination,
        departureAt: new Date(form.departureAt).toISOString(),
        arrivalAt: new Date(form.arrivalAt).toISOString(),
      });

      if (res.status === 201) {
        setMessage("Trip scheduled");
        setForm(EMPTY_FORM);
        fetchTrips();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setCreating(false);
    }
  };

  const changeStatus = async (id: string, status: string) => {
    if (status === "CANCELLED" && !confirm("Cancel this trip?")) return;
    const res = await api.patch(`/trips/${id}`, { status });
    if (res.status === 200) {
      fetchTrips();
    } else {
      setError(formatApiError(res.data));
    }
  };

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
        <button className="btn btn-outline" onClick={fetchTrips}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {isAdmin && (
        <div className="card">
          <div className="card-title">Schedule Trip</div>
          <form onSubmit={handleCreate}>
            <div className="grid-2">
              <div className="form-group">
                <label>Driver</label>
                <select
                  value={form.driverId}
                  onChange={(e) => setForm({ ...form, driverId: e.target.value })}
                  required
                >
                  <option value="">Select driver...</option>
                  {driverOptions.map((d) => (
                    <option key={d.id} value={d.id}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Vehicle</label>
                <select
                  value={form.vehicleId}
                  onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                  required
                >
                  <option value="">Select vehicle...</option>
                  {vehicleOptions.map((v) => (
                    <option key={v.id} value={v.id}>{v.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Origin</label>
                <input
                  value={form.origin}
                  onChange={(e) => setForm({ ...form, origin: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Destination</label>
                <input
                  value={form.destination}
                  onChange={(e) => setForm({ ...form, destination: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Departure</label>
                <input
                  type="datetime-local"
                  value={form.departureAt}
                  onChange={(e) => setForm({ ...form, departureAt: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Arrival</label>
                <input
                  type="datetime-local"
                  value={form.arrivalAt}
                  onChange={(e) => setForm({ ...form, arrivalAt: e.target.value })}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? "Scheduling..." : "Schedule Trip"}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-title">Trips</div>
        {loading ? (
          <TableSkeleton />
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
                  {isAdmin && <th>Actions</th>}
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
                    {isAdmin && (
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          {t.status === "SCHEDULED" && (
                            <>
                              <button
                                className="btn btn-primary"
                                style={{ padding: "4px 10px", fontSize: 12 }}
                                onClick={() => changeStatus(t.id, "IN_PROGRESS")}
                              >
                                Start
                              </button>
                              <button
                                className="btn btn-danger"
                                style={{ padding: "4px 10px", fontSize: 12 }}
                                onClick={() => changeStatus(t.id, "CANCELLED")}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {t.status === "IN_PROGRESS" && (
                            <button
                              className="btn btn-primary"
                              style={{ padding: "4px 10px", fontSize: 12 }}
                              onClick={() => changeStatus(t.id, "COMPLETED")}
                            >
                              Complete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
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
