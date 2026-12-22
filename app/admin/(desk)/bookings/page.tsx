import Link from "next/link";
import { bookingLabel, PageHead, paymentLabel, Tag, Time } from "@/components/admin/ui";
import { BOOKING_PAGE, listBookings, listEvents, type BookingFilters } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth";
import { rupees, screeningNo } from "@/lib/format";

export const metadata = { title: "Bookings" };

export default async function Bookings({ searchParams }: PageProps<"/admin/bookings">) {
  await requireAdmin();
  const sp = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as BookingFilters & { page?: string };
  const events = await listEvents();
  const f: BookingFilters = {
    q: sp.q, flag: sp.flag, event: events.find((e) => e.id === sp.event)?.id,
    status: sp.status && sp.status in bookingLabel ? sp.status : undefined, payment: sp.payment && sp.payment in paymentLabel ? sp.payment : undefined,
  };
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listBookings(f, (page - 1) * BOOKING_PAGE);
  const query = (extra: Record<string, string> = {}) => new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Record<string, string>, ...extra }).toString();
  return (
    <>
      <PageHead title="Bookings"><a className="btn btn-quiet" href={`/admin/bookings/export?${query()}`} download>Download as CSV</a></PageHead>
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <label className="min-w-56 flex-1"><span className="text-sm font-semibold">Name, email, phone or reference</span><input type="search" name="q" defaultValue={f.q} className="field mt-1" /></label>
        <label><span className="block text-sm font-semibold">Screening</span><select name="event" defaultValue={f.event ?? ""} className="field mt-1"><option value="">All</option>{events.map((e) => <option key={e.id} value={e.id}>{screeningNo(e.screening_number)} {e.film_title}</option>)}</select></label>
        <label><span className="block text-sm font-semibold">Booking</span><select name="status" defaultValue={f.status ?? ""} className="field mt-1"><option value="">Any</option>{Object.entries(bookingLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label><span className="block text-sm font-semibold">Payment</span><select name="payment" defaultValue={f.payment ?? ""} className="field mt-1"><option value="">Any</option>{Object.entries(paymentLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="flag" value="1" defaultChecked={!!f.flag} className="size-5" />Needs follow-up</label>
        <button className="btn">Show</button>
      </form>
      <p className="mb-3 text-grey">{total} {total === 1 ? "booking" : "bookings"}</p>
      <div className="overflow-x-auto border border-line bg-white">
        <table className="w-full min-w-[68rem] text-left text-[0.95rem]">
          <thead className="bg-paper text-sm"><tr>{["Reference", "Name", "Email", "Phone", "Screening", "Seats", "Booking", "Payment", "Amount", "Booked at"].map((h) => <th key={h} className={`px-3 py-2.5 font-semibold ${["Seats", "Amount"].includes(h) ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="tabular-nums">
            {rows.map((b) => (
              <tr key={b.id} className={`border-t border-line ${b.needs_attention ? "bg-[#fdf3f1]" : ""}`}>
                <td className="whitespace-nowrap px-3 py-2.5"><Link className="link font-semibold" href={`/admin/bookings/${b.id}`}>{b.booking_reference ?? "Open"}</Link></td>
                <td className="px-3">{b.attendee_name}</td><td className="px-3">{b.attendee_email}</td><td className="whitespace-nowrap px-3">{b.attendee_phone}</td>
                <td className="px-3">{screeningNo(b.event.screening_number)}</td><td className="px-3 text-right">{b.seats}</td>
                <td className="px-3"><Tag value={b.booking_status} labels={bookingLabel} /></td><td className="px-3"><Tag value={b.payment_status} labels={paymentLabel} /></td>
                <td className="px-3 text-right">{rupees(b.amount)}</td><td className="px-3"><Time iso={b.created_at} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={10} className="px-3 py-8 text-grey">Nothing matches.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > BOOKING_PAGE && (
        <p className="mt-4 flex gap-5">{page > 1 && <Link className="link" href={`?${query({ page: String(page - 1) })}`}>Newer</Link>}<span>Page {page} of {Math.ceil(total / BOOKING_PAGE)}</span>{page * BOOKING_PAGE < total && <Link className="link" href={`?${query({ page: String(page + 1) })}`}>Older</Link>}</p>
      )}
    </>
  );
}
