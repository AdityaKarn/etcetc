"use server";
import { z } from "zod";
import { freshen, say, type FormState } from "@/lib/admin/util";
import { requireStaff } from "@/lib/auth";
import { blocksSchema } from "@/lib/blocks";
import { sessionDb } from "@/lib/supabase/session";
import type { Block } from "@/lib/types";

const schema = z.object({
  title: z.string().trim().min(1, "The entry needs a title.").max(200),
  introduction: z.string().trim().max(600), closing_note: z.string().trim().max(300),
});
export async function saveArchive(id: string, _: FormState, f: FormData): Promise<FormState> {
  await requireStaff();
  const p = schema.safeParse(Object.fromEntries(f));
  if (!p.success) return { error: p.error.issues[0].message };
  const { error } = await (await sessionDb()).from("archives")
    .update({ title: p.data.title, introduction: p.data.introduction || null, closing_note: p.data.closing_note || null }).eq("id", id);
  if (error) return { error: say(error.message) };
  freshen();
  return { ok: "Saved." };
}
export async function saveArchiveBlocks(id: string, blocks: Block[]): Promise<FormState> {
  await requireStaff();
  const p = blocksSchema.safeParse(blocks);
  if (!p.success) return { error: "Something in these blocks is too long or not allowed." };
  const { error } = await (await sessionDb()).rpc("save_archive_blocks", { p_archive: id, p_blocks: p.data });
  if (error) return { error: say(error.message) };
  freshen();
  return { ok: "Saved." };
}
export async function publishArchive(id: string, on: boolean): Promise<FormState> {
  await requireStaff();
  const { error } = await (await sessionDb()).from("archives").update({ published: on, ...(on && { published_at: new Date().toISOString() }) }).eq("id", id);
  if (error) return { error: say(error.message) };
  freshen();
  return { ok: on ? "It's in the archive." : "Taken out of the public archive." };
}
