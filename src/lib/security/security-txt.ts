/**
 * RFC 9116 security.txt: where to report a vulnerability. Built from the shop's own e-mail in
 * settings; while that is still the placeholder "(unijeti)" there is no file at all, so the
 * shop never publishes a contact that does not work.
 */
export function securityTxt(email: string, siteUrl: string, now = new Date()): string | null {
  const contact = email.trim();
  if (!/^[^\s@()]+@[^\s@()]+\.[a-z]{2,}$/i.test(contact)) return null;
  const expires = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  expires.setUTCHours(0, 0, 0, 0);
  const base = siteUrl.replace(/\/$/, "");
  return [
    `Contact: mailto:${contact}`,
    `Expires: ${expires.toISOString().replace(".000Z", "Z")}`,
    "Preferred-Languages: bs, hr, sr, en",
    `Canonical: ${base}/.well-known/security.txt`,
    `Policy: ${base}/privatnost`,
    "",
  ].join("\n");
}
