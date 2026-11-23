/** "061 234 567", "+387 61 234 567", "00387..." → "38761234567"; null when it is not a phone number. */
export function normalizeChatPhone(input: string): string | null {
  let d = input.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `387${d.slice(1)}`;
  return /^\d{9,15}$/.test(d) ? d : null;
}

/** Chat links for the shop's Viber/WhatsApp number; `text` pre-fills the WhatsApp message. */
export function chatLinks(phone: string, text?: string) {
  const n = normalizeChatPhone(phone) ?? "";
  return {
    viber: `viber://chat?number=${encodeURIComponent(`+${n}`)}`,
    whatsapp: `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`,
  };
}
