import Link from "next/link";
import { notFound } from "next/navigation";
import { BlockEditor } from "@/components/admin/block-editor";
import { ActionButton, ActionForm, Submit } from "@/components/admin/forms";
import { PageHead, Panel } from "@/components/admin/ui";
import { Uploader } from "@/components/admin/uploader";
import { publishArchive, saveArchive, saveArchiveBlocks } from "@/lib/admin/archive-actions";
import { archiveBlocks, eventMedia, oneArchive, oneEvent } from "@/lib/admin/queries";
import { requireStaff } from "@/lib/auth";
import { screeningNo } from "@/lib/format";

export const metadata = { title: "Archive entry" };
export const maxDuration = 60;

export default async function EditArchive({ params }: PageProps<"/admin/archive/[id]">) {
  await requireStaff();
  const { id } = await params;
  const a = await oneArchive(id).catch(() => null);
  if (!a) notFound();
  const [event, blocks, media] = await Promise.all([oneEvent(a.event_id), archiveBlocks(id), eventMedia(a.event_id)]);
  const uncleared = media.filter((m) => m.consent === "pending").length;
  return (
    <>
      <PageHead title={<>{screeningNo(event!.screening_number)} {a.title}</>}>
        <Link className="btn btn-quiet" href={`/admin/preview/${id}`} target="_blank">Preview</Link>
        {a.published && <Link className="btn btn-quiet" href={`/archive/${a.slug}`} target="_blank">See it live</Link>}
      </PageHead>
      <div className="space-y-6">
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            <p className="grow">{a.published ? "This entry is in the public archive. Changes show as soon as you save them." : "Only you can see this. Preview shows your last saved version."}</p>
            {a.published ? <ActionButton action={publishArchive.bind(null, id, false)}>Unpublish</ActionButton> : <ActionButton quiet={false} action={publishArchive.bind(null, id, true)}>Publish to the archive</ActionButton>}
          </div>
          {uncleared > 0 && <p className="mt-4 bg-[#f8ebc4] px-3 py-2 text-[#574300]">{uncleared} {uncleared === 1 ? "picture is" : "pictures are"} waiting on permission and won&rsquo;t show publicly. <Link className="link" href={`/admin/media?event=${a.event_id}&consent=pending`}>Sort them out</Link></p>}
        </Panel>
        <Panel title="Words">
          <ActionForm action={saveArchive.bind(null, id)} className="space-y-4">
            <label className="block"><span className="font-semibold">Title</span><input className="field mt-1" name="title" required maxLength={200} defaultValue={a.title} /></label>
            <label className="block"><span className="font-semibold">Introduction</span><textarea className="field mt-1" name="introduction" rows={3} maxLength={600} defaultValue={a.introduction ?? ""} /></label>
            <label className="block"><span className="font-semibold">Closing line</span><span className="block text-sm text-grey">The last thing people read. Something like &ldquo;11 people showed up. Nobody left hungry. A good evening.&rdquo;</span><input className="field mt-1" name="closing_note" maxLength={300} defaultValue={a.closing_note ?? ""} /></label>
            <Submit>Save the words</Submit>
          </ActionForm>
        </Panel>
        <Panel title="Scrapbook" note="Add pieces, open one to edit it, and drag or use the arrows to reorder.">
          <BlockEditor initial={blocks} media={media} eventId={a.event_id} uploadType="photo" save={saveArchiveBlocks.bind(null, id)} />
        </Panel>
        <Panel title="Printed things" note="Scans of tickets, menus, scorecards, drawings. A PNG with a transparent background keeps its cut-out shape.">
          <Uploader eventId={a.event_id} type="ephemera" label="Upload printed things" />
          <p className="mt-3 text-sm text-grey">Reload this page to use them in the scrapbook. Captions and descriptions live in the <Link className="link" href={`/admin/media?event=${a.event_id}`}>media library</Link>.</p>
        </Panel>
      </div>
    </>
  );
}
