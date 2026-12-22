"use server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { freshen, say, type FormState } from "@/lib/admin/util";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { processImage } from "@/lib/process-image";
import { serviceDb } from "@/lib/supabase/service";
import { sessionDb } from "@/lib/supabase/session";
import type { Media } from "@/lib/types";

const FIELDS = "id, event_id, storage_path, media_type, caption, alt_text, credit, width, height, featured, sort_order, consent";
const exts: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/tiff": "tif" };

/** The file goes straight from the browser to private storage, so large photos don't pass through the web server. */
export async function startUpload(eventId: string, mime: string): Promise<{ path: string; url: string } | { error: string }> {
  await requireStaff();
  const ext = exts[mime];
  if (!ext || !z.uuid().safeParse(eventId).success) return { error: "Use a JPEG, PNG, WebP, AVIF or TIFF." };
  const path = `${eventId}/${randomUUID()}.${ext}`;
  const { data, error } = await (await sessionDb()).storage.from("originals").createSignedUploadUrl(path);
  return error ? { error: say(error.message) } : { path, url: data.signedUrl };
}

async function publishCopy(originalPath: string) {
  const store = serviceDb().storage;
  const { data, error } = await store.from("originals").download(originalPath);
  if (error) throw new Error(error.message);
  const web = await processImage(await data.arrayBuffer());
  const path = `${originalPath.split("/")[0]}/${randomUUID()}.${web.ext}`;
  const up = await store.from("media").upload(path, web.data, { contentType: web.type, cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  return { path, width: web.width, height: web.height };
}

const finishSchema = z.object({
  eventId: z.uuid(), path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.\w{3,4}$/),
  type: z.enum(["poster", "event_image", "photo", "ephemera"]), consent: z.enum(["not_needed", "given", "pending"]),
});
export async function finishUpload(input: z.infer<typeof finishSchema>): Promise<{ media: Media } | { error: string }> {
  const staff = await requireStaff();
  const p = finishSchema.safeParse(input);
  if (!p.success || !p.data.path.startsWith(p.data.eventId)) return { error: "That upload didn't look right." };
  if (p.data.type === "poster" && staff.role !== "admin") return { error: say("FORBIDDEN") };
  try {
    const web = await publishCopy(p.data.path);
    const db = await sessionDb();
    const { data, error } = await db.from("media").insert({
      event_id: p.data.eventId, original_path: p.data.path, storage_path: web.path, media_type: p.data.type,
      consent: p.data.consent, width: web.width, height: web.height, sort_order: Math.floor(Date.now() / 1000) % 1e9,
    }).select(FIELDS).single();
    if (error) return { error: say(error.message) };
    if (p.data.type === "poster") await db.from("events").update({ poster_media_id: data.id }).eq("id", p.data.eventId);
    freshen();
    return { media: data as Media };
  } catch (e) {
    console.error("Image processing failed", e instanceof Error ? e.message : e);
    return { error: "We couldn't read that image. Try exporting it again as a JPEG." };
  }
}

const detailsSchema = z.object({
  caption: z.string().trim().max(300), alt_text: z.string().trim().max(300), credit: z.string().trim().max(120),
  media_type: z.enum(["poster", "event_image", "photo", "ephemera"]), consent: z.enum(["not_needed", "given", "pending", "withdrawn"]),
  featured: z.boolean(),
});
export async function saveMedia(id: string, input: z.infer<typeof detailsSchema>): Promise<FormState> {
  await requireStaff();
  const p = detailsSchema.safeParse(input);
  if (!p.success) return { error: "One of those is too long." };
  const db = await sessionDb();
  const { data: old } = await db.from("media").select("storage_path, original_path").eq("id", id).single();
  if (!old) return { error: "That picture is gone." };
  const change: Record<string, unknown> = { ...p.data, caption: p.data.caption || null, credit: p.data.credit || null };
  try {
    if (p.data.consent === "withdrawn" && old.storage_path) change.storage_path = null;
    if (p.data.consent !== "withdrawn" && !old.storage_path) change.storage_path = (await publishCopy(old.original_path)).path;
  } catch {
    return { error: "We couldn't bring that picture back from its original." };
  }
  const { error } = await db.from("media").update(change).eq("id", id);
  if (error) return { error: say(error.message) };
  if (change.storage_path === null) await serviceDb().storage.from("media").remove([old.storage_path!]);
  freshen();
  return { ok: p.data.consent === "withdrawn" ? "Taken down. The original stays in your private storage." : "Saved." };
}

export async function deleteMedia(id: string): Promise<FormState> {
  await requireStaff();
  const db = await sessionDb();
  const { data } = await db.from("media").delete().eq("id", id).select("storage_path, original_path").maybeSingle();
  if (!data) return { error: "That picture is already gone." };
  const store = serviceDb().storage;
  if (data.storage_path) await store.from("media").remove([data.storage_path]);
  await store.from("originals").remove([data.original_path]);
  freshen();
  return { ok: "Deleted." };
}

export async function choosePoster(eventId: string, mediaId: string): Promise<FormState> {
  await requireAdmin();
  const { error } = await (await sessionDb()).from("events").update({ poster_media_id: mediaId }).eq("id", eventId);
  if (error) return { error: say(error.message) };
  freshen();
  return { ok: "That's the poster now." };
}
