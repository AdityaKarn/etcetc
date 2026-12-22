import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArchiveEntry } from "@/components/archive-entry";
import { excerpt, screeningNo } from "@/lib/format";
import { getArchive, getArchiveBlocks, getArchiveEntry, getEventMedia } from "@/lib/queries";

export const revalidate = 60;
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: PageProps<"/archive/[slug]">): Promise<Metadata> {
  const a = await getArchiveEntry((await params).slug);
  if (!a) return {};
  const title = `${a.title}, screening ${screeningNo(a.event.screening_number)}`;
  const description = excerpt(a.introduction || a.closing_note || `Posters, photographs and notes from our screening of ${a.title}.`);
  return { title, description, alternates: { canonical: `/archive/${a.slug}` }, openGraph: { title, description, url: `/archive/${a.slug}`, type: "article" } };
}

export default async function ArchiveEntryPage({ params }: PageProps<"/archive/[slug]">) {
  const { slug } = await params;
  const all = await getArchive();
  const i = all.findIndex((a) => a.slug === slug);
  if (i < 0) notFound();
  const a = all[i];
  const [blocks, media] = await Promise.all([getArchiveBlocks(a.id), getEventMedia(a.event_id)]);
  return <ArchiveEntry archive={a} event={a.event} blocks={blocks} media={media} older={all[i + 1]} newer={all[i - 1]} />;
}
