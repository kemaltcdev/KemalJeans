import { expect, it } from "vitest";
import { securityTxt } from "./security-txt";

it("publishes a contact and a one-year expiry", () => {
  const t = securityTxt("info@kemaljeans.ba", "https://kemaljeans.ba/", new Date("2026-11-25T12:00:00Z"));
  expect(t).toBe(
    "Contact: mailto:info@kemaljeans.ba\nExpires: 2027-11-25T00:00:00Z\nPreferred-Languages: bs, hr, sr, en\nCanonical: https://kemaljeans.ba/.well-known/security.txt\nPolicy: https://kemaljeans.ba/privatnost\n",
  );
});

it("publishes nothing while the shop e-mail is still a placeholder or invalid", () => {
  expect(securityTxt("info@domena.ba (unijeti)", "https://x.ba")).toBeNull();
  expect(securityTxt("", "https://x.ba")).toBeNull();
  expect(securityTxt("a@b.ba\nContact: mailto:evil@x.com", "https://x.ba")).toBeNull();
});
