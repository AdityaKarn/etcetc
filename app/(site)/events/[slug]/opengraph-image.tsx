import { clock, longDate, screeningNo } from "@/lib/format";
import { ogCard, ogSize } from "@/lib/og";
import { getEvent } from "@/lib/queries";

export const size = ogSize;
export const contentType = "image/jpeg";
export const alt = "Poster, title and date of the screening";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const e = await getEvent((await params).slug);
  if (!e) return new Response("Not found", { status: 404 });
  return ogCard({
    title: e.film_title, line: `Screening ${screeningNo(e.screening_number)}. ${longDate(e.starts_at)}, ${clock(e.starts_at)}`,
    background: e.background_color ?? "#1b1a18",
    poster: e.poster_path ? { path: e.poster_path, width: e.poster_width!, height: e.poster_height! } : null,
  });
}
