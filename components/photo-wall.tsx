"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export type Photo = { id: string; src: string; width: number; height: number; alt: string; caption?: string | null; credit?: string | null };

/** Photographs that open full size. "sheet" lays them out like a contact sheet, "single" shows one. */
export function PhotoWall({ photos, variant = "sheet" }: { photos: Photo[]; variant?: "sheet" | "single" | "bleed" }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const step = (d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length));

  useEffect(() => {
    const d = dialog.current;
    if (open !== null && d && !d.open) d.showModal();
    if (open === null && d?.open) d.close();
  }, [open]);

  if (!photos.length) return null;
  const shown = open === null ? null : photos[open];
  return (
    <>
      {variant === "sheet" ? (
        <div className="bg-ink text-card">
          <div className="sprockets" aria-hidden />
          <ul className="flex flex-wrap gap-2 px-2">
            {photos.map((p, i) => (
              <li key={p.id} className="min-w-[38%] sm:min-w-0" style={{ flexGrow: p.width / p.height, flexBasis: `${(p.width / p.height) * 15}rem` }}>
                <button type="button" onClick={() => setOpen(i)} aria-label={`Open photo: ${p.alt || p.caption || i + 1}`} className="group block w-full overflow-hidden focus-visible:outline-offset-[-6px]">
                  <Image src={p.src} width={p.width} height={p.height} alt={p.alt} sizes="(min-width: 1024px) 40vw, (min-width: 640px) 50vw, 90vw"
                    className="h-auto w-full transition-[scale] duration-500 group-hover:scale-[1.03]" />
                </button>
                {p.caption && <p className="typed pt-1 text-[0.85rem] leading-snug">{p.caption}</p>}
              </li>
            ))}
            {photos.length > 4 && <li className="grow-[3]" aria-hidden />}
          </ul>
          <div className="sprockets mt-1" aria-hidden />
        </div>
      ) : (
        <figure>
          <button type="button" onClick={() => setOpen(0)} aria-label={`Open photo: ${photos[0].alt || photos[0].caption || ""}`} className={variant === "bleed" ? "block w-full" : "print block w-full"}>
            <Image src={photos[0].src} width={photos[0].width} height={photos[0].height} alt={photos[0].alt}
              sizes={variant === "bleed" ? "100vw" : "(min-width: 768px) 60vw, 92vw"} className={variant === "bleed" ? "max-h-[92vh] w-full object-cover" : "h-auto w-full"} />
          </button>
          <Caption photo={photos[0]} className={variant === "bleed" ? "gutter pt-2" : "pt-3"} />
        </figure>
      )}

      <dialog ref={dialog} aria-label="Photograph" onClose={() => setOpen(null)} onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent text-card">
        {shown && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between px-4 pt-2">
              <span className="typed">{photos.length > 1 ? `${open! + 1} of ${photos.length}` : ""}</span>
              <button type="button" onClick={() => setOpen(null)} className="link min-h-11 font-semibold">Close</button>
            </div>
            <div className="relative min-h-0 flex-1">
              <Image key={shown.id} src={shown.src} alt={shown.alt} fill sizes="100vw" className="object-contain p-3" />
            </div>
            <div className="flex min-h-16 items-center justify-between gap-6 px-4 pb-4">
              {photos.length > 1 ? <button type="button" onClick={() => step(-1)} className="link min-h-11 font-semibold">Back</button> : <span />}
              <Caption photo={shown} className="text-center" />
              {photos.length > 1 ? <button type="button" onClick={() => step(1)} className="link min-h-11 font-semibold">Next</button> : <span />}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

function Caption({ photo, className }: { photo: Photo; className: string }) {
  if (!photo.caption && !photo.credit) return null;
  return (
    <figcaption className={`typed text-[0.92rem] leading-snug ${className}`}>
      {photo.caption}{photo.credit && <span className="opacity-75">{photo.caption ? " " : ""}Photo: {photo.credit}</span>}
    </figcaption>
  );
}
