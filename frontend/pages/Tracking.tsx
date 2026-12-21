import React, { useState, useEffect, useRef, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api, formatApiError, streamApi } from "../api";
import {
  animateMarker,
  cancelMarkerAnimation,
} from "../utils/marker-animation";

interface Coordinates {
  lat: number;
  lng: number;
}

interface TripTrackingSummary {
  id: string;
  origin: string;
  destination: string;
  originCoordinates: Coordinates | null;
  destinationCoordinates: Coordinates | null;
  departureAt: string;
  arrivalAt: string;
  status: "SCHEDULED" | "IN_PROGRESS";
  driver: { id: string; name: string };
  seatsBooked: number;
  passengerCount: number;
  seatUtilization: number;
  distanceRemainingKm: number | null;
  etaMinutes: number | null;
  etaAt: string | null;
  delayed: boolean;
}

interface VehicleTrackingSummary {
  id: string;
  registrationNo: string;
  make: string | null;
  model: string | null;
  capacity: number;
  isActive: boolean;
  position: Coordinates | null;
  lastLocationAt: string | null;
  stale: boolean;
  activeTrip: TripTrackingSummary | null;
}

interface FleetSnapshot {
  generatedAt: string;
  vehicles: VehicleTrackingSummary[];
  summary: {
    totalVehicles: number;
    trackedVehicles: number;
    staleVehicles: number;
    activeTrips: number;
    delayedTrips: number;
  };
}

interface VehicleLocationEvent {
  type: "vehicle:location";
  vehicleId: string;
  registrationNo: string;
  lat: number;
  lng: number;
  at: string;
}

interface SimulationState {
  vehicleId: string;
  tripId: string;
  speedKmh: number;
  active: boolean;
  runId: string;
  startedAt: string;
}

const DEFAULT_CENTER: [number, number] = [24.8607, 67.0011]; // Karachi
const FALLBACK_POLL_MS = 10_000;
const STREAM_RETRY_MS = 5_000;

const BUS_PATH =
  "M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z";

function createVehicleIcon(color: string) {
  return L.divIcon({
    className: "",
    html:
      `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.45)">` +
      `<svg width="20" height="20" viewBox="0 0 24 24" fill="${color}" xmlns="http://www.w3.org/2000/svg"><path d="${BUS_PATH}"/></svg>` +
      `</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  });
}

const ICONS = {
  idle: createVehicleIcon("#3b82f6"),
  inProgress: createVehicleIcon("#22c55e"),
  stale: createVehicleIcon("#f59e0b"),
};

function vehicleIcon(vehicle: VehicleTrackingSummary) {
  if (vehicle.stale) return ICONS.stale;
  if (vehicle.activeTrip?.status === "IN_PROGRESS") return ICONS.inProgress;
  return ICONS.idle;
}

function formatTime(value: string | null) {
  return value ? new Date(value).toLocaleTimeString() : "—";
}

function statusChip(vehicle: VehicleTrackingSummary) {
  if (vehicle.stale) {
    return <span className="chip chip-warning">Stale GPS</span>;
  }
  if (vehicle.activeTrip?.delayed) {
    return <span className="chip chip-danger">Delayed</span>;
  }
  if (vehicle.activeTrip?.status === "IN_PROGRESS") {
    return <span className="chip chip-success">On trip</span>;
  }
  if (vehicle.activeTrip) {
    return <span className="chip">Scheduled</span>;
  }
  if (!vehicle.isActive) {
    return <span className="chip">Inactive</span>;
  }
  return <span className="chip">Idle</span>;
}

export function TrackingPage() {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markers = useRef<Map<string, L.Marker>>(new Map());
  const markerIconState = useRef<Map<string, string>>(new Map());
  const routeLines = useRef<Map<string, L.Polyline>>(new Map());
  const routeGlows = useRef<Map<string, L.Polyline>>(new Map());
  const hasFitted = useRef(false);

  const [fleet, setFleet] = useState<FleetSnapshot | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [selectedVehicle, setSelectedVehicle] = useState("");
  const [lat, setLat] = useState(String(DEFAULT_CENTER[0]));
  const [lng, setLng] = useState(String(DEFAULT_CENTER[1]));
  const [saving, setSaving] = useState(false);
  const [speedKmh, setSpeedKmh] = useState("40");
  const [simulation, setSimulation] = useState<SimulationState | null>(null);
  const [simulationBusy, setSimulationBusy] = useState(false);

  const vehicles = fleet?.vehicles ?? [];

  const fetchFleet = useCallback(() => {
    api
      .get<{ data: FleetSnapshot }>("/tracking/fleet")
      .then((res) => {
        if (res.status === 200) {
          setFleet(res.data.data);
        } else {
          setError(formatApiError(res.data));
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Network error"),
      );
  }, []);

  const applyLocationEvent = useCallback((event: VehicleLocationEvent) => {
    setFleet((previous) => {
      if (!previous) return previous;

      return {
        ...previous,
        vehicles: previous.vehicles.map((vehicle) =>
          vehicle.id === event.vehicleId
            ? {
                ...vehicle,
                position: { lat: event.lat, lng: event.lng },
                lastLocationAt: event.at,
                stale: false,
              }
            : vehicle,
        ),
      };
    });
  }, []);

  // Live updates through SSE, with polling fallback while the stream is down.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let retryTimer: number | undefined;
    let pollTimer: number | undefined;

    const stopPolling = () => {
      if (pollTimer !== undefined) {
        clearInterval(pollTimer);
        pollTimer = undefined;
      }
    };

    const connect = async () => {
      try {
        await streamApi(
          "/tracking/stream",
          (event) => {
            stopPolling();
            setStreamConnected(true);
            if (event.event === "snapshot") {
              setFleet(event.data as FleetSnapshot);
            } else if (event.event === "vehicle:location") {
              applyLocationEvent(event.data as VehicleLocationEvent);
            }
          },
          controller.signal,
        );
      } catch {
        // Stream unavailable; fall back to polling and retry.
      }

      setStreamConnected(false);

      if (!active) return;

      if (pollTimer === undefined) {
        fetchFleet();
        pollTimer = window.setInterval(fetchFleet, FALLBACK_POLL_MS);
      }

      retryTimer = window.setTimeout(connect, STREAM_RETRY_MS);
    };

    void connect();

    return () => {
      active = false;
      controller.abort();
      stopPolling();
      if (retryTimer !== undefined) clearTimeout(retryTimer);
    };
  }, [fetchFleet, applyLocationEvent]);

  // Reflect the server-side simulation state for the selected vehicle.
  useEffect(() => {
    if (!selectedVehicle) {
      setSimulation(null);
      return;
    }

    let cancelled = false;

    api
      .get<{ data: SimulationState | null }>(
        `/vehicles/${selectedVehicle}/simulation`,
      )
      .then((res) => {
        if (!cancelled && res.status === 200) {
          setSimulation(res.data.data);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [selectedVehicle]);

  // Refresh trip status/ETA more often while a simulation is running so the
  // route highlight and chips update promptly.
  useEffect(() => {
    if (!simulation?.active) return;

    const timer = setInterval(fetchFleet, 5_000);
    return () => clearInterval(timer);
  }, [simulation?.active, fetchFleet]);

  // Initialize the Leaflet map with OpenStreetMap tiles (free, no API key).
  useEffect(() => {
    if (!mapContainer.current || mapInstance.current) return;

    const map = L.map(mapContainer.current, {
      zoomControl: false,
    }).setView(DEFAULT_CENTER, 12);
    L.control.zoom({ position: "topright" }).addTo(map);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    mapInstance.current = map;
    setMapReady(true);

    return () => {
      for (const marker of markers.current.values()) {
        cancelMarkerAnimation(marker);
      }
      markers.current.clear();
      map.remove();
      mapInstance.current = null;
    };
  }, []);

  // Reconcile vehicle markers and trip route lines with the latest fleet data.
  useEffect(() => {
    if (!mapReady || !mapInstance.current) return;

    const map = mapInstance.current;
    const seenVehicles = new Set<string>();
    const seenTrips = new Set<string>();

    for (const vehicle of vehicles) {
      if (showVehicles && vehicle.position) {
        seenVehicles.add(vehicle.id);

        const position: [number, number] = [
          vehicle.position.lat,
          vehicle.position.lng,
        ];

        const trip = vehicle.activeTrip;
        const popupHtml =
          `<div style="font-size:13px;line-height:1.5;color:#0f172a">` +
          `<strong>${vehicle.registrationNo}</strong><br/>` +
          (trip
            ? `${trip.origin} → ${trip.destination}<br/>` +
              `Driver: ${trip.driver.name}<br/>` +
              `Passengers: ${trip.passengerCount} · Seats: ${trip.seatsBooked}/${vehicle.capacity}<br/>` +
              (trip.etaMinutes != null
                ? `ETA: ${trip.etaMinutes} min${
                    trip.delayed ? " (delayed)" : ""
                  }<br/>`
                : "")
            : "No active trip<br/>") +
          `Last update: ${formatTime(vehicle.lastLocationAt)}</div>`;

        const iconKey = vehicle.stale
          ? "stale"
          : vehicle.activeTrip?.status === "IN_PROGRESS"
            ? "inProgress"
            : "idle";

        const existing = markers.current.get(vehicle.id);
        if (existing) {
          existing.setPopupContent(popupHtml);
          if (markerIconState.current.get(vehicle.id) !== iconKey) {
            existing.setIcon(vehicleIcon(vehicle));
            markerIconState.current.set(vehicle.id, iconKey);
          }
          // Slightly overlap the 2s simulation tick so motion never pauses.
          animateMarker(existing, position, { durationMs: 2_200 });
        } else {
          const marker = L.marker(position, { icon: vehicleIcon(vehicle) })
            .addTo(map)
            .bindPopup(popupHtml);
          markers.current.set(vehicle.id, marker);
          markerIconState.current.set(vehicle.id, iconKey);
        }
      }

      const trip = vehicle.activeTrip;
      if (
        showRoutes &&
        trip &&
        trip.originCoordinates &&
        trip.destinationCoordinates
      ) {
        seenTrips.add(trip.id);

        const points: [number, number][] = [
          [trip.originCoordinates.lat, trip.originCoordinates.lng],
          [trip.destinationCoordinates.lat, trip.destinationCoordinates.lng],
        ];

        const inProgress = trip.status === "IN_PROGRESS";
        const color = inProgress ? "#22c55e" : "#3b82f6";
        const routePopup =
          `<div style="font-size:13px;line-height:1.5;color:#0f172a">` +
          `<strong>${trip.origin} → ${trip.destination}</strong><br/>` +
          `Driver: ${trip.driver.name}<br/>` +
          `Passengers: ${trip.passengerCount} · Seats: ${trip.seatsBooked}/${vehicle.capacity}<br/>` +
          `Status: ${trip.status}` +
          (trip.etaMinutes != null ? ` · ETA ${trip.etaMinutes} min` : "") +
          `</div>`;

        // While the trip is moving, draw a soft glow under a thicker solid
        // line so the active route stands out from scheduled ones.
        if (inProgress) {
          const existingGlow = routeGlows.current.get(trip.id);
          if (existingGlow) {
            existingGlow.setLatLngs(points);
          } else {
            routeGlows.current.set(
              trip.id,
              L.polyline(points, {
                color,
                weight: 14,
                opacity: 0.25,
                lineCap: "round",
              }).addTo(map),
            );
          }
        } else {
          const glow = routeGlows.current.get(trip.id);
          if (glow) {
            glow.remove();
            routeGlows.current.delete(trip.id);
          }
        }

        const existingLine = routeLines.current.get(trip.id);
        if (existingLine) {
          existingLine.setLatLngs(points);
          existingLine.setStyle({
            color,
            weight: inProgress ? 5 : 3,
            opacity: inProgress ? 1 : 0.8,
            dashArray: inProgress ? undefined : "6 6",
          });
          existingLine.setPopupContent(routePopup);
          if (inProgress) {
            existingLine.bringToFront();
          }
        } else {
          const line = L.polyline(points, {
            color,
            weight: inProgress ? 5 : 3,
            opacity: inProgress ? 1 : 0.8,
            dashArray: inProgress ? undefined : "6 6",
          })
            .addTo(map)
            .bindPopup(routePopup);
          routeLines.current.set(trip.id, line);
        }
      }
    }

    for (const [id, marker] of markers.current) {
      if (!seenVehicles.has(id)) {
        cancelMarkerAnimation(marker);
        marker.remove();
        markers.current.delete(id);
        markerIconState.current.delete(id);
      }
    }

    for (const [id, line] of routeLines.current) {
      if (!seenTrips.has(id)) {
        line.remove();
        routeLines.current.delete(id);
      }
    }

    for (const [id, glow] of routeGlows.current) {
      if (!seenTrips.has(id)) {
        glow.remove();
        routeGlows.current.delete(id);
      }
    }

    if (!hasFitted.current) {
      const positions = vehicles
        .map((vehicle) => vehicle.position)
        .filter((position): position is Coordinates => position != null);

      if (positions.length > 0) {
        hasFitted.current = true;
        map.fitBounds(
          L.latLngBounds(
            positions.map((position) => [position.lat, position.lng]),
          ),
          { padding: [40, 40], maxZoom: 14 },
        );
      }
    }
  }, [vehicles, mapReady, showVehicles, showRoutes]);

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const res = await api.patch(`/vehicles/${selectedVehicle}/location`, {
        lat: Number(lat),
        lng: Number(lng),
      });
      if (res.status === 200) {
        setMessage("Vehicle location updated");
        fetchFleet();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSaving(false);
    }
  };

  const startSimulation = async () => {
    if (!selectedVehicle) return;

    setSimulationBusy(true);
    setError("");
    setMessage("");

    try {
      const res = await api.post<{ data: SimulationState }>(
        `/vehicles/${selectedVehicle}/simulation`,
        { speedKmh: Number(speedKmh) },
      );

      if (res.status === 201 || res.status === 200) {
        setSimulation(res.data.data);
        setMessage("Simulation started");
        fetchFleet();

        const routeTrip = vehicles.find(
          (vehicle) => vehicle.id === selectedVehicle,
        )?.activeTrip;

        if (
          routeTrip?.originCoordinates &&
          routeTrip.destinationCoordinates &&
          mapInstance.current
        ) {
          mapInstance.current.fitBounds(
            L.latLngBounds([
              [
                routeTrip.originCoordinates.lat,
                routeTrip.originCoordinates.lng,
              ],
              [
                routeTrip.destinationCoordinates.lat,
                routeTrip.destinationCoordinates.lng,
              ],
            ]),
            { padding: [40, 40], maxZoom: 14 },
          );
        }
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSimulationBusy(false);
    }
  };

  const updateSimulationSpeed = async () => {
    if (!selectedVehicle) return;

    setSimulationBusy(true);
    setError("");
    setMessage("");

    try {
      const res = await api.patch<{ data: SimulationState }>(
        `/vehicles/${selectedVehicle}/simulation`,
        { speedKmh: Number(speedKmh) },
      );

      if (res.status === 200) {
        setSimulation(res.data.data);
        setMessage("Simulation speed updated");
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSimulationBusy(false);
    }
  };

  const stopSimulation = async () => {
    if (!selectedVehicle) return;

    setSimulationBusy(true);
    setError("");
    setMessage("");

    try {
      const res = await api.delete(`/vehicles/${selectedVehicle}/simulation`);

      if (res.status === 200) {
        setSimulation(null);
        setMessage("Simulation stopped");
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSimulationBusy(false);
    }
  };

  const focusVehicle = (vehicle: VehicleTrackingSummary) => {
    if (!vehicle.position || !mapInstance.current) return;

    mapInstance.current.flyTo(
      [vehicle.position.lat, vehicle.position.lng],
      Math.max(mapInstance.current.getZoom(), 13),
      { duration: 0.6 },
    );
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      () => setError("Could not read your location"),
    );
  };

  const summary = fleet?.summary;

  return (
    <div>
      <div className="page-header">
        <h1>Fleet Live Tracking</h1>
        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
          {summary
            ? `${summary.trackedVehicles}/${summary.totalVehicles} vehicles reporting · ${summary.activeTrips} active trips · ${summary.delayedTrips} delayed`
            : "Waiting for fleet data..."}{" "}
          · {streamConnected ? "live stream" : "polling fallback"}
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="card" style={{ padding: 12 }}>
        <div
          style={{
            display: "flex",
            gap: 16,
            marginBottom: 8,
            fontSize: 13,
            color: "var(--text-muted)",
          }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input
              type="checkbox"
              checked={showVehicles}
              onChange={(e) => setShowVehicles(e.target.checked)}
            />
            Vehicles
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
            />
            Routes
          </label>
          <span>
            <span className="chip chip-success" style={{ marginRight: 6 }}>
              On trip
            </span>
            <span className="chip" style={{ marginRight: 6 }}>
              Idle
            </span>
            <span className="chip chip-warning" style={{ marginRight: 6 }}>
              Stale GPS
            </span>
            <span className="chip chip-danger">Delayed</span>
          </span>
        </div>
        <div className="map-shell">
          <div
            ref={mapContainer}
            className="map-container"
            style={{ height: 520 }}
          />
          <aside className="map-sidebar" aria-label="Fleet status">
            <div className="map-sidebar-header">
              <span style={{ fontWeight: 600 }}>Fleet Status</span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {vehicles.length} vehicle{vehicles.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="map-sidebar-list">
              {vehicles.length === 0 ? (
                <div className="empty-state" style={{ padding: 16 }}>
                  <p>No vehicles yet</p>
                </div>
              ) : (
                vehicles.map((v) => (
                  <div
                    key={v.id}
                    className={`fleet-card${
                      v.position ? " fleet-card-clickable" : ""
                    }`}
                    onClick={() => focusVehicle(v)}
                  >
                    <div className="fleet-card-head">
                      <strong style={{ fontFamily: "monospace", fontSize: 13 }}>
                        {v.registrationNo}
                      </strong>
                      {statusChip(v)}
                    </div>
                    {v.activeTrip ? (
                      <>
                        <div className="fleet-card-row">
                          {v.activeTrip.origin} → {v.activeTrip.destination}
                        </div>
                        <div className="fleet-card-row">
                          Driver: {v.activeTrip.driver.name}
                        </div>
                        <div className="fleet-card-row">
                          {v.activeTrip.passengerCount} pax ·{" "}
                          {v.activeTrip.seatsBooked}/{v.capacity} seats
                          {v.activeTrip.etaMinutes != null
                            ? ` · ETA ${v.activeTrip.etaMinutes} min`
                            : ""}
                        </div>
                      </>
                    ) : (
                      <div className="fleet-card-row">No active trip</div>
                    )}
                    <div className="fleet-card-meta">
                      GPS: {formatTime(v.lastLocationAt)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">Update Vehicle Location</div>
          <form onSubmit={handleUpdateLocation}>
            <div className="form-group">
              <label>Vehicle</label>
              <select
                value={selectedVehicle}
                onChange={(e) => setSelectedVehicle(e.target.value)}
                required
              >
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNo}
                    {v.position ? " (tracked)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label>Latitude</label>
                <input
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Longitude</label>
                <input
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  required
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || !selectedVehicle}
              >
                {saving ? "Updating..." : "Update Location"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={useMyLocation}
              >
                Use My Location
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-title">Simulate Movement</div>
          <p
            style={{
              fontSize: 13,
              color: "var(--text-muted)",
              marginBottom: 12,
            }}
          >
            Moves the selected vehicle along its active trip route until it
            reaches the destination. The trip needs origin and destination
            coordinates (set them from the Trips page).
          </p>
          <div className="form-group">
            <label>Speed (km/h)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={speedKmh}
              onChange={(e) => setSpeedKmh(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {simulation?.active ? (
              <>
                <button
                  className="btn btn-primary"
                  onClick={updateSimulationSpeed}
                  disabled={simulationBusy}
                >
                  Update Speed
                </button>
                <button
                  className="btn btn-outline"
                  onClick={stopSimulation}
                  disabled={simulationBusy}
                >
                  Stop
                </button>
              </>
            ) : (
              <button
                className="btn btn-primary"
                onClick={startSimulation}
                disabled={simulationBusy || !selectedVehicle}
              >
                Start Simulation
              </button>
            )}
          </div>
          {simulation?.active && (
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted)",
                marginTop: 10,
              }}
            >
              Running at {simulation.speedKmh} km/h since{" "}
              {formatTime(simulation.startedAt)}
            </p>
          )}
        </div>

      </div>
    </div>
  );
}
