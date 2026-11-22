import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 2400;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const FORMATS = new Set(["jpeg", "png", "webp", "heif"]); // sharp reports AVIF as "heif"

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadError";
  }
}

const UNSUPPORTED = "Format nije podržan. Pošaljite JPG, PNG, WebP ili AVIF.";

/**
 * Checks an uploaded photo and prepares it for the shop: upright (EXIF orientation applied),
 * longest side at most 2400 px, WebP, metadata stripped.
 */
export async function processUpload(file: { bytes: Uint8Array; type: string; size: number }): Promise<{ data: Buffer; width: number; height: number }> {
  if (file.size > MAX_UPLOAD_BYTES || file.bytes.byteLength > MAX_UPLOAD_BYTES) throw new UploadError("Fotografija je veća od 15 MB.");
  if (!TYPES.has(file.type)) throw new UploadError(UNSUPPORTED);

  let format: string | undefined;
  try {
    format = (await sharp(file.bytes).metadata()).format;
  } catch {
    throw new UploadError(UNSUPPORTED);
  }
  if (!format || !FORMATS.has(format)) throw new UploadError(UNSUPPORTED);

  try {
    const { data, info } = await sharp(file.bytes, { failOn: "error" })
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new UploadError("Fotografija je oštećena ili se ne može pročitati.");
  }
}
