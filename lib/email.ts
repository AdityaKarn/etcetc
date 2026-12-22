import "server-only";
import { env } from "@/lib/env";
import { clock, longDate, rupees, screeningNo } from "@/lib/format";
import { site } from "@/lib/site";
import { serviceDb } from "@/lib/supabase/service";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function send(to: string, subject: string, html: string, text: string, idempotencyKey: string) {
  if (!env.resendApiKey || !env.emailFrom) {
    console.warn("Email is not set up (RESEND_API_KEY, EMAIL_FROM). Skipped:", subject);
    return false;
  }
  const res = await fetch(env.resendApi + "/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ from: env.emailFrom, to: [to], reply_to: site.email, subject, html, text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
  return true;
}

export async function loadBooking(column: "id" | "access_token", value: string) {
  const { data } = await serviceDb()
    .from("bookings")
    .select(`id, access_token, booking_reference, attendee_name, attendee_email, seats, amount, booking_status, payment_status,
      event:events!inner (slug, screening_number, film_title, starts_at, venue_name, venue_address, venue_visibility, status, accent_color)`)
    .eq(column, value)
    .maybeSingle();
  if (!data) return null;
  const { event: rawEvent, ...booking } = data;
  const event = rawEvent as unknown as {
    slug: string; screening_number: number; film_title: string; starts_at: string; venue_name: string | null;
    venue_address: string | null; venue_visibility: string; status: string; accent_color: string;
  };
  // The address goes only to someone whose booking is confirmed, and never if it is for admins only.
  const showVenue = event.venue_visibility === "public"
    || (event.venue_visibility === "after_booking" && booking.booking_status === "confirmed");
  const venue = showVenue ? [event.venue_name, event.venue_address].filter(Boolean).join(", ") : "";
  return {
    ...booking,
    event: {
      slug: event.slug, number: event.screening_number, title: event.film_title, startsAt: event.starts_at,
      status: event.status, accent: event.accent_color,
    },
    venue,
  };
}
export type LoadedBooking = NonNullable<Awaited<ReturnType<typeof loadBooking>>>;

const page = (rows: [string, string][], intro: string, outro: string, link?: string) => `<!doctype html>
<html><body style="margin:0;background:#eceae4;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#1b1a18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#fbfaf7;border-top:10px solid #1b1a18" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 28px 8px;font-size:26px;font-weight:bold">etc. etc.</td></tr>
<tr><td style="padding:0 28px 20px;font-size:16px;line-height:1.5">${intro}</td></tr>
<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px dashed #1b1a18;border-bottom:2px dashed #1b1a18;font-family:'Courier New',monospace;font-size:15px">
${rows.map(([k, v]) => `<tr><td style="padding:9px 12px 9px 0;color:#66625a;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;font-weight:bold">${esc(v)}</td></tr>`).join("")}
</table></td></tr>
${link ? `<tr><td style="padding:24px 28px 0"><a href="${esc(link)}" style="display:inline-block;background:#1b1a18;color:#fbfaf7;padding:13px 20px;text-decoration:none;font-weight:bold">See your booking</a></td></tr>` : ""}
<tr><td style="padding:20px 28px 28px;font-size:14px;line-height:1.5;color:#66625a">${outro}</td></tr>
</table></td></tr></table></body></html>`;

export async function sendConfirmation(bookingId: string, attempt = "") {
  const b = await loadBooking("id", bookingId);
  if (!b || b.booking_status !== "confirmed") return false;
  const link = `${site.url}/booking/${b.access_token}`;
  const rows: [string, string][] = [
    ["Reference", b.booking_reference!],
    ["Screening", `${screeningNo(b.event.number)}: ${b.event.title}`],
    ["When", `${longDate(b.event.startsAt)}, ${clock(b.event.startsAt)}`],
    ["Where", b.venue || "We'll send you the address before the day"],
    ["Seats", String(b.seats)],
    ["Paid", rupees(b.amount)],
  ];
  const outro = `Can't make it, or need something? Just reply to this email.`;
  return send(
    b.attendee_email,
    `You're in: ${b.event.title} (${b.booking_reference})`,
    page(rows, `${esc(b.attendee_name)}, you have ${b.seats === 1 ? "a seat" : `${b.seats} seats`}. See you at the film, and for everything after it.`, outro, link),
    `You're in, ${b.attendee_name}.\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nYour booking: ${link}\n\n${outro}`,
    `confirm-${b.id}${attempt}`,
  );
}

/** Tells everyone who had paid that the screening is off. Returns how many could not be sent. */
export async function sendCancellations(eventId: string) {
  const { data } = await serviceDb().from("bookings").select("id").eq("event_id", eventId)
    .eq("booking_status", "cancelled").eq("payment_status", "refund_due");
  let failed = 0;
  for (const { id } of data ?? []) {
    try {
      const b = await loadBooking("id", id);
      if (!b) continue;
      const rows: [string, string][] = [["Reference", b.booking_reference ?? "-"], ["Refund due", rupees(b.amount)]];
      const intro = `${esc(b.attendee_name)}, we're sorry. Screening ${screeningNo(b.event.number)}, ${esc(b.event.title)}, isn't happening. We're refunding what you paid.`;
      const outro = "Refunds go back to the account you paid from and usually take a few working days. Reply if anything looks wrong.";
      const ok = await send(b.attendee_email, `Cancelled: ${b.event.title}`, page(rows, intro, outro),
        `Screening ${screeningNo(b.event.number)}, ${b.event.title}, isn't happening. We're refunding ${rupees(b.amount)}. ${outro}`, `cancel-${b.id}`);
      if (!ok) failed++;
    } catch {
      failed++;
    }
  }
  return failed;
}
