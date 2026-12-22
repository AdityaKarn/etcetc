import Image from "next/image";
import { ViewTransition } from "react";
import { screeningNo } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";
import type { PublicEvent } from "@/lib/types";

type Props = {
  event: Pick<PublicEvent, "slug" | "screening_number" | "film_title" | "accent_color" | "poster_path" | "poster_width" | "poster_height" | "poster_alt">;
  sizes: string;
  priority?: boolean;
  className?: string;
  /** Set on one poster per page so it can travel to the next page. */
  morph?: boolean;
};

/** Always whole, always in its own proportions. */
export function Poster({ event: e, sizes, priority, className = "", morph = true }: Props) {
  const art = e.poster_path && e.poster_width && e.poster_height ? (
    <Image src={mediaUrl(e.poster_path)} width={e.poster_width} height={e.poster_height} sizes={sizes} preload={priority}
      alt={e.poster_alt || `Poster for ${e.film_title}`} className={`block h-auto w-full shadow-print ${className}`} />
  ) : (
    <div className={`flex aspect-[4/5] w-full flex-col justify-between p-[8%] shadow-print ${className}`} style={{ background: e.accent_color, color: "#fff" }}>
      <span className="display text-[clamp(2rem,6vw,4.5rem)]">{e.film_title}</span>
      <span className="typed">{screeningNo(e.screening_number)}. Poster on its way.</span>
    </div>
  );
  return morph ? <ViewTransition name={`poster-${e.slug}`} share="poster" default="none">{art}</ViewTransition> : art;
}

export const ratioOf = (e: Pick<PublicEvent, "poster_width" | "poster_height">) =>
  e.poster_width && e.poster_height ? e.poster_width / e.poster_height : 0.8;
