import Image from "next/image";
import Link from "next/link";
import { Poster, ratioOf } from "@/components/poster";
import { PrintPile, type Print } from "@/components/print-pile";
import { Wordmark } from "@/components/wordmark";
import { excerpt, inkOn, longDate, clock, screeningNo } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";
import { getArchive, getEvents, getScrapbook, isUpcoming } from "@/lib/queries";
import { filmLine, priceLine, statusLine } from "@/lib/status";
import { bandStyle } from "@/lib/theme";

export const revalidate = 60;
export const metadata = { alternates: { canonical: "/" } };

// Loose, but the same every time, so nothing jumps when the page reloads.
const slots = [
  "col-span-7 md:col-span-5 -rotate-2",
  "col-span-5 md:col-span-3 rotate-3 mt-10 md:mt-24 -ml-4",
  "col-span-5 md:col-span-4 rotate-1 -mt-4 md:mt-4",
  "col-span-7 md:col-span-4 -rotate-1 mt-3 md:mt-2 md:ml-10",
  "col-span-7 md:col-span-3 rotate-2 -mt-6 md:mt-2",
  "col-span-5 md:col-span-4 -rotate-3 mt-6 md:-mt-14",
];

export default async function Home() {
  const [events, archive, scrapbook] = await Promise.all([getEvents(), getArchive(), getScrapbook()]);
  const upcoming = events.filter((e) => isUpcoming(e) && e.booking_state !== "cancelled");
  const next = upcoming[0];
  const later = upcoming.slice(1);
  const bySlug = new Map(archive.map((a) => [a.event_id, a]));

  const photos = scrapbook.filter((m) => m.event_id && bySlug.has(m.event_id));
  const print = (src: string, w: number, h: number, alt: string, slug: string, label: string): Print =>
    ({ src: mediaUrl(src), width: w, height: h, alt, href: `/archive/${slug}`, label });
  const pile = [...photos].sort((a, b) => Number(a.media_type !== "photo") - Number(b.media_type !== "photo")).slice(0, 3).map((m) => {
    const a = bySlug.get(m.event_id!)!;
    return print(m.storage_path!, m.width, m.height, m.alt_text, a.slug, `From ${screeningNo(a.event.screening_number)}, ${a.title}`);
  });
  archive.slice(0, 2).forEach((a, i) => {
    const e = a.event;
    if (e.poster_path) pile.splice(i * 2 + 1, 0, print(e.poster_path, e.poster_width!, e.poster_height!, e.poster_alt || `Poster for ${e.film_title}`, a.slug, `${screeningNo(e.screening_number)}, ${a.title}`));
  });

  return (
    <>
      <section className="gutter grid items-center gap-x-10 gap-y-10 pb-16 pt-8 lg:grid-cols-12 lg:pb-24 lg:pt-10">
        <div className="lg:col-span-7">
          <h1 className="[container-type:inline-size]">
            <span className="display block text-[32.6cqw]">Films are</span>
            <span className="wide mt-[0.02em] block text-[22.2cqw] leading-[0.9]">just the</span>
            <span className="display mt-[0.02em] block text-[28cqw]">beginning.</span>
          </h1>
          <p className="mt-11 max-w-[30ch] text-xl leading-snug sm:text-2xl">A little film club for everything that happens around the film.</p>
        </div>
        <div className="mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none"><PrintPile prints={pile} /></div>
      </section>

      {next ? (
        <section style={bandStyle(next.background_color, next.accent_color)} className="gutter py-14 md:py-20" aria-labelledby="next">
          <div className="grid items-center gap-10 md:grid-cols-12 md:gap-14">
            <Link href={`/events/${next.slug}`} className={`block ${ratioOf(next) > 1.1 ? "md:col-span-6" : "md:col-span-5"}`}>
              <div className="lift -rotate-1"><Poster event={next} sizes="(min-width: 768px) 42vw, 92vw" /></div>
            </Link>
            <div className={ratioOf(next) > 1.1 ? "md:col-span-6" : "md:col-span-7"}>
              <p className="typed text-lg">Next up, screening {screeningNo(next.screening_number)}{next.edition ? `. ${next.edition}` : ""}</p>
              <h2 id="next" className="display mt-3 text-[clamp(3.6rem,10vw,9rem)]"><Link href={`/events/${next.slug}`}>{next.film_title}</Link></h2>
              <p className="typed mt-3">{filmLine(next)}</p>
              <p className="mt-6 text-2xl font-bold leading-tight sm:text-3xl">{longDate(next.starts_at)}<br />{clock(next.starts_at)}</p>
              {next.summary && <p className="mt-5 max-w-[52ch] text-lg">{next.summary}</p>}
              <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
                <Link href={`/events/${next.slug}${next.booking_state === "open" ? "#rsvp" : ""}`} className="btn px-7 text-lg"
                  style={{ background: next.accent_color, color: inkOn(next.accent_color) }}>
                  {next.booking_state === "open" ? "Save me a seat" : "See the screening"}
                </Link>
                <p className="font-semibold">{priceLine(next)}. {statusLine(next)}.</p>
              </div>
            </div>
          </div>
          {later.length > 0 && (
            <ul className="mt-12 border-t-2 border-current pt-4">
              {later.map((e) => (
                <li key={e.id}><Link href={`/events/${e.slug}`} className="group flex flex-wrap items-baseline gap-x-4 py-2">
                  <span className="typed">Then {screeningNo(e.screening_number)}</span>
                  <span className="display text-3xl underline-offset-4 group-hover:underline sm:text-4xl">{e.film_title}</span>
                  <span className="typed">{longDate(e.starts_at)}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="gutter bg-ink py-20 text-card">
          <p className="display max-w-[14ch] text-[clamp(3rem,8vw,7rem)]">Nothing on the projector just yet.</p>
          <p className="mt-6 text-xl">In the meantime, <Link className="link" href="/archive">have a look around</Link>.</p>
        </section>
      )}

      {archive.length > 0 && (
        <section className="gutter pt-20 md:pt-28" aria-labelledby="recent">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="recent" className="display text-6xl md:text-8xl">Already screened</h2>
            <Link href="/archive" className="link font-semibold">All of them</Link>
          </div>
          <ul className="mt-10 flex flex-wrap items-end gap-x-6 gap-y-10 md:flex-nowrap md:gap-x-10">
            {archive.slice(0, 4).map((a, i) => (
              <li key={a.id} className={`reveal min-w-[38%] md:min-w-0 ${i % 2 ? "md:mb-16" : ""}`} style={{ flex: `${ratioOf(a.event)} 1 0` }}>
                <Link href={`/archive/${a.slug}`} className="block">
                  <div className="lift"><Poster event={a.event} sizes="(min-width: 768px) 30vw, 60vw" /></div>
                  <p className="mt-3 font-bold leading-tight"><span className="typed font-normal">{screeningNo(a.event.screening_number)}</span> {a.title}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {photos.length > 2 && (
        <section className="gutter overflow-x-clip pt-24 md:pt-32" aria-labelledby="scrapbook">
          <h2 id="scrapbook" className="display text-6xl md:text-8xl">From the scrapbook</h2>
          <ul className="mt-10 grid grid-cols-12 items-start gap-4 md:gap-6">
            {photos.slice(0, 6).map((m, i) => {
              const a = bySlug.get(m.event_id!)!;
              return (
                <li key={m.id} className={slots[i]}>
                  <Link href={`/archive/${a.slug}`} className="reveal block" title={a.title}>
                    <div className="print lift">
                      <Image src={mediaUrl(m.storage_path!)} width={m.width} height={m.height} alt={m.alt_text} sizes="(min-width: 768px) 38vw, 56vw" className="h-auto w-full" />
                      <p className="typed pt-2 text-[0.82rem] leading-tight">{screeningNo(a.event.screening_number)}, {excerpt(m.caption || a.title, 60)}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="gutter grid gap-8 pt-24 md:grid-cols-12 md:pt-32">
        <p className="text-[clamp(1.6rem,3.6vw,3rem)] font-semibold leading-[1.18] tracking-tight md:col-span-10 lg:col-span-9">
          <Wordmark /> is a little film club built around the idea that watching a film can be just the beginning of an evening. Then come the food, the drinks, the games and the long conversations.
        </p>
        <p className="md:col-span-10"><Link href="/about" className="btn btn-quiet">More about us</Link></p>
      </section>
    </>
  );
}
