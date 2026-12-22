import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { KeepChecking } from "@/components/keep-checking";
import { loadBooking, type LoadedBooking } from "@/lib/email";
import { env } from "@/lib/env";
import { clock, longDate, rupees, screeningNo } from "@/lib/format";
import { site } from "@/lib/site";
import { accentVars } from "@/lib/theme";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };

function message(b: LoadedBooking): { title: string; body: string; retry?: boolean; waiting?: boolean } {
  if (b.booking_status === "confirmed") return { title: "You're in.", body: `We've sent this to ${b.attendee_email} too. Bring yourself, and whoever you booked for.` };
  if (b.payment_status === "refund_due" || b.payment_status === "refund_pending") {
    return b.event.status === "cancelled"
      ? { title: "This one's off.", body: `The screening was cancelled. We're refunding ${rupees(b.amount)} to the account you paid from.` }
      : b.booking_status === "cancelled"
        ? { title: "Booking cancelled.", body: `We're refunding ${rupees(b.amount)} to the account you paid from.` }
        : { title: "Your money arrived, but the seats had gone.", body: `The payment came through after your hold ran out and someone else took the last seats. You're not booked, and we're refunding ${rupees(b.amount)}. We're sorry.` };
  }
  if (b.payment_status === "refunded") return { title: "Refunded.", body: `${rupees(b.amount)} has gone back to the account you paid from. Banks can take a few working days to show it.` };
  if (b.booking_status === "cancelled") return { title: "Booking cancelled.", body: "Nothing was charged for this booking." };
  if (b.booking_status === "pending_payment") return { title: "Checking your payment.", body: "This usually takes a few seconds. You can leave this page open, and we'll email you the moment it's confirmed.", waiting: true };
  return { title: "Not booked.", body: "We didn't get a payment, so the seats went back in the pool. If money did leave your account, write to us with the time and amount.", retry: true, waiting: true };
}

export default async function BookingPage({ params }: PageProps<"/booking/[token]">) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success || !env.supabaseSecretKey) notFound();
  const b = await loadBooking("access_token", token);
  if (!b) notFound();
  const m = message(b);
  const ok = b.booking_status === "confirmed";
  const rows: [string, string][] = [
    ["Screening", `${screeningNo(b.event.number)}, ${b.event.title}`],
    ["When", `${longDate(b.event.startsAt)}, ${clock(b.event.startsAt)}`],
    ...(ok ? [["Where", b.venue || "We'll send you the address before the day"] as [string, string]] : []),
    ["Name", b.attendee_name],
    ["Seats", String(b.seats)],
    [ok ? "Paid" : "Amount", rupees(b.amount)],
  ];
  return (
    <div style={accentVars(b.event.accent)} className="gutter mx-auto max-w-3xl pt-12">
      {m.waiting && <KeepChecking />}
      <h1 className="display text-[clamp(4rem,14vw,9rem)]">{m.title}</h1>
      <p className="mt-6 max-w-[48ch] text-xl leading-snug">{m.body}</p>
      <div className="ticket mt-10 shadow-print [--tear:7rem]">
        <div className="flex h-28 flex-col justify-center bg-accent px-7 text-accent-ink">
          <p className="typed">{ok ? "Your reference" : "No reference yet"}</p>
          <p className="text-3xl font-extrabold tracking-tight sm:text-4xl">{b.booking_reference ?? "Not confirmed"}</p>
        </div>
        <dl className="typed border-t-2 border-dashed border-ink px-7 py-5 text-lg">
          {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-3 py-1.5"><dt className="text-grey">{k}</dt><dd className="font-bold">{v}</dd></div>)}
        </dl>
      </div>
      <p className="mt-8 flex flex-wrap items-center gap-5">
        {m.retry && b.event.status === "booking_open" && <Link className="btn" href={`/events/${b.event.slug}#rsvp`}>Try again</Link>}
        <a className="link" href={`mailto:${site.email}?subject=${encodeURIComponent(b.booking_reference ?? `Booking for ${b.event.title}`)}`}>Write to us about this booking</a>
      </p>
    </div>
  );
}
