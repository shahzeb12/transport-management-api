import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface Place {
  name: string;
  lat: number;
  lng: number;
}

const PLACES: Place[] = [
  { name: "Karachi", lat: 24.8607, lng: 67.0011 },
  { name: "Hyderabad", lat: 25.396, lng: 68.3578 },
  { name: "Sukkur", lat: 27.7052, lng: 68.8574 },
  { name: "Multan", lat: 30.1575, lng: 71.5249 },
  { name: "Faisalabad", lat: 31.4504, lng: 73.135 },
  { name: "Lahore", lat: 31.5204, lng: 74.3587 },
  { name: "Islamabad", lat: 33.6844, lng: 73.0479 },
  { name: "Peshawar", lat: 34.0151, lng: 71.5249 },
  { name: "Quetta", lat: 30.1798, lng: 66.975 },
  { name: "Gwadar", lat: 25.1264, lng: 62.3225 },
];

const DEFAULT_CENTER: [number, number] = [27.0, 69.0];

const pinIcon = L.divIcon({
  className: "",
  html: '<div style="width:16px;height:16px;border-radius:50%;background:#3b82f6;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

interface Props {
  label: string;
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
}

function parsePosition(lat: string, lng: string): [number, number] | null {
  if (lat === "" || lng === "") {
    return null;
  }

  const latNum = Number(lat);
  const lngNum = Number(lng);

  if (
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum) ||
    Math.abs(latNum) > 90 ||
    Math.abs(lngNum) > 180
  ) {
    return null;
  }

  return [latNum, lngNum];
}

export function LocationPicker({ label, lat, lng, onChange }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!container.current || mapInstance.current) return;

    const map = L.map(container.current).setView(DEFAULT_CENTER, 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      onChangeRef.current(
        event.latlng.lat.toFixed(6),
        event.latlng.lng.toFixed(6)
      );
    });

    mapInstance.current = map;

    return () => {
      map.remove();
      mapInstance.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstance.current;
    if (!map) return;

    const position = parsePosition(lat, lng);

    if (!position) {
      marker.current?.remove();
      marker.current = null;
      return;
    }

    if (marker.current) {
      const current = marker.current.getLatLng();
      if (
        Math.abs(current.lat - position[0]) > 1e-9 ||
        Math.abs(current.lng - position[1]) > 1e-9
      ) {
        marker.current.setLatLng(position);
        map.panTo(position);
      }
    } else {
      marker.current = L.marker(position, {
        icon: pinIcon,
        draggable: true,
      })
        .addTo(map)
        .on("dragend", () => {
          const dropped = marker.current?.getLatLng();
          if (dropped) {
            onChangeRef.current(
              dropped.lat.toFixed(6),
              dropped.lng.toFixed(6)
            );
          }
        });
      map.setView(position, Math.max(map.getZoom(), 10));
    }
  }, [lat, lng]);

  const handlePlaceChange = (value: string) => {
    const place = PLACES.find((candidate) => candidate.name === value);
    if (place) {
      onChange(place.lat.toFixed(6), place.lng.toFixed(6));
    }
  };

  return (
    <div className="form-group" style={{ gridColumn: "1 / -1" }}>
      <label>{label}</label>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <select
          value=""
          onChange={(event) => handlePlaceChange(event.target.value)}
          style={{ flex: 1 }}
        >
          <option value="">Pick a city...</option>
          {PLACES.map((place) => (
            <option key={place.name} value={place.name}>
              {place.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          step="any"
          min={-90}
          max={90}
          placeholder="Latitude"
          value={lat}
          onChange={(event) => onChange(event.target.value, lng)}
          style={{ width: 120 }}
        />
        <input
          type="number"
          step="any"
          min={-180}
          max={180}
          placeholder="Longitude"
          value={lng}
          onChange={(event) => onChange(lat, event.target.value)}
          style={{ width: 120 }}
        />
      </div>
      <div
        ref={container}
        className="map-container"
        style={{ height: 200 }}
      />
      <p
        style={{
          fontSize: 12,
          color: "var(--text-muted)",
          marginTop: 6,
        }}
      >
        Pick a city, click the map, or drag the pin to fine-tune.
      </p>
    </div>
  );
}
