import type { MetadataRoute } from "next";
import { getArchive, getEvents } from "@/lib/queries";
import { site } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [events, archive] = await Promise.all([getEvents(), getArchive()]);
  return [
    ...["", "/events", "/archive", "/about", "/fine-print"].map((p) => ({ url: site.url + p })),
    ...events.filter((e) => e.booking_state !== "cancelled" && !e.archive_slug).map((e) => ({ url: `${site.url}/events/${e.slug}`, lastModified: e.updated_at })),
    ...archive.map((a) => ({ url: `${site.url}/archive/${a.slug}`, lastModified: a.updated_at })),
  ];
}
