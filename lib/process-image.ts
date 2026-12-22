import sharp from "sharp";

/**
 * Makes the web copy of an upload: turned the right way up, no bigger than a large screen
 * needs, and stripped of camera data such as location. The original is kept separately.
 */
export async function processImage(input: Buffer | ArrayBuffer) {
  const image = sharp(input as Buffer, { limitInputPixels: 120_000_000 }).rotate();
  const { hasAlpha } = await image.metadata();
  const fitted = image.resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true });
  // Cut-outs keep their transparency. Everything else is a JPEG, which link previews need.
  const { data, info } = await (hasAlpha ? fitted.webp({ quality: 86 }) : fitted.jpeg({ quality: 84, mozjpeg: true }))
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, type: hasAlpha ? "image/webp" : "image/jpeg", ext: hasAlpha ? "webp" : "jpg" };
}
