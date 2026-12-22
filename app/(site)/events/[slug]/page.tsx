import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Blocks } from "@/components/blocks";
import { Poster, ratioOf } from "@/components/poster";
import { RichText } from "@/components/rich-text";
import { Rsvp } from "@/components/rsvp";
import { canTakeBookings, env } from "@/lib/env";
import { clock, excerpt, longDate, rupees, screeningNo } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";
import { getEvent, getEventMedia } from "@/lib/queries";
import { site } from "@/lib/site";
import { filmLine, statusLine } from "@/lib/status";
import { bandStyle } from "@/lib/theme";
import type { PublicEvent } from "@/lib/types";

export const revalidate = 60;
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: PageProps<"/events/[slug]">): Promise<Metadata> {
  const e = await getEvent((await params).slug);
  if (!e) return {};
  const title = `${e.film_title}, screening ${screeningNo(e.screening_number)}`;
  const description = excerpt(`${longDate(e.starts_at)}, ${clock(e.starts_at)}. ${e.summary ?? e.description ?? site.tagline}`);
  return {
    title, description,
    alternates: { canonical: e.archive_slug ? `/archive/${e.archive_slug}` : `/events/${e.slug}` },
    openGraph: { title, description, url: `/events/${e.slug}` },
    robots: e.booking_state === "cancelled" ? { index: false } : undefined,
  };
}

export default async function EventPage({ params }: PageProps<"/events/[slug]">) {
  const e = await getEvent((await params).slug);
  if (!e) notFound();
  const media = await getEventMedia(e.id);
  const inBlocks = JSON.stringify(e.blocks);
  const extra = media.filter((m) => m.media_type === "event_image" && !inBlocks.includes(m.id));
  const blocks = extra.length
    ? [...e.blocks, { type: "gallery" as const, content: { mediaIds: extra.map((m) => m.id) } }]
    : e.blocks;
  const bookable = e.booking_state === "open";
  const venue = [e.venue_name, e.venue_address].filter(Boolean).join(", ");
  const facts: [string, React.ReactNode][] = [
    ["When", <>{longDate(e.starts_at)}<br />{clock(e.starts_at)}</>],
    ["Where", venue || <>{e.venue_area ?? "Bengaluru"}{e.venue_visibility === "after_booking" && <span className="block text-base font-normal">You get the full address once you&rsquo;ve booked.</span>}</>],
    ["How much", `${rupees(e.ticket_price)} a seat`],
    ["Room", statusLine(e)],
  ];
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(e) }} />
      <header style={bandStyle(e.background_color, e.accent_color)} className="gutter mt-5 py-10 md:py-16">
        <div className={`grid items-center gap-10 md:gap-14 ${ratioOf(e) > 1.1 ? "lg:grid-cols-[3fr_2fr]" : "md:grid-cols-[2fr_3fr]"}`}>
          <Poster event={e} sizes="(min-width: 768px) 45vw, 92vw" priority />
          <div>
            <p className="typed text-lg">Screening {screeningNo(e.screening_number)}{e.edition ? `. ${e.edition}` : ""}</p>
            <h1 className="display mt-3 text-[clamp(3.8rem,10.5vw,10rem)]">{e.film_title}</h1>
            <p className="typed mt-4 text-lg">{filmLine(e)}</p>
            {e.summary && <p className="mt-6 max-w-[44ch] text-xl leading-snug sm:text-2xl">{e.summary}</p>}
            {bookable && <a href="#rsvp" className="btn mt-8 !bg-accent px-7 text-lg !text-accent-ink">Save me a seat</a>}
          </div>
        </div>
      </header>

      <div className="gutter grid gap-14 pt-14 lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-20 lg:pt-20">
        <div>
          <dl className="grid gap-x-10 gap-y-6 border-y-2 border-ink py-6 sm:grid-cols-2">
            {facts.map(([k, v]) => (
              <div key={k}><dt className="typed text-grey">{k}</dt><dd className="mt-0.5 text-xl font-bold leading-snug">{v}</dd></div>
            ))}
          </dl>
          {e.description && <RichText text={e.description} className="mt-10 max-w-[62ch] text-lg [&>p:first-child]:text-[1.65rem] [&>p:first-child]:leading-snug" />}
        </div>
        <aside id="rsvp" className="scroll-mt-6 lg:sticky lg:top-6 lg:self-start">
          {bookable ? (
            <Rsvp event={{ slug: e.slug, title: e.film_title, price: e.ticket_price, max: Math.min(e.max_seats_per_booking, e.seats_left), accent: e.accent_color }}
              live={canTakeBookings} holdMinutes={env.holdMinutes} email={site.email} />
          ) : <NotBookable event={e} />}
        </aside>
      </div>

      {blocks.length > 0 && <div className="gutter pt-20 md:pt-28"><Blocks blocks={blocks} media={media} event={e} /></div>}
    </article>
  );
}

function NotBookable({ event: e }: { event: PublicEvent }) {
  const note: Partial<Record<PublicEvent["booking_state"], string>> = {
    announced: "We'll open booking here soon. Follow along on Instagram and you'll know first.",
    opens_soon: "Set a reminder. It's a small room.",
    all_held: "Every remaining seat is in someone's checkout. Some may come back in the next few minutes, so check again.",
    sold_out: "Plans change, though. Write to us and we'll tell you if a seat opens up.",
    closed: "Still keen? Write to us, there may be room.",
    cancelled: "This one isn't happening. If you had booked, we've written to you and your money is on its way back.",
    past: "This evening has been and gone.",
  };
  return (
    <div className="ticket p-7 [--tear:0px]">
      <p className="display text-5xl">{statusLine(e)}</p>
      <p className="mt-4">{note[e.booking_state]}</p>
      <p className="mt-5">
        {e.archive_slug ? <Link className="btn" href={`/archive/${e.archive_slug}`}>See what happened</Link>
          : e.booking_state === "announced" || e.booking_state === "opens_soon" ? <a className="btn" href={site.instagram} target="_blank" rel="noopener">Instagram</a>
          : e.booking_state === "past" ? <Link className="btn" href="/archive">Browse the archive</Link>
          : <a className="btn" href={`mailto:${site.email}?subject=${encodeURIComponent(e.film_title)}`}>Write to us</a>}
      </p>
    </div>
  );
}

function jsonLd(e: PublicEvent) {
  const open = e.booking_state === "open";
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ScreeningEvent",
    name: `${e.film_title} at etc. etc.`,
    description: excerpt(e.summary ?? e.description, 300),
    startDate: `${e.event_date}T${e.start_time}+05:30`,
    eventStatus: `https://schema.org/${e.booking_state === "cancelled" ? "EventCancelled" : "EventScheduled"}`,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    url: `${site.url}/events/${e.slug}`,
    image: e.poster_path ? [mediaUrl(e.poster_path)] : undefined,
    location: {
      "@type": "Place", name: e.venue_name ?? e.venue_area ?? "Bengaluru",
      address: { "@type": "PostalAddress", streetAddress: e.venue_address ?? undefined, addressLocality: "Bengaluru", addressCountry: "IN" },
    },
    organizer: { "@type": "Organization", name: site.name, url: site.url },
    workPresented: { "@type": "Movie", name: e.film_title, dateCreated: e.film_year ? String(e.film_year) : undefined, director: e.film_director ? { "@type": "Person", name: e.film_director } : undefined },
    offers: e.booking_state === "past" ? undefined : {
      "@type": "Offer", price: (e.ticket_price / 100).toFixed(2), priceCurrency: "INR", url: `${site.url}/events/${e.slug}`,
      availability: `https://schema.org/${open ? "InStock" : e.booking_state === "sold_out" ? "SoldOut" : "PreOrder"}`,
    },
  }).replace(/</g, "\\u003c");
}
