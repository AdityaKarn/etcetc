"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Poster, ratioOf } from "@/components/poster";
import type { PublicEvent } from "@/lib/types";

type Bit = { id: string; src: string; width: number; height: number; alt: string };
export type WallEntry = {
  slug: string; title: string; film: string; number: number; code: string; year: string; edition: string | null;
  accent: string; closing: string | null; event: PublicEvent; bits: Bit[];
};

const lean = [-1.5, 1.2, -0.6, 2, -2.2];
const drop = ["md:mt-0", "md:mt-24", "md:mt-8", "md:-mt-6", "md:mt-16"];
const side = ["self-start", "self-end", "self-center"];

/** Every poster gets about the same amount of wall, whatever its shape. */
export function ArchiveWall({ entries }: { entries: WallEntry[] }) {
  const [text, setText] = useState("");
  const [year, setYear] = useState("");
  const [sort, setSort] = useState("newest");
  const years = [...new Set(entries.map((e) => e.year))].sort().reverse();
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    const list = entries.filter((e) => (!year || e.year === year)
      && (!q || `${e.code} ${e.number} ${e.title} ${e.film} ${e.edition ?? ""}`.toLowerCase().includes(q)));
    if (sort === "number") list.sort((a, b) => a.number - b.number);
    if (sort === "title") list.sort((a, b) => a.title.replace(/^(the|a|an) /i, "").localeCompare(b.title.replace(/^(the|a|an) /i, "")));
    return list;
  }, [entries, text, year, sort]);

  if (!entries.length) return <p className="gutter py-10 text-2xl">The first page of the scrapbook is still drying. Come back after the next screening.</p>;
  return (
    <>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="gutter flex flex-wrap items-end gap-3 border-y-2 border-ink py-4">
        <label className="min-w-0 flex-[1_1_14rem]"><span className="block text-sm font-semibold">Find a film or a number</span>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} className="field mt-1" /></label>
        <label className="flex-[1_1_7rem] sm:flex-none"><span className="block text-sm font-semibold">Year</span>
          <select value={year} onChange={(e) => setYear(e.target.value)} className="field mt-1"><option value="">Any</option>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
        <label className="flex-[1_1_9rem] sm:flex-none"><span className="block text-sm font-semibold">Order</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="field mt-1"><option value="newest">Newest first</option><option value="number">From 001</option><option value="title">By title</option></select></label>
      </form>
      <p className="sr-only" aria-live="polite">{shown.length} screenings</p>
      {shown.length === 0 && <p className="gutter py-16 text-2xl">We haven&rsquo;t screened that. <a className="link" href="/about">Suggest it?</a></p>}
      <ul className="gutter flex flex-col gap-y-20 overflow-x-clip pt-14 md:flex-row md:flex-wrap md:items-start md:justify-evenly md:gap-x-10 md:gap-y-24">
        {shown.map((e, i) => {
          const r = ratioOf(e.event);
          const w = Math.sqrt(r) * 27;
          return (
            <li key={e.slug} className={`w-[var(--m)] md:w-[clamp(15rem,var(--w),100%)] ${side[i % 3]} md:self-auto ${drop[i % 5]}`}
              style={{ "--w": `${w + 6}vw`, "--m": `${Math.min(100, 78 * Math.sqrt(r) + 16)}%` } as React.CSSProperties}>
              <Link href={`/archive/${e.slug}`} className="reveal group block">
                <div className="relative pb-10 pr-[14%]">
                  <div className="lift" style={{ rotate: `${lean[i % 5]}deg` }}><Poster event={e.event} sizes="(min-width: 768px) 36vw, 88vw" priority={i === 0} /></div>
                  {e.bits.map((b, j) => (
                    <div key={b.id} className={`print absolute transition-transform duration-300 ${j ? "bottom-[-0.5rem] left-[4%] w-[30%] group-hover:-translate-x-2" : "bottom-2 right-0 w-[44%] group-hover:translate-x-1 group-hover:translate-y-1"}`}
                      style={{ rotate: `${lean[(i + j + 2) % 5] * 2.4}deg` }}>
                      <Image src={b.src} width={b.width} height={b.height} alt="" sizes="(min-width: 768px) 16vw, 40vw" className="h-auto w-full" />
                    </div>
                  ))}
                </div>
                <div className="flex items-start gap-3 pt-3">
                  <span className="display shrink-0 px-2 py-1.5 text-3xl text-white" style={{ background: e.accent }}>{e.code}</span>
                  <span><span className="display block text-3xl decoration-4 underline-offset-4 group-hover:underline sm:text-4xl">{e.title}</span>
                    <span className="typed block pt-1.5 text-[0.95rem] leading-snug">{e.film}</span></span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
