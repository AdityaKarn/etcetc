import { plainDate, screeningNo } from "@/lib/format";
import { ogCard, ogSize } from "@/lib/og";
import { getArchiveEntry } from "@/lib/queries";

export const size = ogSize;
export const contentType = "image/jpeg";
export const alt = "Poster and title from the archive";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const a = await getArchiveEntry((await params).slug);
  if (!a) return new Response("Not found", { status: 404 });
  const e = a.event;
  return ogCard({
    title: a.title, line: `From the archive. Screening ${screeningNo(e.screening_number)}, ${plainDate(a.screening_date)}`,
    background: e.background_color ?? "#1b1a18",
    poster: e.poster_path ? { path: e.poster_path, width: e.poster_width!, height: e.poster_height! } : null,
  });
}
