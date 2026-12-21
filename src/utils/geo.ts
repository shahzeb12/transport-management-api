export interface Coordinates {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function haversineKm(from: Coordinates, to: Coordinates): number {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export const DEFAULT_AVERAGE_SPEED_KMH = 30;

export function estimateEtaMinutes(
  from: Coordinates,
  to: Coordinates,
  averageSpeedKmH: number = DEFAULT_AVERAGE_SPEED_KMH
): number {
  if (averageSpeedKmH <= 0) {
    throw new Error("averageSpeedKmH must be positive");
  }

  return (haversineKm(from, to) / averageSpeedKmH) * 60;
}

export const DEFAULT_STALE_THRESHOLD_MS = 5 * 60 * 1000;

export function isStale(
  lastLocationAt: Date | null | undefined,
  thresholdMs: number = DEFAULT_STALE_THRESHOLD_MS,
  now: Date = new Date()
): boolean {
  if (!lastLocationAt) {
    return true;
  }

  return now.getTime() - lastLocationAt.getTime() > thresholdMs;
}

export function moveTowards(
  from: Coordinates,
  to: Coordinates,
  distanceKm: number
): Coordinates {
  const totalKm = haversineKm(from, to);

  if (totalKm === 0 || distanceKm >= totalKm) {
    return { ...to };
  }

  if (distanceKm <= 0) {
    return { ...from };
  }

  const fraction = distanceKm / totalKm;

  return {
    lat: from.lat + (to.lat - from.lat) * fraction,
    lng: from.lng + (to.lng - from.lng) * fraction,
  };
}

export function coordinatesFrom(
  lat: number | null | undefined,
  lng: number | null | undefined
): Coordinates | null {
  if (lat == null || lng == null) {
    return null;
  }

  return { lat, lng };
}
