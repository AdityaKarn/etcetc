import type { Metadata } from "next";
import { ArchiveWall, type WallEntry } from "@/components/archive-wall";
import { screeningNo } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";
import { getArchive, getScrapbook } from "@/lib/queries";
import { filmLine } from "@/lib/status";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Archive",
  description: "Every etc. etc. screening so far: the posters, photographs, menus, scores and stories.",
  alternates: { canonical: "/archive" },
};

export default async function ArchivePage() {
  const [archive, media] = await Promise.all([getArchive(), getScrapbook()]);
  const entries: WallEntry[] = archive.map((a) => {
    const bits = media.filter((m) => m.event_id === a.event_id).slice(0, 2);
    const e = a.event;
    return {
      slug: a.slug, title: a.title, film: filmLine(e), number: e.screening_number, code: screeningNo(e.screening_number),
      year: a.screening_date.slice(0, 4), edition: e.edition, accent: e.accent_color, closing: a.closing_note, event: e,
      bits: bits.map((m) => ({ id: m.id, src: mediaUrl(m.storage_path!), width: m.width, height: m.height, alt: m.alt_text })),
    };
  });
  return (
    <>
      <div className="gutter grid items-end gap-6 pb-6 pt-10 md:grid-cols-[1fr_22rem]">
        <h1 className="display text-[clamp(4.5rem,17vw,15rem)]">The archive</h1>
        <p className="text-lg leading-snug md:pb-4">Everything we&rsquo;ve kept from every screening. Posters, photographs, menus, scores, and things people left behind.</p>
      </div>
      <ArchiveWall entries={entries} />
    </>
  );
}
