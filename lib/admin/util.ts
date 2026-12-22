import "server-only";
import { updateTag } from "next/cache";
import { PUBLIC_TAG } from "@/lib/supabase/public";

export type FormState = { ok?: string; error?: string } | null;
export const freshen = () => updateTag(PUBLIC_TAG);

const known: Record<string, string> = {
  FORBIDDEN: "Your account isn't allowed to do that.",
  CAPACITY_BELOW_BOOKED: "More seats than that are already booked or being paid for.",
  CANCELLED_EVENT_HAS_BOOKINGS: "This screening was cancelled with bookings on it, so it can't be reopened. Make a new screening instead.",
  NOT_CANCELLABLE: "Only a confirmed or pending booking can be cancelled.",
  NOT_RECONCILABLE: "This booking isn't in a state where that applies.",
  RECONCILE_NEEDS_PROOF: "Add the transaction reference, and a note of at least ten characters saying how the money arrived.",
  BOOKING_CLOSED: "This screening is finished or cancelled.",
  SOLD_OUT: "There aren't enough free seats. Raise the capacity first, or refund.",
};
export function say(message: string) {
  if (known[message]) return known[message];
  if (message.includes("events_screening_number_key")) return "Another screening already has that number.";
  if (message.includes("slug_key")) return "Another screening already uses that web address.";
  if (message.includes("payments_provider_provider_payment_id_key")) return "That transaction reference has already been used for another booking.";
  if (message.includes("violates foreign key")) return "It's still in use somewhere, so it can't be deleted.";
  console.error("Admin action failed:", message);
  return "That didn't save. Try again, and check the server log if it keeps happening.";
}
