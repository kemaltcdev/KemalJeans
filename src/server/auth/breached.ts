import "server-only";
import { createHash } from "node:crypto";

/**
 * Has this password appeared in a known data breach? Uses the Have I Been Pwned range API
 * (k-anonymity): only the first 5 characters of the password's SHA-1 hash leave the server,
 * the service answers with every hash suffix in that range, and the match is checked here.
 * "Add-Padding" hides even how many suffixes matched. Used when an admin password is set.
 *
 * Returns how many times it was seen (0 = not seen), or null when the check could not run
 * (switched off, or the service unreachable): the owner is never locked out by a third party.
 * PWNED_PASSWORDS=off switches it off (tests, servers without internet access).
 */
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export async function breachedCount(
  password: string,
  opts: { fetcher?: Fetcher; enabled?: boolean } = {},
): Promise<number | null> {
  const enabled = opts.enabled ?? process.env.PWNED_PASSWORDS !== "off";
  if (!enabled) return null;
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const res = await (opts.fetcher ?? fetch)(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "kemal-jeans-shop" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    for (const line of (await res.text()).split(/\r?\n/)) {
      const [s, n] = line.trim().split(":");
      if (s === suffix) return Number(n) || 0;
    }
    return 0;
  } catch {
    return null;
  }
}

export const BREACHED_PASSWORD = (n: number) =>
  `Ova lozinka se pojavila u procurjelim bazama lozinki (${n.toLocaleString("bs-BA")} puta) i napadači je isprobavaju. Izaberite drugu.`;
