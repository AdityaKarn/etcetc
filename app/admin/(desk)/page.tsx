import Link from "next/link";
import { bookingLabel, eventLabel, PageHead, Panel, Tag, Time } from "@/components/admin/ui";
import { eventCounts, listArchives, listBookings, listEvents } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth";
import { canTakeBookings } from "@/lib/env";
import { clock, screeningNo, shortDate } from "@/lib/format";

export const metadata = { title: "Overview" };
export default async function Overview() {
  const staff = await requireAdmin();
  const [events, counts, recent, flagged, archives] = await Promise.all([
    listEvents(), eventCounts(), listBookings({}, 0, 8), listBookings({ flag: "1" }, 0, 20), listArchives(),
  ]);
  const upcoming = events.filter((e) => !["completed", "cancelled"].includes(e.status)).reverse();
  const waiting = archives.filter((a) => !a.published);
  const pending = [...counts.values()].reduce((n, c) => n + c.pending, 0);
  return (
    <>
      <PageHead title={`Hello, ${staff.name}`}><Link className="btn" href="/admin/events/new">New screening</Link></PageHead>
      <div className="space-y-6">
        {!canTakeBookings && <p className="border-l-4 border-[#b98900] bg-[#f8ebc4] px-4 py-3">Online booking is switched off. Visitors see a &ldquo;write to us&rdquo; note instead of the pay button until the payment keys are in and BOOKINGS_ENABLED is true.</p>}
        {flagged.rows.length > 0 && (
          <Panel title={`Needs you (${flagged.total})`}>
            <ul className="divide-y divide-line">
              {flagged.rows.map((b) => (
                <li key={b.id}><Link href={`/admin/bookings/${b.id}`} className="flex flex-wrap justify-between gap-x-6 py-2.5 hover:underline"><strong>{b.attendee_name}, {screeningNo(b.event.screening_number)}</strong><span>{b.attention_reason}</span></Link></li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="Upcoming screenings">
          {upcoming.length === 0 ? <p>Nothing planned. <Link className="link" href="/admin/events/new">Add a screening</Link>.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-left">
              <thead className="text-sm text-grey"><tr><th className="py-2 pr-4 font-semibold">Screening</th><th className="pr-4 font-semibold">When</th><th className="pr-4 font-semibold">Status</th><th className="pr-4 text-right font-semibold">Confirmed</th><th className="pr-4 text-right font-semibold">Being paid for</th><th className="text-right font-semibold">Seats left</th></tr></thead>
              <tbody className="tabular-nums">{upcoming.map((e) => {
                const c = counts.get(e.id);
                return (
                  <tr key={e.id} className="border-t border-line">
                    <td className="py-3 pr-4"><Link className="link font-semibold" href={`/admin/events/${e.id}`}>{screeningNo(e.screening_number)} {e.film_title}</Link></td>
                    <td className="whitespace-nowrap pr-4">{shortDate(e.starts_at)}, {clock(e.starts_at)}</td>
                    <td className="pr-4"><Tag value={e.status} labels={eventLabel} /></td>
                    <td className="pr-4 text-right">{c?.confirmed ?? 0}</td><td className="pr-4 text-right">{c?.held ?? 0}</td>
                    <td className="text-right text-lg font-bold">{Math.max(0, e.capacity - (c?.confirmed ?? 0) - (c?.held ?? 0))} <span className="text-sm font-normal text-grey">of {e.capacity}</span></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </Panel>
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <Panel title="Recent bookings" note={pending ? `${pending} ${pending === 1 ? "person is" : "people are"} at the payment step right now.` : undefined}>
            {recent.rows.length === 0 ? <p>No bookings yet.</p> : (
              <ul className="divide-y divide-line">
                {recent.rows.map((b) => (
                  <li key={b.id}><Link href={`/admin/bookings/${b.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-2.5 hover:underline">
                    <span><strong>{b.attendee_name}</strong>, {b.seats} for {screeningNo(b.event.screening_number)}<span className="block text-sm text-grey"><Time iso={b.created_at} /></span></span>
                    <Tag value={b.booking_status} labels={bookingLabel} /></Link></li>
                ))}
              </ul>
            )}
            <p className="mt-4"><Link className="link" href="/admin/bookings">All bookings</Link></p>
          </Panel>
          <Panel title="Waiting to be archived">
            {waiting.length === 0 ? <p>All caught up.</p> : <ul className="divide-y divide-line">{waiting.map((a) => <li key={a.id}><Link className="block py-2.5 font-semibold hover:underline" href={`/admin/archive/${a.id}`}>{screeningNo(a.event.screening_number)} {a.title}</Link></li>)}</ul>}
          </Panel>
        </div>
      </div>
    </>
  );
}
