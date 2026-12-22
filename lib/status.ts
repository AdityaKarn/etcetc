import { clock, rupees, shortDate } from "@/lib/format";
import type { PublicEvent } from "@/lib/types";

/** One honest line about whether you can come. */
export function statusLine(e: PublicEvent) {
  switch (e.booking_state) {
    case "open": return e.seats_left <= 5 ? `${e.seats_left} ${e.seats_left === 1 ? "seat" : "seats"} left` : "Booking open";
    case "opens_soon": return e.booking_opens_at ? `Booking opens ${shortDate(e.booking_opens_at)}, ${clock(e.booking_opens_at)}` : "Booking opens soon";
    case "announced": return "Booking opens soon";
    case "all_held": return "Last seats are in someone's checkout";
    case "sold_out": return "Sold out";
    case "closed": return "Booking closed";
    case "cancelled": return "Cancelled";
    case "past": return "Screened";
  }
}
export const priceLine = (e: PublicEvent) => `${rupees(e.ticket_price)} a seat`;
export const filmLine = (e: Pick<PublicEvent, "film_director" | "film_year">) => [e.film_director, e.film_year].filter(Boolean).join(", ");
