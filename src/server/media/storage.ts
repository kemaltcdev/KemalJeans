import "server-only";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

/** Where uploaded files are kept on disk when no S3 bucket is configured. */
export function uploadRoot(): string {
  // turbopackIgnore: a runtime folder, not source; without it the build traces the whole project.
  return resolve(process.env.UPLOAD_DIR ?? join(/* turbopackIgnore: true */ process.cwd(), "storage", "uploads"));
}

export type Storage = {
  put(key: string, data: Buffer, contentType: string): Promise<{ src: string }>;
  /** Deletes a stored file; missing files are fine. */
  remove(key: string): Promise<void>;
};

const KEY = /^[a-z0-9][a-z0-9/_.-]*$/i;

function safeKey(key: string) {
  if (!KEY.test(key) || key.split("/").some((part) => part === ".." || part === "." || part === "")) throw new Error(`Neispravan ključ datoteke: ${key}`);
  return key;
}

const local: Storage = {
  async put(key, data) {
    const root = uploadRoot();
    const file = resolve(root, safeKey(key));
    if (!file.startsWith(root + sep)) throw new Error("Neispravan ključ datoteke.");
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
    return { src: `/media/${key}` };
  },
  async remove(key) {
    const root = uploadRoot();
    const file = resolve(root, safeKey(key));
    if (!file.startsWith(root + sep)) throw new Error("Neispravan ključ datoteke.");
    await rm(file, { force: true });
  },
};

/** S3-compatible storage (e.g. Cloudflare R2), used when S3_BUCKET and its credentials are set. */
function s3(): Storage {
  const bucket = process.env.S3_BUCKET!;
  const publicUrl = (process.env.S3_PUBLIC_URL ?? "").replace(/\/$/, "");
  const client = async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    return new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
    });
  };
  return {
    async remove(key) {
      const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
      await (await client()).send(new DeleteObjectCommand({ Bucket: bucket, Key: safeKey(key) }));
    },
    async put(key, data, contentType) {
      const { PutObjectCommand } = await import("@aws-sdk/client-s3");
      await (await client()).send(new PutObjectCommand({ Bucket: bucket, Key: safeKey(key), Body: data, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
      return { src: `${publicUrl}/${key}` };
    },
  };
}

export function getStorage(): Storage {
  const env = process.env;
  return env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY && env.S3_PUBLIC_URL ? s3() : local;
}
