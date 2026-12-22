import { z } from "zod";

const text = (max: number) => z.string().trim().max(max).optional();
const layout = z.object({
  size: z.enum(["small", "half", "wide", "full"]).optional(),
  align: z.enum(["start", "center", "end"]).optional(),
  tilt: z.enum(["none", "left", "right"]).optional(),
  paper: z.enum(["none", "card", "receipt", "clipping", "accent"]).optional(),
});

export const blockSchema = z.object({
  type: z.enum(["text", "image", "gallery", "poster", "image_text", "quote", "menu", "video", "divider"]),
  content: z.object({
    layout: layout.optional(),
    heading: text(200),
    body: text(8000),
    mediaId: z.union([z.uuid(), z.literal("")]).optional(),
    mediaIds: z.array(z.uuid()).max(60).optional(),
    caption: text(400),
    side: z.enum(["left", "right"]).optional(),
    quote: text(1000),
    attribution: text(200),
    items: z.array(z.object({ name: z.string().trim().max(120), note: text(400) })).max(40).optional(),
    url: text(500),
    collapsed: z.boolean().optional(),
  }),
});
export const blocksSchema = z.array(blockSchema).max(80);

/** YouTube and Vimeo only. Returns a privacy-friendly embed address, or null. */
export function videoEmbed(url: string | undefined) {
  if (!url) return null;
  const yt = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = url.match(/^https:\/\/(?:www\.)?vimeo\.com\/(\d{6,12})/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}?dnt=1`;
  return null;
}
