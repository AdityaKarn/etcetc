"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

export type Print = { src: string; width: number; height: number; alt: string; href: string; label: string };
const tilt = [-3, 4, -6, 7];

/** A stack of prints. Every few seconds, or on a tap, the top one goes to the back. */
export function PrintPile({ prints }: { prints: Print[] }) {
  const [top, setTop] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = prints.length;
  useEffect(() => {
    if (paused || n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!document.hidden) setTop((i) => (i + 1) % n); }, 4500);
    return () => clearInterval(t);
  }, [paused, n]);
  if (!n) return null;
  const current = prints[top];
  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative aspect-square">
        {prints.map((p, i) => {
          const depth = (i - top + n) % n;
          const r = p.width / p.height;
          return (
            <Link key={p.src} href={p.href} tabIndex={depth ? -1 : 0} aria-hidden={depth > 0}
              className="absolute left-1/2 top-1/2 transition-[transform,opacity] duration-500 ease-out"
              style={{
                width: `${Math.min(92, 92 * r)}%`,
                transform: `translate(-50%,-50%) rotate(${tilt[i % 4] * (depth ? 1.4 : 0.6)}deg) scale(${1 - Math.min(depth, 3) * 0.03})`,
                zIndex: n - depth, opacity: depth > 3 ? 0 : 1, pointerEvents: depth ? "none" : undefined,
              }}>
              <Image src={p.src} width={p.width} height={p.height} alt={depth ? "" : p.alt} preload={i === 0}
                sizes="(min-width: 1024px) 34vw, 80vw" className="print h-auto w-full !p-[2.5%]" />
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between gap-4">
        <p className="typed text-[0.95rem]" aria-live="off">{current.label}</p>
        {n > 1 && <button type="button" onClick={() => setTop((i) => (i + 1) % n)} className="link min-h-11 shrink-0 font-semibold">Next picture</button>}
      </div>
    </div>
  );
}
