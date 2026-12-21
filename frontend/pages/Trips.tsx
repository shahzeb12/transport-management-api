import React, { useState, useEffect, useCallback } from "react";
import { api, formatApiError } from "../api";
import { Pagination } from "../components/Pagination";
import { TableSkeleton } from "../components/TableSkeleton";
import { LocationPicker } from "../components/LocationPicker";
import { BusSeatMap } from "../components/BusSeatMap";
import { useAuth } from "../app";

interface Trip {
  id: string;
  origin: string;
  destination: string;
  originLat: number | null;
  originLng: number | null;
  destinationLat: number | null;
  destinationLng: number | null;
  departureAt: string;
  arrivalAt: string;
  status: string;
  driverId: string;
  vehicleId: string;
}

interface Option {
  id: string;
  label: string;
  capacity?: number;
}

interface SeatMapData {
  capacity: number;
  bookedCount: number;
}

const PAGE_SIZE = 20;

const EMPTY_FORM = {
  driverId: "",
  vehicleId: "",
  origin: "",
  destination: "",
  originLat: "",
  originLng: "",
  destinationLat: "",
  destinationLng: "",
  departureAt: "",
  arrivalAt: "",
};

const EMPTY_ROUTE_FORM = {
  originLat: "",
  originLng: "",
  destinationLat: "",
  destinationLng: "",
};

function parseCoordinatePair(
  lat: string,
  lng: string,
  latKey: string,
  lngKey: string
): Record<string, number> | string {
  if (lat === "" && lng === "") {
    return {};
  }

  if (lat === "" || lng === "") {
    return `Provide both latitude and longitude for ${latKey}/${lngKey}`;
  }

  const latValue = Number(lat);
  const lngValue = Number(lng);

  if (Number.isNaN(latValue) || latValue < -90 || latValue > 90) {
    return "Latitude must be between -90 and 90";
  }

  if (Number.isNaN(lngValue) || lngValue < -180 || lngValue > 180) {
    return "Longitude must be between -180 and 180";
  }

  return { [latKey]: latValue, [lngKey]: lngValue };
}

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
  const [routeEditorId, setRouteEditorId] = useState<string | null>(null);
  const [routeForm, setRouteForm] = useState(EMPTY_ROUTE_FORM);
  const [savingRoute, setSavingRoute] = useState(false);
  const [seatMapTripId, setSeatMapTripId] = useState<string | null>(null);
  const [seatMapData, setSeatMapData] = useState<SeatMapData | null>(null);
  const [seatMapLoading, setSeatMapLoading] = useState(false);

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
              capacity: v.capacity,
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

    const originCoordinates = parseCoordinatePair(
      form.originLat,
      form.originLng,
      "originLat",
      "originLng"
    );
    if (typeof originCoordinates === "string") {
      setError(originCoordinates);
      setCreating(false);
      return;
    }

    const destinationCoordinates = parseCoordinatePair(
      form.destinationLat,
      form.destinationLng,
      "destinationLat",
      "destinationLng"
    );
    if (typeof destinationCoordinates === "string") {
      setError(destinationCoordinates);
      setCreating(false);
      return;
    }

    try {
      const res = await api.post("/trips", {
        driverId: form.driverId,
        vehicleId: form.vehicleId,
        origin: form.origin,
        destination: form.destination,
        ...originCoordinates,
        ...destinationCoordinates,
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

  const openRouteEditor = (trip: Trip) => {
    setRouteEditorId(trip.id);
    setRouteForm({
      originLat: trip.originLat != null ? String(trip.originLat) : "",
      originLng: trip.originLng != null ? String(trip.originLng) : "",
      destinationLat:
        trip.destinationLat != null ? String(trip.destinationLat) : "",
      destinationLng:
        trip.destinationLng != null ? String(trip.destinationLng) : "",
    });
    setError("");
    setMessage("");
  };

  const saveRoute = async (id: string) => {
    const originCoordinates = parseCoordinatePair(
      routeForm.originLat,
      routeForm.originLng,
      "originLat",
      "originLng"
    );
    if (typeof originCoordinates === "string") {
      setError(originCoordinates);
      return;
    }

    const destinationCoordinates = parseCoordinatePair(
      routeForm.destinationLat,
      routeForm.destinationLng,
      "destinationLat",
      "destinationLng"
    );
    if (typeof destinationCoordinates === "string") {
      setError(destinationCoordinates);
      return;
    }

    if (
      Object.keys(originCoordinates).length === 0 &&
      Object.keys(destinationCoordinates).length === 0
    ) {
      setError("Enter at least one coordinate pair");
      return;
    }

    setSavingRoute(true);
    setError("");
    setMessage("");

    try {
      const res = await api.patch(`/trips/${id}`, {
        ...originCoordinates,
        ...destinationCoordinates,
      });

      if (res.status === 200) {
        setMessage("Trip route coordinates saved");
        setRouteEditorId(null);
        fetchTrips();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSavingRoute(false);
    }
  };

  const openSeatMap = async (trip: Trip) => {
    if (seatMapTripId === trip.id) {
      setSeatMapTripId(null);
      setSeatMapData(null);
      return;
    }

    setSeatMapTripId(trip.id);
    setSeatMapData(null);
    setSeatMapLoading(true);
    setError("");
    setMessage("");

    try {
      const res = await api.get<{
        data: {
          vehicle: { capacity: number };
          bookings: { seats: number; status: string }[];
        };
      }>(`/trips/${trip.id}`);

      if (res.status === 200) {
        const activeBookings = (res.data.data.bookings ?? []).filter(
          (booking) =>
            booking.status === "PENDING" || booking.status === "CONFIRMED"
        );

        setSeatMapData({
          capacity: res.data.data.vehicle.capacity,
          bookedCount: activeBookings.reduce(
            (total, booking) => total + booking.seats,
            0
          ),
        });
      } else {
        setError(formatApiError(res.data));
        setSeatMapTripId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
      setSeatMapTripId(null);
    } finally {
      setSeatMapLoading(false);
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
              <LocationPicker
                label="Origin coordinates"
                lat={form.originLat}
                lng={form.originLng}
                onChange={(lat, lng) =>
                  setForm({ ...form, originLat: lat, originLng: lng })
                }
              />
              <LocationPicker
                label="Destination coordinates"
                lat={form.destinationLat}
                lng={form.destinationLng}
                onChange={(lat, lng) =>
                  setForm({ ...form, destinationLat: lat, destinationLng: lng })
                }
              />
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
                  <React.Fragment key={t.id}>
                  <tr>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {t.id.slice(0, 8)}…
                    </td>
                    <td>
                      {t.origin} → {t.destination}{" "}
                      {t.originLat != null && t.destinationLat != null && (
                        <span className="chip chip-success">GPS</span>
                      )}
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
                          {(t.status === "SCHEDULED" ||
                            t.status === "IN_PROGRESS") && (
                            <button
                              className="btn btn-outline"
                              style={{ padding: "4px 10px", fontSize: 12 }}
                              onClick={() => openRouteEditor(t)}
                            >
                              Route
                            </button>
                          )}
                          <button
                            className="btn btn-outline"
                            style={{ padding: "4px 10px", fontSize: 12 }}
                            onClick={() => openSeatMap(t)}
                          >
                            {seatMapTripId === t.id ? "Hide seats" : "Seats"}
                          </button>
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
                  {isAdmin && routeEditorId === t.id && (
                    <tr>
                      <td colSpan={6} style={{ background: "var(--surface)" }}>
                        <div className="grid-2">
                          <LocationPicker
                            label="Origin coordinates"
                            lat={routeForm.originLat}
                            lng={routeForm.originLng}
                            onChange={(lat, lng) =>
                              setRouteForm({
                                ...routeForm,
                                originLat: lat,
                                originLng: lng,
                              })
                            }
                          />
                          <LocationPicker
                            label="Destination coordinates"
                            lat={routeForm.destinationLat}
                            lng={routeForm.destinationLng}
                            onChange={(lat, lng) =>
                              setRouteForm({
                                ...routeForm,
                                destinationLat: lat,
                                destinationLng: lng,
                              })
                            }
                          />
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            className="btn btn-primary"
                            onClick={() => saveRoute(t.id)}
                            disabled={savingRoute}
                          >
                            {savingRoute ? "Saving..." : "Save route"}
                          </button>
                          <button
                            className="btn btn-outline"
                            onClick={() => setRouteEditorId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {isAdmin && seatMapTripId === t.id && (
                    <tr>
                      <td colSpan={6} style={{ background: "var(--surface)" }}>
                        {seatMapLoading ? (
                          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                            Loading seat map...
                          </p>
                        ) : seatMapData ? (
                          <BusSeatMap
                            capacity={seatMapData.capacity}
                            bookedCount={seatMapData.bookedCount}
                          />
                        ) : (
                          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                            Seat map unavailable.
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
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
