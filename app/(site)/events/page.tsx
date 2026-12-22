import type { Metadata } from "next";
import Link from "next/link";
import { Poster, ratioOf } from "@/components/poster";
import { clock, longDate, screeningNo, year } from "@/lib/format";
import { getEvents, isUpcoming } from "@/lib/queries";
import { filmLine, priceLine, statusLine } from "@/lib/status";
import { bandStyle } from "@/lib/theme";
import type { PublicEvent } from "@/lib/types";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Events",
  description: "Upcoming screenings from etc. etc., a little film club in Bengaluru. See what's on and save a seat.",
  alternates: { canonical: "/events" },
};

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...o }).format(new Date(iso));

export default async function Events() {
  const events = await getEvents();
  const upcoming = events.filter(isUpcoming);
  const past = events.filter((e) => !isUpcoming(e) && e.booking_state !== "cancelled").reverse();
  return (
    <>
      <h1 className="gutter display pb-8 pt-10 text-[clamp(4.5rem,17vw,15rem)]">What&rsquo;s on</h1>
      {upcoming.length === 0 && (
        <p className="gutter max-w-[40ch] pb-10 text-2xl">Nothing on the projector just yet. In the meantime, <Link className="link" href="/archive">have a look around</Link>.</p>
      )}
      <ol>{upcoming.map((e, i) => <li key={e.id}><Upcoming event={e} feature={upcoming.length === 1} flip={i % 2 === 1} first={i === 0} /></li>)}</ol>

      {past.length > 0 && (
        <section className="gutter pt-20" aria-labelledby="past">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-6">
            <h2 id="past" className="display text-6xl md:text-8xl">Already screened</h2>
            <Link href="/archive" className="link font-semibold">See them in the archive</Link>
          </div>
          <ul className="border-t-2 border-ink">
            {past.map((e) => (
              <li key={e.id} className="border-b border-line">
                <Link href={e.archive_slug ? `/archive/${e.archive_slug}` : `/events/${e.slug}`} className="group grid grid-cols-[3.2rem_1fr_auto] items-baseline gap-x-3 py-4 sm:grid-cols-[5rem_1fr_16rem_4rem]">
                  <span className="typed">{screeningNo(e.screening_number)}</span>
                  <span className="display text-3xl decoration-4 underline-offset-4 group-hover:underline sm:text-5xl">{e.film_title}</span>
                  <span className="typed hidden sm:block">{filmLine(e)}</span>
                  <span className="typed text-right">{year(e.starts_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Upcoming({ event: e, feature, flip, first }: { event: PublicEvent; feature: boolean; flip: boolean; first: boolean }) {
  const wide = ratioOf(e) > 1.1;
  return (
    <article style={bandStyle(e.background_color, e.accent_color)} className="gutter py-12 md:py-16">
      <Link href={`/events/${e.slug}`} className={`grid items-center gap-8 md:gap-14 ${wide || feature ? "md:grid-cols-2" : "md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"}`}>
        <div className={`lift ${flip ? "rotate-1 md:order-2" : "-rotate-1"} ${feature ? "" : "max-w-md md:max-w-none"}`}>
          <Poster event={e} sizes={feature ? "(min-width: 768px) 46vw, 92vw" : "(min-width: 768px) 36vw, 92vw"} priority={first} />
        </div>
        <div>
          <p className="flex items-end gap-4">
            <span className="display text-[clamp(6rem,17vw,14rem)] !leading-[0.74]">{part(e.starts_at, { day: "numeric" })}</span>
            <span className="text-xl font-bold leading-tight sm:text-2xl">{part(e.starts_at, { month: "long" })}<br />{part(e.starts_at, { weekday: "long" })}, {clock(e.starts_at)}</span>
          </p>
          <span className="sr-only">{longDate(e.starts_at)}</span>
          <h2 className="display mt-7 text-[clamp(2.8rem,6.5vw,6rem)]">{e.film_title}</h2>
          <p className="typed mt-3">Screening {screeningNo(e.screening_number)}. {filmLine(e)}</p>
          <p className="mt-5 text-lg font-semibold">{priceLine(e)}. {statusLine(e)}.</p>
          <span className="btn mt-6 !bg-accent !text-accent-ink">{e.booking_state === "open" ? "See it and book" : "See the screening"}</span>
        </div>
      </Link>
    </article>
  );
}
