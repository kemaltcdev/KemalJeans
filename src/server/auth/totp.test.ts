import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotpSecret, otpauthUri, totpCode, verifyTotp } from "./totp";

// RFC 6238 appendix B: SHA-1 key "12345678901234567890", 8 digits.
const RFC_KEY = base32Encode(Buffer.from("12345678901234567890"));

describe("totp", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(totpCode(RFC_KEY, 59_000, 8)).toBe("94287082");
    expect(totpCode(RFC_KEY, 1111111109_000, 8)).toBe("07081804");
    expect(totpCode(RFC_KEY, 1234567890_000, 8)).toBe("89005924");
    expect(totpCode(RFC_KEY, 2000000000_000, 8)).toBe("69279037");
  });

  it("base32 round-trips and ignores spaces and case", () => {
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(s.toLowerCase().replace(/(.{4})/g, "$1 ")))).toBe(s);
  });

  it("accepts the current code and one step of clock drift, nothing further", () => {
    const s = generateTotpSecret();
    const now = 1_700_000_000_000;
    expect(verifyTotp(s, totpCode(s, now), now)).toEqual({ ok: true, step: Math.floor(now / 30_000) });
    expect(verifyTotp(s, totpCode(s, now - 30_000), now).ok).toBe(true);
    expect(verifyTotp(s, totpCode(s, now + 30_000), now).ok).toBe(true);
    expect(verifyTotp(s, totpCode(s, now - 90_000), now).ok).toBe(false);
  });

  it("a code already used cannot be used again (replay)", () => {
    const s = generateTotpSecret();
    const now = 1_700_000_000_000;
    const r = verifyTotp(s, totpCode(s, now), now);
    expect(r.ok && verifyTotp(s, totpCode(s, now), now, r.step).ok).toBe(false);
    // nor an older one
    expect(verifyTotp(s, totpCode(s, now - 30_000), now, r.ok ? r.step : 0).ok).toBe(false);
  });

  it("rejects junk input without throwing", () => {
    const s = generateTotpSecret();
    for (const c of ["", "12345", "1234567", "abcdef", "12 34 5x", "9".repeat(100)]) expect(verifyTotp(s, c, Date.now()).ok).toBe(false);
    expect(verifyTotp(s, " 123 456 ".replace(/\d+/g, () => ""), Date.now()).ok).toBe(false);
  });

  it("tolerates spaces in a typed code", () => {
    const s = generateTotpSecret();
    const now = Date.now();
    const c = totpCode(s, now);
    expect(verifyTotp(s, `${c.slice(0, 3)} ${c.slice(3)}`, now).ok).toBe(true);
  });

  it("builds an authenticator link with the shop as issuer", () => {
    const u = otpauthUri("vlasnik@kemal.ba", "ABCDEFGHIJKLMNOP");
    expect(u).toBe("otpauth://totp/KEMAL%20JEANS:vlasnik%40kemal.ba?secret=ABCDEFGHIJKLMNOP&issuer=KEMAL%20JEANS&algorithm=SHA1&digits=6&period=30");
  });
});
