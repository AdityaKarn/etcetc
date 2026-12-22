import { MediaCard } from "@/components/admin/media-card";
import { PageHead, Panel } from "@/components/admin/ui";
import { Uploader } from "@/components/admin/uploader";
import { listEvents, listMedia } from "@/lib/admin/queries";
import { requireStaff } from "@/lib/auth";
import { screeningNo } from "@/lib/format";
import type { Consent } from "@/lib/types";

export const metadata = { title: "Media" };
export const maxDuration = 60;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function MediaLibrary({ searchParams }: PageProps<"/admin/media">) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const events = await listEvents();
  const event = events.find((e) => e.id === one(sp.event));
  const consent = (["not_needed", "given", "pending", "withdrawn"] as Consent[]).find((c) => c === one(sp.consent));
  const media = await listMedia({ event: event?.id, consent });
  const name = new Map(events.map((e) => [e.id, `${screeningNo(e.screening_number)} ${e.film_title}`]));
  return (
    <>
      <PageHead title="Media" />
      <form className="mb-6 flex flex-wrap items-end gap-3">
        <label className="block min-w-60"><span className="text-sm font-semibold">Screening</span><select name="event" defaultValue={event?.id ?? ""} className="field mt-1"><option value="">All of them</option>{events.map((e) => <option key={e.id} value={e.id}>{name.get(e.id)}</option>)}</select></label>
        <label className="block"><span className="text-sm font-semibold">Permission</span><select name="consent" defaultValue={consent ?? ""} className="field mt-1"><option value="">Any</option><option value="pending">Still asking</option><option value="given">Said yes</option><option value="not_needed">Not needed</option><option value="withdrawn">Taken down</option></select></label>
        <button className="btn">Show</button>
      </form>
      {event ? (
        <div className="mb-6"><Panel title={`Add to ${name.get(event.id)}`}>
          <div className="grid gap-6 md:grid-cols-2"><Uploader eventId={event.id} type="photo" label="Upload photos" /><Uploader eventId={event.id} type="ephemera" label="Upload printed things" /></div>
        </Panel></div>
      ) : <p className="mb-6 text-grey">Pick a screening to upload pictures to it.</p>}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {media.map((m) => <MediaCard key={m.id} media={m} screening={name.get(m.event_id ?? "") ?? ""} canPickPoster={staff.role === "admin"} />)}
      </ul>
      {media.length === 0 && <p>No pictures match.</p>}
      {media.length === 300 && <p className="mt-6 text-grey">Showing the newest 300. Pick a screening to see the rest.</p>}
    </>
  );
}
