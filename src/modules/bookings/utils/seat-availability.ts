export function calculateAvailableSeats(
  capacity: number,
  seatsBooked: number
): number {
  return Math.max(capacity - seatsBooked, 0);
}
