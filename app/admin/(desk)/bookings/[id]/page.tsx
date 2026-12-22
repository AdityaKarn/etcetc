import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, ActionForm, Submit } from "@/components/admin/forms";
import { bookingLabel, PageHead, Panel, paymentLabel, Tag, Time } from "@/components/admin/ui";
import { annotate, cancelBooking, honourLate, manualRefund, reconcile, refundThroughRazorpay, resendConfirmation } from "@/lib/admin/booking-actions";
import type { BookingRow } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth";
import { rupees, screeningNo } from "@/lib/format";
import { sessionDb } from "@/lib/supabase/session";

export const metadata = { title: "Booking" };
export const maxDuration = 60;
type Payment = { id: string; provider: string; provider_order_id: string | null; provider_payment_id: string | null; amount: number; payment_status: string; failure_reason: string | null; verified_at: string | null; refund_reference: string | null; created_at: string };
const actionLabel: Record<string, string> = {
  "booking.cancelled": "Cancelled by an admin", "payment.reconciled_manually": "Payment recorded by hand", "payment.late_honoured": "Late payment accepted", "refund.recorded_manually": "Refund recorded by hand",
};

export default async function Booking({ params }: PageProps<"/admin/bookings/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const db = await sessionDb();
  const [{ data }, { data: pays }, { data: log }] = await Promise.all([
    db.from("bookings").select("*, event:events!inner(id, screening_number, film_title)").eq("id", id).maybeSingle(),
    db.from("payments").select("*").eq("booking_id", id).order("created_at"),
    db.from("audit_log").select("id, action, detail, created_at").eq("entity_id", id).order("created_at"),
  ]);
  if (!data) notFound();
  const b = data as BookingRow;
  const payments = (pays ?? []) as Payment[];
  const canCancel = ["pending_payment", "confirmed"].includes(b.booking_status);
  const canReconcile = ["pending_payment", "payment_failed", "expired"].includes(b.booking_status) && ["unpaid", "failed"].includes(b.payment_status);
  const canHonour = b.payment_status === "refund_due" && ["expired", "payment_failed"].includes(b.booking_status);
  const facts: [string, React.ReactNode][] = [
    ["Screening", <Link key="e" className="link" href={`/admin/events/${b.event.id}`}>{screeningNo(b.event.screening_number)} {b.event.film_title}</Link>],
    ["Seats", b.seats], ["Amount", rupees(b.amount)],
    ["Email", <a key="m" className="link" href={`mailto:${b.attendee_email}`}>{b.attendee_email}</a>], ["Phone", <a key="p" className="link" href={`tel:${b.attendee_phone.replace(/[^\d+]/g, "")}`}>{b.attendee_phone}</a>],
    ["Their note", b.notes ?? "None"], ["Booked at", <Time key="t" iso={b.created_at} />],
    ["Confirmation email", b.confirmation_email_sent_at ? <Time key="c" iso={b.confirmation_email_sent_at} /> : "Not sent"],
  ];
  return (
    <>
      <PageHead title={<>{b.attendee_name} <span className="font-normal text-grey">{b.booking_reference ?? "no reference"}</span></>} />
      <div className="space-y-6">
        {b.needs_attention && <p className="border-l-4 border-[#b3261e] bg-[#f9e3e0] px-4 py-3 font-semibold text-[#6d1410]">{b.attention_reason}</p>}
        <Panel>
          <p className="mb-4 flex flex-wrap gap-2"><Tag value={b.booking_status} labels={bookingLabel} /><Tag value={b.payment_status} labels={paymentLabel} /></p>
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-grey">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          {b.booking_status === "confirmed" && <div className="mt-5 flex flex-wrap gap-3"><ActionButton action={resendConfirmation.bind(null, id)}>Send the confirmation again</ActionButton></div>}
        </Panel>
        <Panel title="Payments">
          {payments.length === 0 ? <p>No payment was started.</p> : <ul className="divide-y divide-line">{payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
              <Tag value={p.payment_status} labels={paymentLabel} /><strong>{rupees(p.amount)}</strong>
              <span className="grow break-all text-sm text-grey">{p.provider === "manual" ? "Recorded by hand" : "Razorpay"} {p.provider_payment_id ?? p.provider_order_id}{p.refund_reference && `, refund ${p.refund_reference}`}{p.failure_reason && `. ${p.failure_reason}`}</span>
              {p.provider === "razorpay" && p.payment_status === "refund_due" && <ActionButton quiet={false} action={refundThroughRazorpay.bind(null, p.id)} confirm={`Refund ${rupees(p.amount)} to ${b.attendee_name} through Razorpay? This can't be undone.`}>Refund {rupees(p.amount)}</ActionButton>}
            </li>))}</ul>}
          {canHonour && <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4"><p className="grow">They paid after their hold ran out. If you have room, you can still let them in instead of refunding.</p><ActionButton action={honourLate.bind(null, id)}>Confirm them instead</ActionButton></div>}
          {b.payment_status === "refund_due" && (
            <details className="mt-4 border-t border-line pt-4"><summary className="font-semibold">I refunded this another way</summary>
              <ActionForm action={manualRefund.bind(null, id)} className="mt-3 max-w-md space-y-3"><label className="block"><span className="font-semibold">Refund reference</span><input className="field mt-1" name="reference" required minLength={4} /></label><Submit>Record the refund</Submit></ActionForm></details>)}
          {canReconcile && (
            <details className="mt-4 border-t border-line pt-4"><summary className="font-semibold">They paid me another way</summary>
              <p className="mt-2 max-w-[60ch] text-grey">Only for money you have actually received, such as a direct UPI transfer. This confirms the booking, checks there are seats, and keeps a record of who did it.</p>
              <ActionForm action={reconcile.bind(null, id)} className="mt-3 max-w-md space-y-3"><label className="block"><span className="font-semibold">Transaction reference</span><input className="field mt-1" name="reference" required minLength={4} /></label><label className="block"><span className="font-semibold">How it arrived</span><textarea className="field mt-1" name="note" rows={2} required minLength={10} /></label><Submit>Record {rupees(b.amount)} and confirm</Submit></ActionForm></details>)}
        </Panel>
        <Panel title="Your notes">
          <ActionForm action={annotate.bind(null, id)} className="space-y-3">
            <textarea aria-label="Your notes" className="field" name="notes" rows={3} defaultValue={b.admin_notes ?? ""} />
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="flag" className="size-5" defaultChecked={b.needs_attention} />Needs follow-up</label>
            <Submit quiet>Save</Submit>
          </ActionForm>
        </Panel>
        {canCancel && (
          <Panel title="Cancel this booking" note={b.payment_status === "paid" ? "The seats go back on sale and the payment is marked for refund. You then send the refund above." : "The held seats go back on sale."}>
            <ActionForm action={cancelBooking.bind(null, id)} className="max-w-md space-y-3"><label className="block"><span className="font-semibold">Why</span><input className="field mt-1" name="reason" required /></label><Submit quiet>Cancel the booking</Submit></ActionForm>
          </Panel>
        )}
        {(log?.length ?? 0) > 0 && <Panel title="History"><ul className="space-y-1.5">{log!.map((l) => <li key={l.id}><Time iso={l.created_at} />: {actionLabel[l.action] ?? l.action}{Object.entries((l.detail ?? {}) as Record<string, unknown>).filter(([k]) => k !== "amount").map(([k, v]) => <span key={k} className="text-grey">, {k}: {String(v)}</span>)}</li>)}</ul></Panel>}
      </div>
    </>
  );
}
