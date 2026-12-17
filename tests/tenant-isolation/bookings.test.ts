import { describe, expect, test } from "bun:test";
import { calculateAvailableSeats } from "../../src/modules/bookings/utils/seat-availability";

describe("Booking seat availability", () => {
  test("Calculates available seats correctly", () => {
    expect(calculateAvailableSeats(30, 10)).toBe(20);
  });

  test("Returns zero when the vehicle is full", () => {
    expect(calculateAvailableSeats(30, 30)).toBe(0);
  });

  test("Never returns negative available seats", () => {
    expect(calculateAvailableSeats(30, 35)).toBe(0);
  });
});
