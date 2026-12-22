import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { inkOn } from "@/lib/format";
import { mediaUrl } from "@/lib/media-url";

export const ogSize = { width: 1200, height: 630 };
type Card = { title: string; line: string; background: string; poster?: { path: string; width: number; height: number } | null };

/** The picture WhatsApp and Instagram show: the whole poster, the title and the date. */
export async function ogCard({ title, line, background, poster }: Card) {
  const font = await readFile(join(process.cwd(), "assets/archivo-condensed.ttf"));
  let art: { src: string; w: number; h: number } | null = null;
  if (poster) {
    const res = await fetch(mediaUrl(poster.path));
    if (res.ok) {
      const scale = Math.min(630 / poster.height, 640 / poster.width);
      const type = res.headers.get("content-type") ?? "image/jpeg";
      if (type !== "image/webp") art = { src: `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`, w: poster.width * scale, h: poster.height * scale };
    }
  }
  const size = title.length > 26 ? 92 : title.length > 14 ? 122 : 158;
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background, color: inkOn(background), fontFamily: "A" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        {art && <img src={art.src} width={art.w} height={art.h} />}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, height: "100%", padding: "48px 52px" }}>
          <div style={{ fontSize: 54 }}>etc. etc.</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: size, lineHeight: 0.92 }}>{title}</div>
            <div style={{ fontSize: 40, marginTop: 22, lineHeight: 1.1 }}>{line}</div>
          </div>
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "A", data: font, weight: 800 }] },
  );
  // WhatsApp ignores heavy preview images, so send a JPEG rather than a large PNG.
  const { default: sharp } = await import("sharp");
  const jpeg = await sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=600, s-maxage=3600" } });
}
