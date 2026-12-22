import Link from "next/link";
import { Blocks } from "@/components/blocks";
import { Poster } from "@/components/poster";
import { plainDate, screeningNo } from "@/lib/format";
import { filmLine } from "@/lib/status";
import { bandStyle, accentVars } from "@/lib/theme";
import type { Archive, Block, Media, PublicEvent } from "@/lib/types";

type Neighbour = { slug: string; title: string; event: { screening_number: number } } | undefined;
type Props = { archive: Archive; event: PublicEvent; blocks: Block[]; media: Media[]; older?: Neighbour; newer?: Neighbour };

/** Used by the public page and by the admin preview, so what you preview is what you publish. */
export function ArchiveEntry({ archive: a, event: e, blocks, media, older, newer }: Props) {
  const hasPosterBlock = blocks.some((b) => b.type === "poster");
  return (
    <article style={accentVars(e.accent_color)}>
      <header className="gutter pb-14 pt-10 md:pb-20">
        <div className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <h1 className="display text-[clamp(4rem,14vw,14rem)]">{a.title}</h1>
          <dl className="typed border-2 border-ink bg-card px-5 py-4 leading-snug">
            <div className="flex items-baseline justify-between border-b-2 border-ink pb-2"><dt>Screening</dt><dd className="display text-5xl [font-family:var(--font-sans)]">{screeningNo(e.screening_number)}</dd></div>
            {([["Film", filmLine(e)], ["Screened", plainDate(a.screening_date)], ["Edition", e.edition]] as const).map(([k, v]) => v && (
              <div key={k} className="flex justify-between gap-4 border-b border-line py-1.5 last:border-0"><dt className="text-grey">{k}</dt><dd className="text-right">{v}</dd></div>
            ))}
          </dl>
        </div>
        {a.introduction && <p className="mt-10 max-w-[38ch] text-[clamp(1.4rem,2.6vw,2.1rem)] font-medium leading-snug">{a.introduction}</p>}
        {!hasPosterBlock && <div className="mt-12 max-w-2xl"><Poster event={e} sizes="(min-width: 768px) 42rem, 92vw" priority /></div>}
      </header>
      <div className="gutter overflow-x-clip pb-4"><Blocks blocks={blocks} media={media} event={e} /></div>
      {a.closing_note && (
        <footer className="gutter mt-20 py-16 md:mt-28 md:py-24" style={bandStyle(e.background_color ?? e.accent_color, e.accent_color)}>
          <p className="max-w-[24ch] text-[clamp(1.9rem,5vw,4.25rem)] font-bold leading-[1.08] tracking-tight">{a.closing_note}</p>
        </footer>
      )}
      {(older || newer) && (
        <nav aria-label="Other screenings" className="gutter grid gap-4 pt-14 sm:grid-cols-2">
          {[["Before this", older], ["After this", newer]].map(([label, n]) => {
            const x = n as Neighbour;
            return x ? (
              <Link key={label as string} href={`/archive/${x.slug}`} className="group border-t-2 border-ink pt-3">
                <span className="typed">{label as string}, {screeningNo(x.event.screening_number)}</span>
                <span className="display block pt-1 text-4xl decoration-4 underline-offset-4 group-hover:underline sm:text-5xl">{x.title}</span>
              </Link>
            ) : <span key={label as string} className="hidden sm:block" />;
          })}
        </nav>
      )}
    </article>
  );
}
