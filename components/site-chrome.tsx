import Link from "next/link";
import { NavLinks } from "@/components/nav-links";
import { Wordmark } from "@/components/wordmark";
import { screeningNo } from "@/lib/format";
import { getEvents, isUpcoming } from "@/lib/queries";
import { site } from "@/lib/site";
import { accentVars } from "@/lib/theme";

export async function SiteChrome({ children }: { children: React.ReactNode }) {
  const next = (await getEvents()).find((e) => isUpcoming(e) && e.booking_state !== "cancelled");
  const canBook = next && ["open", "all_held"].includes(next.booking_state);
  return (
    <div className="grain flex min-h-dvh flex-col" style={next ? accentVars(next.accent_color) : undefined}>
      <a href="#main" className="sr-only focus:not-sr-only focus:bg-ink focus:p-4 focus:text-card">Skip to content</a>
      {site.previewNotice && <p className="gutter typed bg-ink py-1.5 text-sm text-card">{site.previewNotice}</p>}
      <header className="gutter flex flex-wrap items-center justify-between gap-x-6 pt-4 sm:pt-6">
        <Link href="/" aria-label="etc. etc., home" className="text-3xl leading-none sm:text-4xl"><Wordmark /></Link>
        <Link href={next ? `/events/${next.slug}${canBook ? "#rsvp" : ""}` : "/events"} className="btn order-2 min-h-11 !bg-accent !text-accent-ink hover:!bg-ink hover:!text-card !px-4 sm:order-3">
          {canBook ? `Book ${screeningNo(next.screening_number)}` : next ? `Next: ${screeningNo(next.screening_number)}` : "Events"}
        </Link>
        <nav aria-label="Main" className="order-3 flex w-full items-center justify-between gap-x-6 pt-1 sm:order-2 sm:ml-auto sm:w-auto sm:pt-0">
          <NavLinks />
          <a href={site.instagram} rel="me noopener" target="_blank" aria-label="etc. etc. on Instagram" className="-mr-2.5 grid size-11 place-items-center">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.3" cy="6.7" r=".7" fill="currentColor" />
            </svg>
          </a>
        </nav>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className="gutter mt-24 border-t-2 border-ink pb-8 pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
        <p className="text-[clamp(4rem,15vw,12rem)] leading-[0.8]"><Wordmark /></p>
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <ul>
            <li><Link className="link inline-block py-1" href="/events">Events</Link></li>
            <li><Link className="link inline-block py-1" href="/archive">Archive</Link></li>
            <li><Link className="link inline-block py-1" href="/about">About</Link></li>
            <li><Link className="link inline-block py-1" href="/fine-print">The fine print</Link></li>
          </ul>
          <ul>
            <li><a className="link inline-block py-1" href={site.instagram} target="_blank" rel="me noopener">Instagram</a></li>
            <li><a className="link inline-block py-1" href={`mailto:${site.email}`}>{site.email}</a></li>
            <li className="py-1">{site.city}</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
