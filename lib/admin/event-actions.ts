"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { freshen, say, type FormState } from "@/lib/admin/util";
import { requireAdmin } from "@/lib/auth";
import { blocksSchema } from "@/lib/blocks";
import { refundAllFor } from "@/lib/admin/refunds";
import { sendCancellations } from "@/lib/email";
import { sessionDb } from "@/lib/supabase/session";
import type { Block, EventStatus } from "@/lib/types";

const opt = (max: number) => z.string().trim().max(max).transform((s) => s || null);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const when = z.string().transform((s) => (s ? new Date(`${s}:00+05:30`).toISOString() : null));
const eventSchema = z.object({
  screening_number: z.coerce.number().int().min(1, "Give the screening a number."),
  slug: z.string().trim().toLowerCase().regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "The web address can only use letters, numbers and hyphens."),
  edition: opt(120),
  film_title: z.string().trim().min(1, "Add the film title.").max(200),
  film_director: opt(200),
  film_year: z.string().trim().regex(/^(\d{4})?$/, "The year needs four digits.").transform((s) => (s ? Number(s) : null)),
  summary: opt(300),
  description: opt(8000),
  accent_color: colour,
  background_color: colour,
  event_date: z.iso.date("Pick a date."),
  start_time: z.string().regex(/^\d{2}:\d{2}/, "Pick a start time."),
  venue_name: opt(200), venue_address: opt(400), venue_area: opt(120),
  venue_visibility: z.enum(["public", "after_booking", "admin_only"]),
  ticket_price: z.coerce.number().min(1, "The price must be at least ₹1.").max(100000).transform((r) => Math.round(r * 100)),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1.").max(2000),
  max_seats_per_booking: z.coerce.number().int().min(1).max(50),
  booking_opens_at: when, booking_closes_at: when,
});

export async function saveEvent(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = eventSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { slug, ...values } = parsed.data;
  if (values.booking_opens_at && values.booking_closes_at && values.booking_closes_at <= values.booking_opens_at) {
    return { error: "Booking has to close after it opens." };
  }
  const db = await sessionDb();
  if (!id) {
    const { data, error } = await db.from("events").insert({ ...values, slug }).select("id").single();
    if (error) return { error: say(error.message) };
    redirect(`/admin/events/${data.id}?new=1`);
  }
  const { data, error } = await db.from("events").update(slug ? { ...values, slug } : values).eq("id", id).select("id");
  if (error) return { error: say(error.message) };
  if (!data.length) return { error: say("FORBIDDEN") };
  freshen();
  return { ok: "Saved." };
}

const statuses: EventStatus[] = ["draft", "published", "booking_open", "sold_out", "booking_closed", "completed", "cancelled"];

export async function setEventStatus(id: string, status: EventStatus): Promise<FormState> {
  await requireAdmin();
  if (!statuses.includes(status)) return { error: "Unknown status." };
  const db = await sessionDb();
  const { data, error } = await db.from("events").update({ status }).eq("id", id).select("id");
  if (error) return { error: say(error.message) };
  if (!data.length) return { error: say("FORBIDDEN") };
  freshen();
  if (status === "cancelled") {
    const unsent = await sendCancellations(id);
    return { ok: unsent ? `Cancelled. ${unsent} cancellation ${unsent === 1 ? "email" : "emails"} couldn't be sent, so write to those guests yourself.` : "Cancelled, and every paid guest has been emailed. Refunds are ready to send below." };
  }
  if (status === "completed") return { ok: "Completed. Its archive entry is waiting for you as a draft." };
  return { ok: "Status changed." };
}

export async function refundEvent(id: string): Promise<FormState> {
  await requireAdmin();
  const r = await refundAllFor(id);
  return r.failed ? { error: `${r.sent} refunds sent, ${r.failed} failed. Open the flagged bookings to try those again.` } : { ok: `${r.sent} ${r.sent === 1 ? "refund" : "refunds"} sent to Razorpay.` };
}

export async function deleteEvent(id: string): Promise<FormState> {
  await requireAdmin();
  const db = await sessionDb();
  const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("event_id", id);
  if (count) return { error: "This screening has bookings, so it stays on record. Cancel it instead." };
  const { count: pictures } = await db.from("media").select("id", { count: "exact", head: true }).eq("event_id", id);
  if (pictures) return { error: "Delete this screening's pictures from the media library first." };
  await db.from("archives").delete().eq("event_id", id);
  const { error } = await db.from("events").delete().eq("id", id);
  if (error) return { error: say(error.message) };
  freshen();
  redirect("/admin/events");
}

export async function saveEventBlocks(id: string, blocks: Block[]): Promise<FormState> {
  await requireAdmin();
  const parsed = blocksSchema.safeParse(blocks);
  if (!parsed.success) return { error: "Something in these blocks is too long or not allowed." };
  const { data, error } = await (await sessionDb()).from("events").update({ blocks: parsed.data }).eq("id", id).select("id");
  if (error || !data.length) return { error: say(error?.message ?? "FORBIDDEN") };
  freshen();
  return { ok: "Saved." };
}
