import { expect, test } from "vitest";
import { likeTerm } from "./like";

test("wildcards typed in admin search are taken literally", () => {
  expect(likeTerm("50%")).toBe("%50\\%%");
  expect(likeTerm("a_b")).toBe("%a\\_b%");
  expect(likeTerm("Lino")).toBe("%Lino%");
});
