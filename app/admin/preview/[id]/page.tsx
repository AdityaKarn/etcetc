import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveEntry } from "@/components/archive-entry";
import { archiveBlocks, eventMedia, oneArchive, oneEvent } from "@/lib/admin/queries";
import { requireStaff } from "@/lib/auth";
import type { PublicEvent } from "@/lib/types";

export const metadata = { title: "Preview" };
export default async function Preview({ params }: PageProps<"/admin/preview/[id]">) {
  await requireStaff();
  const a = await oneArchive((await params).id).catch(() => null);
  if (!a) notFound();
  const [e, blocks, media] = await Promise.all([oneEvent(a.event_id), archiveBlocks(a.id), eventMedia(a.event_id)]);
  if (!e) notFound();
  const event = { ...e, poster_path: e.poster?.storage_path ?? null, poster_width: e.poster?.width ?? null, poster_height: e.poster?.height ?? null, poster_alt: e.poster?.alt_text ?? null, archive_slug: a.slug, seats_left: 0, booking_state: "past" } satisfies PublicEvent & Record<string, unknown>;
  return (
    <div className="grain min-h-dvh pb-20">
      <p className="gutter sticky top-0 z-40 flex justify-between gap-4 bg-ink py-2 text-card"><span>Preview. {a.published ? "This is live." : "Not published yet."}</span><Link className="link" href={`/admin/archive/${a.id}`}>Back to editing</Link></p>
      <main><ArchiveEntry archive={a} event={event} blocks={blocks} media={media.filter((m) => m.consent === "given" || m.consent === "not_needed")} /></main>
    </div>
  );
}
