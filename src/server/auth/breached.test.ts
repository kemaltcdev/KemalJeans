import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { breachedCount } from "./breached";

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex").toUpperCase();

/** A fake Have I Been Pwned range API that records what it was sent. */
function fakeApi(lines: string[], seen: string[] = []) {
  return async (url: string, init?: RequestInit) => {
    seen.push(url, JSON.stringify(init?.headers ?? {}));
    return new Response(lines.join("\r\n"), { status: 200 });
  };
}

describe("breachedCount", () => {
  it("finds a leaked password and sends only the first five hash characters", async () => {
    const h = sha1("lozinka123");
    const seen: string[] = [];
    const n = await breachedCount("lozinka123", { fetcher: fakeApi(["0000000000000000000000000000000000A:3", `${h.slice(5)}:4210`], seen), enabled: true });
    expect(n).toBe(4210);
    expect(seen[0]).toBe(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`);
    expect(seen.join(" ")).not.toContain(h.slice(5));
    expect(seen.join(" ")).not.toContain("lozinka123");
    expect(seen[1]).toContain("Add-Padding");
  });

  it("a password not in the list is fine; padding rows (count 0) do not count", async () => {
    const h = sha1("Kemal-Jeans-unikatna-2026!");
    expect(await breachedCount("Kemal-Jeans-unikatna-2026!", { fetcher: fakeApi([`${h.slice(5)}:0`]), enabled: true })).toBe(0);
  });

  it("if the service cannot be reached the check is skipped (null), never blocking the owner", async () => {
    const down = async () => {
      throw new Error("offline");
    };
    expect(await breachedCount("bilo-sta", { fetcher: down, enabled: true })).toBeNull();
    expect(await breachedCount("bilo-sta", { fetcher: async () => new Response("", { status: 503 }), enabled: true })).toBeNull();
  });

  it("can be switched off (tests, servers without internet)", async () => {
    let called = false;
    expect(await breachedCount("x", { fetcher: async () => ((called = true), new Response("")), enabled: false })).toBeNull();
    expect(called).toBe(false);
  });
});
