import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { uploadRoot } from "@/server/media/storage";

/** Serves photos uploaded in admin from local storage (when no S3 bucket is configured). */
const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", avif: "image/avif" };
const SEGMENT = /^[a-z0-9][a-z0-9_.-]*$/i;

const notFound = () => new Response("Nije pronađeno.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  let parts: string[];
  try {
    parts = key.map((k) => decodeURIComponent(k));
  } catch {
    return notFound();
  }
  if (parts.length === 0 || parts.some((p) => !SEGMENT.test(p) || p.includes(".."))) return notFound();
  const ext = parts[parts.length - 1].split(".").pop()?.toLowerCase() ?? "";
  const type = TYPES[ext];
  if (!type) return notFound();

  const root = uploadRoot();
  const file = resolve(root, ...parts);
  if (!file.startsWith(root + sep)) return notFound();
  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return notFound();
  }
}
