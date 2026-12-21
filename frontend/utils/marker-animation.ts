import L from "leaflet";

interface AnimationOptions {
  durationMs?: number;
  easing?: (progress: number) => number;
}

const DEFAULT_DURATION_MS = 1_800;
const MIN_DURATION_MS = 200;
const MAX_DURATION_MS = 3_000;

const frameIds = new WeakMap<L.Marker, number>();

// Linear by default: a simulated vehicle moves at constant speed, so easing
// in or out would read as stop-start jerking between updates.
const linear = (progress: number) => progress;

const EPSILON = 1e-9;

export function animateMarker(
  marker: L.Marker,
  target: L.LatLngExpression,
  options: AnimationOptions = {}
): void {
  cancelMarkerAnimation(marker);

  const targetLatLng = L.latLng(target);
  const start = marker.getLatLng();

  if (
    Math.abs(start.lat - targetLatLng.lat) < EPSILON &&
    Math.abs(start.lng - targetLatLng.lng) < EPSILON
  ) {
    return;
  }

  const durationMs = Math.min(
    Math.max(options.durationMs ?? DEFAULT_DURATION_MS, MIN_DURATION_MS),
    MAX_DURATION_MS
  );
  const easing = options.easing ?? linear;
  const startTime = performance.now();

  const step = (now: number) => {
    const progress = Math.min((now - startTime) / durationMs, 1);
    const eased = easing(progress);

    marker.setLatLng([
      start.lat + (targetLatLng.lat - start.lat) * eased,
      start.lng + (targetLatLng.lng - start.lng) * eased,
    ]);

    if (progress < 1) {
      frameIds.set(marker, requestAnimationFrame(step));
    } else {
      frameIds.delete(marker);
    }
  };

  frameIds.set(marker, requestAnimationFrame(step));
}

export function cancelMarkerAnimation(marker: L.Marker): void {
  const frameId = frameIds.get(marker);

  if (frameId !== undefined) {
    cancelAnimationFrame(frameId);
    frameIds.delete(marker);
  }
}
