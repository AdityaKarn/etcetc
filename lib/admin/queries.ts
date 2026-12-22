import "server-only";
import { sessionDb } from "@/lib/supabase/session";
import type { Archive, Block, Consent, EventStatus, Media, PublicEvent } from "@/lib/types";

export type AdminEvent = Omit<PublicEvent, "booking_state" | "seats_left" | "archive_slug" | "poster_path" | "poster_width" | "poster_height" | "poster_alt"> & {
  status: EventStatus; capacity: number; poster_media_id: string | null; poster: Media | null;
};
export type Counts = { event_id: string; confirmed: number; held: number; pending: number; refunds_due: number };

const MEDIA = "id, event_id, storage_path, media_type, caption, alt_text, credit, width, height, featured, sort_order, consent";
const EVENT = `*, poster:media!events_poster_fk(${MEDIA})`;
const ok = <T,>(r: { data: unknown; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as T; };

export const listEvents = async () => ok<AdminEvent[]>(await (await sessionDb()).from("events").select(EVENT).order("screening_number", { ascending: false }));
export const oneEvent = async (id: string) => ok<AdminEvent | null>(await (await sessionDb()).from("events").select(EVENT).eq("id", id).maybeSingle());
export const eventCounts = async () => new Map(ok<Counts[]>(await (await sessionDb()).rpc("admin_event_counts")).map((c) => [c.event_id, c]));
export const eventMedia = async (eventId: string) => ok<Media[]>(await (await sessionDb()).from("media").select(MEDIA).eq("event_id", eventId).order("sort_order"));
export const listMedia = async (f: { event?: string; consent?: Consent }) => {
  let q = (await sessionDb()).from("media").select(MEDIA).order("created_at", { ascending: false }).limit(300);
  if (f.event) q = q.eq("event_id", f.event);
  if (f.consent) q = q.eq("consent", f.consent);
  return ok<Media[]>(await q);
};
export const listArchives = async () => ok<(Archive & { event: { screening_number: number } })[]>(
  await (await sessionDb()).from("archives").select("*, event:events!inner(screening_number)").order("screening_date", { ascending: false }));
export const oneArchive = async (id: string) => ok<Archive | null>(await (await sessionDb()).from("archives").select("*").eq("id", id).maybeSingle());
export const archiveBlocks = async (id: string): Promise<Block[]> =>
  ok<{ id: string; block_type: Block["type"]; content: Block["content"] }[]>(
    await (await sessionDb()).from("archive_blocks").select("id, block_type, content").eq("archive_id", id).order("sort_order"),
  ).map((b) => ({ id: b.id, type: b.block_type, content: b.content }));

export type BookingRow = {
  id: string; booking_reference: string | null; attendee_name: string; attendee_email: string; attendee_phone: string; seats: number; amount: number;
  booking_status: string; payment_status: string; notes: string | null; needs_attention: boolean; attention_reason: string | null; admin_notes: string | null;
  created_at: string; confirmed_at: string | null; confirmation_email_sent_at: string | null;
  event: { id: string; screening_number: number; film_title: string };
};
export type BookingFilters = { q?: string; event?: string; status?: string; payment?: string; flag?: string };
export const BOOKING_PAGE = 100;

export async function listBookings(f: BookingFilters, from = 0, size = BOOKING_PAGE) {
  let q = (await sessionDb()).from("bookings").select(
    `id, booking_reference, attendee_name, attendee_email, attendee_phone, seats, amount, booking_status, payment_status, notes, needs_attention,
     attention_reason, admin_notes, created_at, confirmed_at, confirmation_email_sent_at, event:events!inner(id, screening_number, film_title)`, { count: "exact" })
    .order("created_at", { ascending: false }).range(from, from + size - 1);
  // Strip the characters that mean something in a filter, so a search is only ever a search.
  const text = (f.q ?? "").replace(/[^\p{L}\p{N}@.+\- _]/gu, "").trim();
  if (text) q = q.or(["booking_reference", "attendee_name", "attendee_email", "attendee_phone"].map((c) => `${c}.ilike."%${text}%"`).join(","));
  if (f.event) q = q.eq("event_id", f.event);
  if (f.status) q = q.eq("booking_status", f.status);
  if (f.payment) q = q.eq("payment_status", f.payment);
  if (f.flag) q = q.eq("needs_attention", true);
  const r = await q;
  return { rows: ok<BookingRow[]>(r), total: r.count ?? 0 };
}
