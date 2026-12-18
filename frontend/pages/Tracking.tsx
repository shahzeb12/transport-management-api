import React, { useState, useEffect, useRef, useCallback } from "react";
import { api, formatApiError } from "../api";

declare global {
  interface Window {
    google?: any;
  }
}

interface AppConfig {
  googleMapsApiKey?: string;
}

interface Vehicle {
  id: string;
  registrationNo: string;
  capacity: number;
  isActive: boolean;
  currentLat: number | null;
  currentLng: number | null;
  lastLocationAt: string | null;
}

const DEFAULT_CENTER = { lat: 24.8607, lng: 67.0011 }; // Karachi
const POLL_MS = 5_000;

let mapsPromise: Promise<void> | null = null;

function loadGoogleMaps(apiKey: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();
  if (mapsPromise) return mapsPromise;

  mapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      mapsPromise = null;
      reject(new Error("Failed to load Google Maps"));
    };
    document.head.appendChild(script);
  });

  return mapsPromise;
}

export function TrackingPage() {
  const [apiKey, setApiKey] = useState("");

  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<any>(null);
  const markers = useRef<Map<string, any>>(new Map());
  const infoWindow = useRef<any>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [selectedVehicle, setSelectedVehicle] = useState("");
  const [lat, setLat] = useState(String(DEFAULT_CENTER.lat));
  const [lng, setLng] = useState(String(DEFAULT_CENTER.lng));
  const [saving, setSaving] = useState(false);

  // Load runtime config (Google Maps key) from the frontend server.
  useEffect(() => {
    fetch("/config.json")
      .then((res) => res.json())
      .then((config: AppConfig) => setApiKey(config.googleMapsApiKey ?? ""))
      .catch(() => setApiKey(""));
  }, []);

  const fetchVehicles = useCallback(() => {
    api
      .get<{ data: { vehicles: Vehicle[] } }>("/vehicles?limit=100")
      .then((res) => {
        if (res.status === 200) {
          setVehicles(res.data.data.vehicles);
        } else {
          setError(formatApiError(res.data));
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Network error"),
      );
  }, []);

  useEffect(() => {
    fetchVehicles();
    const timer = setInterval(fetchVehicles, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchVehicles]);

  // Initialize the map once the Google Maps script is available.
  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;

    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !mapContainer.current) return;
        const g = window.google.maps;
        mapInstance.current = new g.Map(mapContainer.current, {
          center: DEFAULT_CENTER,
          zoom: 12,
          mapTypeControl: false,
          streetViewControl: false,
        });
        infoWindow.current = new g.InfoWindow();
        setMapReady(true);
      })
      .catch((err) =>
        setMapError(err instanceof Error ? err.message : "Map failed to load"),
      );

    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  // Reconcile markers whenever vehicle data changes.
  useEffect(() => {
    if (!mapReady || !window.google?.maps) return;
    const g = window.google.maps;
    const seen = new Set<string>();

    for (const v of vehicles) {
      if (v.currentLat == null || v.currentLng == null) continue;
      seen.add(v.id);

      const position = { lat: v.currentLat, lng: v.currentLng };
      const existing = markers.current.get(v.id);

      if (existing) {
        existing.setPosition(position);
      } else {
        const marker = new g.Marker({
          map: mapInstance.current,
          position,
          title: v.registrationNo,
        });
        marker.addListener("click", () => {
          infoWindow.current.setContent(
            `<div style="color:#0f172a;font-family:sans-serif;font-size:13px;line-height:1.5">` +
              `<strong>${v.registrationNo}</strong><br/>` +
              `Capacity: ${v.capacity} seats<br/>` +
              `Last update: ${
                v.lastLocationAt
                  ? new Date(v.lastLocationAt).toLocaleTimeString()
                  : "—"
              }</div>`,
          );
          infoWindow.current.open({
            map: mapInstance.current,
            anchor: marker,
          });
        });
        markers.current.set(v.id, marker);
      }
    }

    for (const [id, marker] of markers.current) {
      if (!seen.has(id)) {
        marker.setMap(null);
        markers.current.delete(id);
      }
    }
  }, [vehicles, mapReady]);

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
        fetchVehicles();
      } else {
        setError(formatApiError(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSaving(false);
    }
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

  const tracked = vehicles.filter(
    (v) => v.currentLat != null && v.currentLng != null,
  );

  return (
    <div>
      <div className="page-header">
        <h1>Live Tracking</h1>
        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
          {tracked.length} / {vehicles.length} vehicles reporting · refreshes
          every {POLL_MS / 1000}s
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {!apiKey && (
        <div className="alert alert-info">
          Map disabled: set <code>GOOGLE_MAPS_API_KEY</code> in your{" "}
          <code>.env</code> file and restart the frontend to enable Google Maps.
          Location updates still work below.
        </div>
      )}
      {mapError && <div className="alert alert-error">{mapError}</div>}

      {apiKey && (
        <div className="card" style={{ padding: 12 }}>
          <div ref={mapContainer} className="map-container" />
        </div>
      )}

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
                    {v.currentLat != null ? " (tracked)" : ""}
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
          <div className="card-title">Fleet Positions</div>
          {vehicles.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>
              <p>No vehicles yet</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Position</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {vehicles.map((v) => (
                    <tr key={v.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 13 }}>
                        {v.registrationNo}
                      </td>
                      <td style={{ fontSize: 12 }}>
                        {v.currentLat != null && v.currentLng != null
                          ? `${v.currentLat.toFixed(4)}, ${v.currentLng.toFixed(4)}`
                          : "—"}
                      </td>
                      <td style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {v.lastLocationAt
                          ? new Date(v.lastLocationAt).toLocaleTimeString()
                          : "never"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
