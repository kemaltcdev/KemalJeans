import { expect, test } from "vitest";
import { analyticsConfig } from "./analytics";

test("statistics stay off unless configured; Plausible or Umami when set", () => {
  expect(analyticsConfig({})).toBeNull();
  expect(analyticsConfig({ NEXT_PUBLIC_PLAUSIBLE_DOMAIN: "kemal.ba" })).toEqual({ kind: "plausible", domain: "kemal.ba", src: "https://plausible.io/js/script.js" });
  expect(analyticsConfig({ NEXT_PUBLIC_UMAMI_SRC: "https://u.example/script.js" })).toBeNull();
  expect(analyticsConfig({ NEXT_PUBLIC_UMAMI_SRC: "https://u.example/script.js", NEXT_PUBLIC_UMAMI_ID: "abc" })).toEqual({ kind: "umami", src: "https://u.example/script.js", id: "abc" });
});
