import React, { useState, useEffect, useRef, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api, formatApiError } from "../api";

interface Vehicle {
  id: string;
  registrationNo: string;
  capacity: number;
  isActive: boolean;
  currentLat: number | null;
  currentLng: number | null;
  lastLocationAt: string | null;
}

const DEFAULT_CENTER: [number, number] = [24.8607, 67.0011]; // Karachi
const POLL_MS = 5_000;

const vehicleIcon = L.divIcon({
  className: "",
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#3b82f6;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

export function TrackingPage() {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markers = useRef<Map<string, L.Marker>>(new Map());

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [selectedVehicle, setSelectedVehicle] = useState("");
  const [lat, setLat] = useState(String(DEFAULT_CENTER[0]));
  const [lng, setLng] = useState(String(DEFAULT_CENTER[1]));
  const [saving, setSaving] = useState(false);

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

  // Initialize the Leaflet map with OpenStreetMap tiles (free, no API key).
  useEffect(() => {
    if (!mapContainer.current || mapInstance.current) return;

    const map = L.map(mapContainer.current).setView(DEFAULT_CENTER, 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    mapInstance.current = map;
    setMapReady(true);

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, []);

  // Reconcile markers whenever vehicle data changes.
  useEffect(() => {
    if (!mapReady || !mapInstance.current) return;

    const seen = new Set<string>();

    for (const v of vehicles) {
      if (v.currentLat == null || v.currentLng == null) continue;
      seen.add(v.id);

      const position: [number, number] = [v.currentLat, v.currentLng];
      const popupHtml =
        `<div style="font-size:13px;line-height:1.5;color:#0f172a">` +
        `<strong>${v.registrationNo}</strong><br/>` +
        `Capacity: ${v.capacity} seats<br/>` +
        `Last update: ${
          v.lastLocationAt ? new Date(v.lastLocationAt).toLocaleTimeString() : "—"
        }</div>`;

      const existing = markers.current.get(v.id);
      if (existing) {
        existing.setLatLng(position);
        existing.setPopupContent(popupHtml);
      } else {
        const marker = L.marker(position, { icon: vehicleIcon })
          .addTo(mapInstance.current)
          .bindPopup(popupHtml);
        markers.current.set(v.id, marker);
      }
    }

    for (const [id, marker] of markers.current) {
      if (!seen.has(id)) {
        marker.remove();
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

      <div className="card" style={{ padding: 12 }}>
        <div ref={mapContainer} className="map-container" />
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
