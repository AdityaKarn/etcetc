import Image from "next/image";
import Link from "next/link";
import { eventLabel, PageHead, Tag } from "@/components/admin/ui";
import { eventCounts, listEvents } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth";
import { clock, rupees, screeningNo, shortDate, year } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";

export const metadata = { title: "Screenings" };
export default async function Events() {
  await requireAdmin();
  const [events, counts] = await Promise.all([listEvents(), eventCounts()]);
  return (
    <>
      <PageHead title="Screenings"><Link className="btn" href="/admin/events/new">New screening</Link></PageHead>
      <ul className="divide-y divide-line border border-line bg-white">
        {events.map((e) => (
          <li key={e.id}>
            <Link href={`/admin/events/${e.id}`} className="grid grid-cols-[3.5rem_1fr] items-center gap-x-4 gap-y-1 p-3 hover:bg-paper/50 sm:grid-cols-[3.5rem_1fr_auto_9rem] sm:px-4">
              <span className="row-span-2 grid h-16 place-items-center sm:row-span-1">
                {e.poster?.storage_path ? <Image src={mediaUrl(e.poster.storage_path)} width={e.poster.width} height={e.poster.height} alt="" sizes="64px" className="max-h-16 w-auto" /> : <span className="grid size-14 place-items-center bg-paper text-center text-xs text-grey">No poster</span>}
              </span>
              <span><strong>{screeningNo(e.screening_number)} {e.film_title}</strong><span className="block text-grey">{shortDate(e.starts_at)} {year(e.starts_at)}, {clock(e.starts_at)}. {rupees(e.ticket_price)}</span></span>
              <Tag value={e.status} labels={eventLabel} />
              <span className="hidden text-right tabular-nums sm:block">{counts.get(e.id)?.confirmed ?? 0} of {e.capacity} booked</span>
            </Link>
          </li>
        ))}
        {events.length === 0 && <li className="p-6">No screenings yet. Add the first one.</li>}
      </ul>
    </>
  );
}
