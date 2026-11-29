import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Time-based one-time codes (RFC 6238, the six digits Google/Microsoft Authenticator show),
 * the second step of the admin login. SHA-1, 30 s, 6 digits: what every authenticator app
 * understands. A code is accepted for its own 30 s plus one step either side (phone clocks
 * drift), and never twice: the step of the last accepted code is stored and anything not
 * newer is refused, so a code read over someone's shoulder is useless.
 */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_MS = 30_000;
const DIGITS = 6;
const ISSUER = "KEMAL JEANS";

export function base32Encode(buf: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error("Neispravan ključ.");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 160 random bits, the size RFC 4226 recommends, as 32 base32 characters. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function codeAtStep(key: Buffer, step: number, digits: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", key).update(counter).digest();
  const off = mac[mac.length - 1] & 15;
  const n = (mac.readUInt32BE(off) & 0x7fffffff) % 10 ** digits;
  return String(n).padStart(digits, "0");
}

export function totpCode(secret: string, nowMs: number, digits = DIGITS): string {
  return codeAtStep(base32Decode(secret), Math.floor(nowMs / STEP_MS), digits);
}

/**
 * Checks a typed code. `lastStep` is the step of the previously accepted code; only newer
 * steps count. On success returns the step to store as the new `lastStep`.
 */
export function verifyTotp(secret: string, typed: string, nowMs: number, lastStep = -1): { ok: true; step: number } | { ok: false } {
  const code = typed.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false };
  const key = base32Decode(secret);
  const now = Math.floor(nowMs / STEP_MS);
  for (const step of [now, now - 1, now + 1]) {
    if (step <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(codeAtStep(key, step, DIGITS)), Buffer.from(code))) return { ok: true, step };
  }
  return { ok: false };
}

/** The link an authenticator app reads from the QR code. */
export function otpauthUri(email: string, secret: string): string {
  const label = encodeURIComponent(`${ISSUER}:${email}`).replace("%3A", ":");
  const issuer = encodeURIComponent(ISSUER);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${DIGITS}&period=30`;
}
