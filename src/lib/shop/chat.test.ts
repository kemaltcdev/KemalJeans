import { expect, test } from "vitest";
import { chatLinks, normalizeChatPhone } from "./chat";

test("a BiH number in any common form becomes an international number", () => {
  expect(normalizeChatPhone("061 234 567")).toBe("38761234567");
  expect(normalizeChatPhone("+387 61 234-567")).toBe("38761234567");
  expect(normalizeChatPhone("00387 61/234 567")).toBe("38761234567");
  expect(normalizeChatPhone("abc")).toBeNull();
  expect(normalizeChatPhone("")).toBeNull();
});

test("Viber and WhatsApp links open a chat with the shop, WhatsApp with the model already named", () => {
  const l = chatLinks("061 234 567", "Pitanje za Halden Aksel W32");
  expect(l.viber).toBe("viber://chat?number=%2B38761234567");
  expect(l.whatsapp).toBe("https://wa.me/38761234567?text=Pitanje%20za%20Halden%20Aksel%20W32");
});
