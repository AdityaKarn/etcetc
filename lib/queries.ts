import "server-only";
import { cache } from "react";
import { hasSupabase } from "@/lib/env";
import { publicDb } from "@/lib/supabase/public";
import type { Archive, Block, Media, PublicEvent } from "@/lib/types";

const MEDIA = "id, event_id, storage_path, media_type, caption, alt_text, credit, width, height, featured, sort_order, consent";

function unwrap<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export const getEvents = cache(async (): Promise<PublicEvent[]> => {
  if (!hasSupabase) return [];
  return unwrap(await publicDb().from("public_events").select("*").order("starts_at", { ascending: true })) as PublicEvent[];
});

export const getEvent = cache(async (slug: string) => (await getEvents()).find((e) => e.slug === slug) ?? null);

export const isUpcoming = (e: PublicEvent) => e.booking_state !== "past" && new Date(e.starts_at) > new Date();

export type ArchiveEntry = Archive & { event: PublicEvent };

/** Published entries, newest screening first. */
export const getArchive = cache(async (): Promise<ArchiveEntry[]> => {
  if (!hasSupabase) return [];
  const [rows, events] = await Promise.all([
    publicDb().from("archives").select("*").eq("published", true).order("screening_date", { ascending: false }),
    getEvents(),
  ]);
  const byId = new Map(events.map((e) => [e.id, e]));
  return (unwrap(rows) as Archive[]).flatMap((a) => {
    const event = byId.get(a.event_id);
    return event ? [{ ...a, event }] : [];
  });
});

export const getArchiveEntry = cache(async (slug: string) => (await getArchive()).find((a) => a.slug === slug) ?? null);

export const getArchiveBlocks = cache(async (archiveId: string): Promise<Block[]> => {
  const rows = unwrap(await publicDb().from("archive_blocks").select("id, block_type, content").eq("archive_id", archiveId).order("sort_order"));
  return (rows as { id: string; block_type: Block["type"]; content: Block["content"] }[]).map((b) => ({
    id: b.id, type: b.block_type, content: b.content,
  }));
});

export const getEventMedia = cache(async (eventId: string): Promise<Media[]> =>
  unwrap(await publicDb().from("media").select(MEDIA).eq("event_id", eventId).order("sort_order")) as Media[]);

/** Loose photographs and keepsakes from published entries. */
export const getScrapbook = cache(async (): Promise<Media[]> => {
  if (!hasSupabase) return [];
  return unwrap(await publicDb().from("media").select(MEDIA).in("media_type", ["photo", "ephemera"])
    .order("featured", { ascending: false }).order("created_at", { ascending: false }).limit(60)) as Media[];
});
