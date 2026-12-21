import { describe, expect, test } from "bun:test";

import {
  coordinatesFrom,
  estimateEtaMinutes,
  haversineKm,
  isStale,
  moveTowards,
} from "../src/utils/geo";

describe("haversineKm", () => {
  test("returns zero for identical points", () => {
    expect(haversineKm({ lat: 24.86, lng: 67.0 }, { lat: 24.86, lng: 67.0 })).toBe(0);
  });

  test("matches a known distance (Karachi to Lahore ~ 1030 km)", () => {
    const distance = haversineKm(
      { lat: 24.8607, lng: 67.0011 },
      { lat: 31.5204, lng: 74.3587 }
    );

    expect(distance).toBeGreaterThan(1000);
    expect(distance).toBeLessThan(1100);
  });

  test("is symmetric", () => {
    const a = { lat: 24.8607, lng: 67.0011 };
    const b = { lat: 31.5204, lng: 74.3587 };

    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 10);
  });
});

describe("estimateEtaMinutes", () => {
  test("converts distance at the average speed", () => {
    const minutes = estimateEtaMinutes(
      { lat: 0, lng: 0 },
      { lat: 0, lng: 0 },
      30
    );

    expect(minutes).toBe(0);
  });

  test("scales with speed", () => {
    const from = { lat: 24.8607, lng: 67.0011 };
    const to = { lat: 31.5204, lng: 74.3587 };

    const slow = estimateEtaMinutes(from, to, 30);
    const fast = estimateEtaMinutes(from, to, 60);

    expect(fast).toBeCloseTo(slow / 2, 5);
  });

  test("rejects a non-positive speed", () => {
    expect(() =>
      estimateEtaMinutes({ lat: 0, lng: 0 }, { lat: 1, lng: 1 }, 0)
    ).toThrow();
  });
});

describe("isStale", () => {
  const now = new Date("2026-01-01T12:00:00Z");

  test("treats a missing timestamp as stale", () => {
    expect(isStale(null, undefined, now)).toBe(true);
    expect(isStale(undefined, undefined, now)).toBe(true);
  });

  test("is false within the threshold", () => {
    expect(
      isStale(new Date("2026-01-01T11:58:00Z"), 5 * 60 * 1000, now)
    ).toBe(false);
  });

  test("is true beyond the threshold", () => {
    expect(
      isStale(new Date("2026-01-01T11:50:00Z"), 5 * 60 * 1000, now)
    ).toBe(true);
  });
});

describe("moveTowards", () => {
  const from = { lat: 0, lng: 0 };
  const to = { lat: 0, lng: 10 };

  test("arrives exactly at the destination when the step covers the distance", () => {
    expect(moveTowards(from, to, haversineKm(from, to) + 1)).toEqual(to);
  });

  test("moves the requested distance", () => {
    const total = haversineKm(from, to);
    const moved = moveTowards(from, to, total / 4);

    expect(haversineKm(from, moved)).toBeCloseTo(total / 4, 2);
    expect(moved.lng).toBeGreaterThan(0);
    expect(moved.lng).toBeLessThan(to.lng);
  });

  test("returns the origin for a zero step", () => {
    expect(moveTowards(from, to, 0)).toEqual(from);
  });

  test("returns the destination when already there", () => {
    expect(moveTowards(to, to, 1)).toEqual(to);
  });
});

describe("coordinatesFrom", () => {
  test("returns null unless both values are present", () => {
    expect(coordinatesFrom(null, 67)).toBeNull();
    expect(coordinatesFrom(24, undefined)).toBeNull();
  });

  test("builds coordinates when both are present", () => {
    expect(coordinatesFrom(24.86, 67.0)).toEqual({ lat: 24.86, lng: 67.0 });
  });
});
