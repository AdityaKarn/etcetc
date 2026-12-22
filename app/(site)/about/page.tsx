import type { Metadata } from "next";
import Image from "next/image";
import { Wordmark } from "@/components/wordmark";
import { mediaUrl } from "@/lib/media-url";
import { getScrapbook } from "@/lib/queries";
import { site } from "@/lib/site";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "About",
  description: "etc. etc. is a little film club in Bengaluru. No fixed genre, no fixed rules. Just good films and good company.",
  alternates: { canonical: "/about" },
};

export default async function About() {
  const photos = (await getScrapbook()).filter((m) => m.media_type === "photo").slice(1, 4);
  const pic = (i: number, cls: string, sizes: string) => {
    const m = photos[i];
    return m && <div className={`print ${cls}`}><Image src={mediaUrl(m.storage_path!)} width={m.width} height={m.height} alt={m.alt_text} sizes={sizes} className="h-auto w-full" /></div>;
  };
  return (
    <div className="gutter overflow-x-clip pt-10">
      <h1 className="sr-only">About etc. etc.</h1>
      <div className="grid gap-x-12 gap-y-12 md:grid-cols-12">
        <p className="text-[clamp(1.9rem,4.6vw,4.1rem)] font-semibold leading-[1.1] tracking-tight md:col-span-9">
          <Wordmark /> is a little film club built around the idea that watching a film can be just the beginning of an evening.
        </p>
        <div className="self-end md:col-span-3">{pic(0, "rotate-3 md:-ml-12", "(min-width: 768px) 28vw, 90vw")}</div>
        <div className="md:col-span-5 md:row-span-2">{pic(1, "-rotate-2", "(min-width: 768px) 40vw, 90vw")}</div>
        <div className="space-y-5 text-xl leading-snug md:col-span-6 md:col-start-7 lg:text-2xl">
          <p>We bring people together over films, food, drinks, conversations, games and everything else in between.</p>
          <p className="display !mt-9 text-6xl !leading-[0.92] sm:text-7xl">No fixed genre.<br />No fixed rules.</p>
          <p>Just good films and good company.</p>
          <p>A small gathering, an ever-growing collection of films, and everything else.</p>
        </div>
        <div className="md:col-span-4 md:col-start-9">{pic(2, "rotate-1", "(min-width: 768px) 32vw, 90vw")}</div>
      </div>
      <div className="mt-20 grid gap-10 border-t-2 border-ink pt-8 md:grid-cols-2">
        <section><h2 className="text-2xl font-bold">Say hello</h2>
          <p className="mt-2 max-w-[44ch]">Want to come, suggest a film or bring a dish? Write to <a className="link" href={`mailto:${site.email}`}>{site.email}</a> or find us on <a className="link" href={site.instagram} target="_blank" rel="me noopener">Instagram</a>.</p></section>
        <section id="photos"><h2 className="text-2xl font-bold">In a photo and rather not be?</h2>
          <p className="mt-2 max-w-[44ch]">Tell us which one and we&rsquo;ll take it down, no questions asked. <a className="link" href={`mailto:${site.email}?subject=${encodeURIComponent("Please remove a photo")}`}>Ask us to remove a photo</a>.</p></section>
      </div>
    </div>
  );
}
