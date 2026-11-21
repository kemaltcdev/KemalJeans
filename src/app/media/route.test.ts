import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { GET } from "./[...key]/route";

let dir = "";

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "kj-media-"));
  process.env.UPLOAD_DIR = join(dir, "uploads");
  await mkdir(join(dir, "uploads", "products", "p"), { recursive: true });
  await writeFile(join(dir, "uploads", "products", "p", "a.webp"), Buffer.from("RIFF0000WEBP"));
  await writeFile(join(dir, "tajna.txt"), "lozinka");
});

afterAll(async () => {
  delete process.env.UPLOAD_DIR;
  await rm(dir, { recursive: true, force: true });
});

const get = (key: string[]) => GET(new Request(`http://localhost/media/${key.join("/")}`), { params: Promise.resolve({ key }) });

test("serves an uploaded file with long caching", async () => {
  const res = await get(["products", "p", "a.webp"]);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/webp");
  expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
});

test("refuses paths that leave the upload folder", async () => {
  expect((await get(["..", "tajna.txt"])).status).toBe(404);
  expect((await get(["products", "..", "..", "tajna.txt"])).status).toBe(404);
  expect((await get(["products", "%2e%2e", "tajna.txt"])).status).toBe(404);
  expect((await get(["products", "p", "nema.webp"])).status).toBe(404);
  expect((await get(["products", "p", "a.exe"])).status).toBe(404);
});
