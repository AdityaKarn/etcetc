import { stamp } from "@/lib/format";

export const bookingLabel: Record<string, string> = {
  pending_payment: "Waiting for payment", confirmed: "Confirmed", payment_failed: "Payment failed", expired: "Expired", cancelled: "Cancelled", refunded: "Refunded",
};
export const paymentLabel: Record<string, string> = {
  unpaid: "Unpaid", paid: "Paid", failed: "Failed", refund_due: "Refund due", refund_pending: "Refund on its way", refunded: "Refunded",
};
export const eventLabel: Record<string, string> = {
  draft: "Draft", published: "Published, booking not open", booking_open: "Booking open", sold_out: "Marked sold out", booking_closed: "Booking closed", completed: "Completed", cancelled: "Cancelled",
};
const tone: Record<string, string> = {
  confirmed: "bg-[#d9ecdd] text-[#17492a]", paid: "bg-[#d9ecdd] text-[#17492a]", booking_open: "bg-[#d9ecdd] text-[#17492a]",
  refund_due: "bg-[#f7dcd8] text-[#6d1410]", cancelled: "bg-[#f7dcd8] text-[#6d1410]", payment_failed: "bg-[#f7dcd8] text-[#6d1410]", failed: "bg-[#f7dcd8] text-[#6d1410]",
  pending_payment: "bg-[#f8ebc4] text-[#574300]", refund_pending: "bg-[#f8ebc4] text-[#574300]", published: "bg-[#dfe5fb] text-[#1e2f8f]", sold_out: "bg-[#dfe5fb] text-[#1e2f8f]",
};
export function Tag({ value, labels }: { value: string; labels: Record<string, string> }) {
  return <span className={`inline-block whitespace-nowrap px-2 py-0.5 text-sm font-semibold ${tone[value] ?? "bg-paper text-ink"}`}>{labels[value] ?? value}</span>;
}

export function PageHead({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-4 pb-6"><h1 className="text-3xl font-bold leading-tight tracking-tight">{title}</h1>{children && <div className="flex flex-wrap gap-3">{children}</div>}</div>;
}
export function Panel({ title, children, note }: { title?: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="border border-line bg-white p-5 sm:p-6">
      {title && <h2 className="text-xl font-bold">{title}</h2>}
      {note && <p className="mt-1 max-w-[65ch] text-grey">{note}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}
export const Time = ({ iso }: { iso: string }) => <time dateTime={iso} className="whitespace-nowrap">{stamp(iso)}</time>;
