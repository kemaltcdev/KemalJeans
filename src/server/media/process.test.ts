import sharp from "sharp";
import { expect, test } from "vitest";
import { processUpload, UploadError } from "./process";

const file = (bytes: Uint8Array, type: string) => ({ bytes, type, size: bytes.byteLength });

test("a large JPEG becomes WebP with its longest side at 2400 px", async () => {
  const jpg = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#26355a" } }).jpeg().toBuffer();
  const out = await processUpload(file(jpg, "image/jpeg"));
  expect(out.width).toBe(2400);
  expect(out.height).toBe(1800);
  const meta = await sharp(out.data).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.width).toBe(2400);
});

test("a small image keeps its size", async () => {
  const png = await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const out = await processUpload(file(png, "image/png"));
  expect([out.width, out.height]).toEqual([800, 1000]);
});

test("a phone photo stored sideways with EXIF orientation comes out upright", async () => {
  // 300×200 pixels plus "rotate 90°": the photo is really portrait.
  const sideways = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#000000" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const out = await processUpload(file(sideways, "image/jpeg"));
  expect(out.width).toBeLessThan(out.height);
});

test("rejects unsupported and oversized uploads", async () => {
  const heic = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 104, 101, 105, 99]);
  await expect(processUpload(file(heic, "image/heic"))).rejects.toThrow(new UploadError("Format nije podržan. Pošaljite JPG, PNG, WebP ili AVIF."));
  const big = new Uint8Array(16 * 1024 * 1024);
  await expect(processUpload(file(big, "image/jpeg"))).rejects.toThrow(new UploadError("Fotografija je veća od 15 MB."));
});

test("a file that only claims to be a JPEG is refused", async () => {
  const text = new TextEncoder().encode("ovo nije slika");
  await expect(processUpload(file(text, "image/jpeg"))).rejects.toThrow(new UploadError("Format nije podržan. Pošaljite JPG, PNG, WebP ili AVIF."));
});
