import Image from "next/image";
import { PhotoWall, type Photo } from "@/components/photo-wall";
import { Poster } from "@/components/poster";
import { RichText } from "@/components/rich-text";
import { videoEmbed } from "@/lib/blocks";
import { mediaUrl } from "@/lib/media-url";
import type { Block, BlockLayout, Media, PublicEvent } from "@/lib/types";

const span = { small: 4, half: 6, wide: 8, full: 12 };
const tilts = { none: "", left: "md:-rotate-2", right: "md:rotate-2" };
const papers = {
  none: "", card: "tape bg-card p-6 sm:p-8 shadow-print", receipt: "receipt typed",
  clipping: "clipping", accent: "bg-accent text-accent-ink p-6 sm:p-8 shadow-print",
};

function place(l: BlockLayout = {}, fallback: BlockLayout["size"]) {
  const s = span[l.size ?? fallback ?? "half"];
  const start = l.align === "end" ? 13 - s : l.align === "center" ? Math.floor((12 - s) / 2) + 1 : 1;
  return { "--place": `${start} / span ${s}` } as React.CSSProperties;
}
const toPhoto = (m: Media): Photo => ({
  id: m.id, src: mediaUrl(m.storage_path!), width: m.width, height: m.height, alt: m.alt_text, caption: m.caption, credit: m.credit,
});

/** Lays the scrapbook out. Media that isn't cleared for the public simply isn't in the map, so it leaves no hole. */
export function Blocks({ blocks, media, event }: { blocks: Block[]; media: Media[]; event: PublicEvent }) {
  const byId = new Map(media.filter((m) => m.storage_path).map((m) => [m.id, m]));
  return (
    <div className="grid gap-x-8 gap-y-14 md:grid-cols-12 md:gap-y-20">
      {blocks.map((b, i) => {
        const c = b.content;
        const inner = render(b, byId, event);
        if (!inner) return null;
        const bleed = b.type === "image" && c.layout?.size === "full";
        const fallback = b.type === "gallery" || b.type === "divider" ? "full" : b.type === "image_text" ? "wide" : "half";
        const paper = papers[c.layout?.paper ?? (b.type === "menu" ? "receipt" : "none")];
        const wrapPaper = b.type === "text" || b.type === "quote" || b.type === "menu";
        return (
          <section key={b.id ?? i} style={place(c.layout, fallback)}
            className={`min-w-0 self-center md:[grid-column:var(--place)] ${bleed ? "-mx-[var(--gutter)]" : tilts[c.layout?.tilt ?? "none"]}`}>
            {wrapPaper && paper ? <div className={paper}>{inner}</div> : inner}
          </section>
        );
      })}
    </div>
  );
}

function render(b: Block, media: Map<string, Media>, event: PublicEvent) {
  const c = b.content;
  const one = c.mediaId ? media.get(c.mediaId) : undefined;
  switch (b.type) {
    case "text": {
      if (!c.heading && !c.body) return null;
      const body = c.body ? <RichText text={c.body} className="max-w-[62ch]" /> : null;
      if (c.collapsed && c.heading) {
        return (
          <details className="group">
            <summary className="display list-none text-4xl sm:text-5xl [&::-webkit-details-marker]:hidden">
              {c.heading}<span className="typed ml-3 align-middle text-base font-normal tracking-normal underline group-open:hidden">read the note</span>
            </summary>
            <div className="pt-5">{body}</div>
          </details>
        );
      }
      return <>{c.heading && <h2 className="display mb-5 text-4xl sm:text-5xl">{c.heading}</h2>}{body}</>;
    }
    case "image":
      return one ? <PhotoWall variant={c.layout?.size === "full" ? "bleed" : "single"} photos={[{ ...toPhoto(one), caption: c.caption || one.caption }]} /> : null;
    case "gallery": {
      const photos = (c.mediaIds ?? []).flatMap((id) => { const m = media.get(id); return m ? [toPhoto(m)] : []; });
      return photos.length ? <>{c.heading && <h2 className="display mb-5 text-4xl sm:text-5xl">{c.heading}</h2>}<PhotoWall photos={photos} /></> : null;
    }
    case "poster":
      return event.poster_path ? <div className="mx-auto max-w-[44rem]"><Poster event={event} sizes="(min-width: 768px) 50vw, 92vw" priority /></div> : null;
    case "image_text":
      if (!one && !c.body) return null;
      return (
        <div className={`flex flex-col items-center gap-6 md:gap-10 ${c.side === "right" ? "md:flex-row-reverse" : "md:flex-row"}`}>
          {one && <div className="w-full md:w-1/2"><PhotoWall variant="single" photos={[toPhoto(one)]} /></div>}
          <div className="w-full md:w-1/2">
            {c.heading && <h2 className="display mb-4 text-4xl">{c.heading}</h2>}
            {c.body && <RichText text={c.body} />}
          </div>
        </div>
      );
    case "quote":
      return c.quote ? (
        <blockquote>
          <p className="display text-[clamp(2.4rem,6vw,4.75rem)]">{c.quote}</p>
          {c.attribution && <footer className="typed mt-4">{c.attribution}</footer>}
        </blockquote>
      ) : null;
    case "menu":
      return c.items?.length ? (
        <>
          <h2 className="mb-4 border-b-2 border-dashed border-current pb-3 text-2xl font-bold">{c.heading || "What we ate"}</h2>
          <ul className="space-y-3">
            {c.items.filter((x) => x.name).map((x, i) => (
              <li key={i}><strong>{x.name}</strong>{x.note && <span className="block leading-snug opacity-80">{x.note}</span>}</li>
            ))}
          </ul>
          {c.body && <RichText text={c.body} className="mt-4 border-t-2 border-dashed border-current pt-3" />}
        </>
      ) : null;
    case "video": {
      const src = videoEmbed(c.url);
      return src ? (
        <figure>
          <iframe src={src} title={c.caption || "Video"} loading="lazy" allow="fullscreen; picture-in-picture" className="aspect-video w-full bg-ink" />
          {c.caption && <figcaption className="typed pt-3 text-[0.92rem]">{c.caption}</figcaption>}
        </figure>
      ) : null;
    }
    case "divider":
      return (
        <div className="flex items-center gap-5">
          <span className="h-0 flex-1 border-t-2 border-dashed border-ink" />
          {one ? <Image src={mediaUrl(one.storage_path!)} width={one.width} height={one.height} alt={one.alt_text} sizes="260px" className="w-44 -rotate-3 sm:w-60" />
            : c.caption && <p className="typed max-w-[24ch] text-center leading-snug sm:max-w-md">{c.caption}</p>}
          <span className="h-0 flex-1 border-t-2 border-dashed border-ink" />
        </div>
      );
  }
}
