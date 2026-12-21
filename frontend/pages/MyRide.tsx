import React, { useState, useEffect, useRef, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api, formatApiError } from "../api";
import {
  animateMarker,
  cancelMarkerAnimation,
} from "../utils/marker-animation";
import { BusSeatMap } from "../components/BusSeatMap";

interface Coordinates {
  lat: number;
  lng: number;
}

interface Ride {
  bookingId: string;
  seats: number;
  bookingStatus: string;
  trip: {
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
  };
  vehicle: {
    id: string;
    registrationNo: string;
    make: string | null;
    model: string | null;
    capacity: number;
    position: Coordinates | null;
    lastLocationAt: string | null;
    stale: boolean;
  };
}

const DEFAULT_CENTER: [number, number] = [24.8607, 67.0011]; // Karachi
const POLL_MS = 5_000;

const vehicleIcon = L.divIcon({
  className: "",
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#22c55e;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const destinationIcon = L.divIcon({
  className: "",
  html: '<div style="width:14px;height:14px;border-radius:50%;background:#ef4444;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function formatTime(value: string | null) {
  return value ? new Date(value).toLocaleTimeString() : "—";
}

export function MyRidePage() {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const vehicleMarker = useRef<L.Marker | null>(null);
  const destinationMarker = useRef<L.Marker | null>(null);
  const routeLine = useRef<L.Polyline | null>(null);
  const hasFitted = useRef(false);

  const [ride, setRide] = useState<Ride | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [error, setError] = useState("");

  const fetchRide = useCallback(() => {
    api
      .get<{ data: Ride | null }>("/tracking/me")
      .then((res) => {
        if (res.status === 200) {
          setRide(res.data.data);
          setError("");
        } else {
          setError(formatApiError(res.data));
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Network error"),
      )
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    fetchRide();
    const timer = setInterval(fetchRide, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchRide]);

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
      if (vehicleMarker.current) {
        cancelMarkerAnimation(vehicleMarker.current);
      }
      map.remove();
      mapInstance.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapReady || !mapInstance.current || !ride) return;

    const map = mapInstance.current;
    const { vehicle, trip } = ride;

    if (vehicle.position) {
      const position: [number, number] = [
        vehicle.position.lat,
        vehicle.position.lng,
      ];

      if (vehicleMarker.current) {
        animateMarker(vehicleMarker.current, position, { durationMs: 2_000 });
      } else {
        vehicleMarker.current = L.marker(position, { icon: vehicleIcon })
          .addTo(map)
          .bindPopup(`${vehicle.registrationNo} · ${trip.driver.name}`);
      }
    }

    if (trip.destinationCoordinates) {
      const destination: [number, number] = [
        trip.destinationCoordinates.lat,
        trip.destinationCoordinates.lng,
      ];

      if (destinationMarker.current) {
        destinationMarker.current.setLatLng(destination);
      } else {
        destinationMarker.current = L.marker(destination, {
          icon: destinationIcon,
        })
          .addTo(map)
          .bindPopup(trip.destination);
      }
    }

    if (vehicle.position && trip.destinationCoordinates) {
      const points: [number, number][] = [
        [vehicle.position.lat, vehicle.position.lng],
        [
          trip.destinationCoordinates.lat,
          trip.destinationCoordinates.lng,
        ],
      ];

      if (routeLine.current) {
        routeLine.current.setLatLngs(points);
      } else {
        routeLine.current = L.polyline(points, {
          color: "#22c55e",
          weight: 3,
          opacity: 0.8,
          dashArray: "6 6",
        }).addTo(map);
      }
    }

    if (!hasFitted.current) {
      const points: [number, number][] = [];
      if (vehicle.position) {
        points.push([vehicle.position.lat, vehicle.position.lng]);
      }
      if (trip.destinationCoordinates) {
        points.push([
          trip.destinationCoordinates.lat,
          trip.destinationCoordinates.lng,
        ]);
      }

      if (points.length > 0) {
        hasFitted.current = true;
        map.fitBounds(L.latLngBounds(points), {
          padding: [40, 40],
          maxZoom: 14,
        });
      }
    }
  }, [ride, mapReady]);

  const trip = ride?.trip;

  return (
    <div>
      <div className="page-header">
        <h1>My Ride</h1>
        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
          Live vehicle position and ETA for your active booking
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {!loaded ? (
        <div className="loading">
          <span>Loading...</span>
        </div>
      ) : !ride || !trip ? (
        <div className="card empty-state" style={{ padding: 32 }}>
          <p>No active ride</p>
          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Book a scheduled trip and it will appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: 12 }}>
            <div ref={mapContainer} className="map-container" />
          </div>

          <div className="grid-2" style={{ marginTop: 16 }}>
            <div className="card">
              <div className="card-title">Your Trip</div>
              <p style={{ marginBottom: 8 }}>
                <strong>
                  {trip.origin} → {trip.destination}
                </strong>
              </p>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Departs {formatTime(trip.departureAt)} · Arrives{" "}
                {formatTime(trip.arrivalAt)}
              </p>
              <p style={{ fontSize: 13, marginTop: 8 }}>
                Status:{" "}
                <span
                  className={
                    trip.status === "IN_PROGRESS"
                      ? "chip chip-success"
                      : "chip"
                  }
                >
                  {trip.status}
                </span>{" "}
                {trip.delayed && (
                  <span className="chip chip-danger">Delayed</span>
                )}
              </p>
            </div>

            <div className="card">
              <div className="card-title">Vehicle & Driver</div>
              <p style={{ marginBottom: 8 }}>
                <strong>{ride.vehicle.registrationNo}</strong>{" "}
                {ride.vehicle.make ?? ""} {ride.vehicle.model ?? ""}
              </p>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Driver: {trip.driver.name}
              </p>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Last GPS update: {formatTime(ride.vehicle.lastLocationAt)}
                {ride.vehicle.stale && (
                  <>
                    {" "}
                    <span className="chip chip-warning">Stale GPS</span>
                  </>
                )}
              </p>
            </div>

            <div className="card">
              <div className="card-title">Arrival Estimate</div>
              <p style={{ fontSize: 24, fontWeight: 600 }}>
                {trip.etaMinutes != null ? `${trip.etaMinutes} min` : "—"}
              </p>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
                {trip.distanceRemainingKm != null
                  ? `${trip.distanceRemainingKm} km remaining`
                  : "Waiting for vehicle position"}
                {trip.etaAt ? ` · ETA ${formatTime(trip.etaAt)}` : ""}
              </p>
            </div>

            <div className="card">
              <div className="card-title">Seats</div>
              <p style={{ fontSize: 13 }}>
                Your seats: {ride.seats} · Booked: {trip.seatsBooked}/
                {ride.vehicle.capacity}
              </p>
              <div
                style={{
                  height: 8,
                  background: "var(--surface-hover)",
                  borderRadius: 4,
                  marginTop: 10,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${Math.round(trip.seatUtilization * 100)}%`,
                    height: "100%",
                    background: "var(--primary)",
                  }}
                />
              </div>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginTop: 6,
                }}
              >
                {trip.passengerCount} passengers on this trip
              </p>
            </div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div className="card-title">Seat Map</div>
            <BusSeatMap
              capacity={ride.vehicle.capacity}
              bookedCount={trip.seatsBooked}
              note={`You have ${ride.seats} seat(s) · ${trip.seatsBooked}/${ride.vehicle.capacity} seats occupied (approximate from booking counts)`}
            />
          </div>
        </>
      )}
    </div>
  );
}
