import { bookingLabel, paymentLabel } from "@/components/admin/ui";
import { listBookings, type BookingRow } from "@/lib/admin/queries";
import { getStaff } from "@/lib/auth";
import { screeningNo, stamp } from "@/lib/format";

/** Quotes a value, and stops a spreadsheet from running a guest's text as a formula. */
function cell(v: string | number | null) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  if ((await getStaff())?.role !== "admin") return new Response("Not allowed", { status: 403 });
  const p = new URL(req.url).searchParams;
  const get = (k: string) => p.get(k) || undefined;
  const f = { q: get("q"), event: get("event"), status: get("status"), payment: get("payment"), flag: get("flag") };
  const rows: BookingRow[] = [];
  for (let from = 0; ; from += 500) {
    const r = await listBookings(f, from, 500);
    rows.push(...r.rows);
    if (!r.rows.length || rows.length >= r.total) break;
  }
  const head = ["Reference", "Name", "Email", "Phone", "Screening", "Film", "Seats", "Booking status", "Payment status", "Amount (INR)", "Booked at", "Guest note", "Follow-up", "Your notes"];
  const csv = [head, ...rows.map((b) => [
    b.booking_reference, b.attendee_name, b.attendee_email, b.attendee_phone, screeningNo(b.event.screening_number), b.event.film_title, b.seats,
    bookingLabel[b.booking_status], paymentLabel[b.payment_status], (b.amount / 100).toFixed(2), stamp(b.created_at), b.notes, b.needs_attention ? b.attention_reason : "", b.admin_notes,
  ])].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response("\uFEFF" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="etc-etc-bookings-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
