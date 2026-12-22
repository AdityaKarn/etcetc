import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlockEditor } from "@/components/admin/block-editor";
import { EventForm } from "@/components/admin/event-form";
import { ActionButton } from "@/components/admin/forms";
import { eventLabel, PageHead, Panel, Tag } from "@/components/admin/ui";
import { Uploader } from "@/components/admin/uploader";
import { deleteEvent, refundEvent, saveEventBlocks, setEventStatus } from "@/lib/admin/event-actions";
import { eventCounts, eventMedia, listArchives, oneEvent } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/auth";
import { screeningNo } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";
import type { EventStatus } from "@/lib/types";

export const metadata = { title: "Edit screening" };
export const maxDuration = 60;

const moves: Record<EventStatus, [EventStatus, string][]> = {
  draft: [["published", "Publish"], ["booking_open", "Publish and open booking"]],
  published: [["booking_open", "Open booking"], ["draft", "Unpublish"]],
  booking_open: [["booking_closed", "Close booking"], ["sold_out", "Mark as sold out"], ["draft", "Unpublish"]],
  sold_out: [["booking_open", "Open booking again"], ["booking_closed", "Close booking"]],
  booking_closed: [["booking_open", "Open booking again"], ["draft", "Unpublish"]],
  completed: [], cancelled: [],
};

export default async function EditEvent({ params, searchParams }: PageProps<"/admin/events/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const e = await oneEvent(id).catch(() => null);
  if (!e) notFound();
  const [counts, media, archives] = await Promise.all([eventCounts(), eventMedia(id), listArchives()]);
  const c = counts.get(id);
  const archive = archives.find((a) => a.event_id === id);
  const isNew = (await searchParams).new;
  const live = !["completed", "cancelled"].includes(e.status);
  return (
    <>
      <PageHead title={<>{screeningNo(e.screening_number)} {e.film_title}</>}>
        <Link className="btn btn-quiet" href={`/admin/bookings?event=${id}`}>Bookings</Link>
        {e.status !== "draft" && <Link className="btn btn-quiet" href={`/events/${e.slug}`} target="_blank">See its page</Link>}
      </PageHead>
      <div className="space-y-6">
        {isNew && e.status === "draft" && <p className="border-l-4 border-[#23713f] bg-[#e1f0e4] px-4 py-3">Saved as a draft. Add the poster, then publish when you&rsquo;re ready.</p>}
        <Panel title="Status">
          <p className="flex flex-wrap items-center gap-x-5 gap-y-2"><Tag value={e.status} labels={eventLabel} />
            <span className="tabular-nums"><strong>{c?.confirmed ?? 0}</strong> confirmed, <strong>{c?.held ?? 0}</strong> being paid for, <strong>{Math.max(0, e.capacity - (c?.confirmed ?? 0) - (c?.held ?? 0))}</strong> of {e.capacity} left</span></p>
          <div className="mt-4 flex flex-wrap gap-3">
            {moves[e.status].map(([to, label], i) => (
              <ActionButton key={to} quiet={i > 0} action={setEventStatus.bind(null, id, to)}
                confirm={to === "draft" && (c?.confirmed ?? 0) > 0 ? `${c!.confirmed} seats are already booked. Unpublishing hides the page but keeps those bookings. Go ahead?` : undefined}>{label}</ActionButton>
            ))}
            {live && e.status !== "draft" && <ActionButton action={setEventStatus.bind(null, id, "completed")} confirm="Mark this screening as completed? Booking ends, and a draft archive entry is made with its poster and details.">Mark as completed</ActionButton>}
            {live && e.status !== "draft" && <ActionButton danger action={setEventStatus.bind(null, id, "cancelled")}
              confirm={`Cancel this screening for good? ${c?.confirmed ? `All ${c.confirmed} booked seats will be cancelled, and those guests emailed that a refund is coming.` : "Nobody has booked yet."}`}>Cancel the screening</ActionButton>}
            {archive && <Link className="btn" href={`/admin/archive/${archive.id}`}>Open its archive entry</Link>}
            {e.status === "draft" && <ActionButton danger action={deleteEvent.bind(null, id)} confirm="Delete this draft? This can't be undone.">Delete draft</ActionButton>}
          </div>
          {(c?.refunds_due ?? 0) > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <p className="grow">{c!.refunds_due} {c!.refunds_due === 1 ? "refund is" : "refunds are"} due.</p>
              <ActionButton quiet={false} action={refundEvent.bind(null, id)} confirm={`Send ${c!.refunds_due} full ${c!.refunds_due === 1 ? "refund" : "refunds"} through Razorpay now? This can't be undone.`}>Refund everyone</ActionButton>
            </div>
          )}
        </Panel>
        <Panel title="Poster" note="Shown whole, in its own proportions. Use the largest version you have.">
          <div className="flex flex-wrap items-end gap-6">
            {e.poster?.storage_path && <Image src={mediaUrl(e.poster.storage_path)} width={e.poster.width} height={e.poster.height} alt={e.poster.alt_text} sizes="240px" className="max-h-72 w-auto shadow-print" />}
            <Uploader eventId={id} type="poster" multiple={false} label={e.poster ? "Replace the poster" : "Upload the poster"} />
          </div>
          {e.poster && !e.poster.alt_text && <p className="mt-3 text-grey">Describe the poster for people who can&rsquo;t see it, in the <Link className="link" href={`/admin/media?event=${id}`}>media library</Link>.</p>}
        </Panel>
        <Panel title="Details"><EventForm key={e.id} event={e} /></Panel>
        <Panel title="More on the page" note="Optional. Add pictures, a menu, a quote or a trailer below the description.">
          <BlockEditor initial={e.blocks} media={media} eventId={id} uploadType="event_image" save={saveEventBlocks.bind(null, id)} />
        </Panel>
      </div>
    </>
  );
}
