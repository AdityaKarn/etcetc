/** What the visitor reads when the database says no. */
const messages: Record<string, string> = {
  NOT_FOUND: "We can't find that screening.",
  SOLD_OUT: "That was the last seat. This screening is now sold out.",
  ALL_HELD: "Every remaining seat is in someone's checkout right now. Try again in a few minutes, some may come back.",
  NOT_OPEN_YET: "Booking hasn't opened for this screening yet.",
  BOOKING_CLOSED: "Booking has closed for this screening.",
  BAD_SEATS: "That's more seats than one booking can take.",
  TOO_MANY_HOLDS: "You already have a few unfinished bookings for this screening. Give them ten minutes to clear, then try again.",
};
export function explain(message: string, detail?: string | null) {
  if (message === "NOT_ENOUGH_SEATS") return `Only ${detail === "1" ? "1 seat is" : `${detail} seats are`} left. Pick fewer and try again.`;
  return messages[message] ?? null;
}
