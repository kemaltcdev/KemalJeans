"use client";

import { chatLinks } from "@/lib/shop/chat";
import { useSettings } from "./settings-context";

/**
 * "Pitajte nas" on Viber or WhatsApp, for the shopper who wants to ask a person before a
 * cash-on-delivery order. Hidden until the owner enters a number in Podešavanja.
 */
export function ChatAsk({ about, className = "" }: { about?: string; className?: string }) {
  const { chatPhone } = useSettings();
  if (!chatPhone) return null;
  const links = chatLinks(chatPhone, about ? `Dobar dan, pitanje za ${about}: ` : "Dobar dan, ");
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.875rem] ${className}`}>
      <span className="text-ink-2">Pitajte nas prije narudžbe:</span>
      <a href={links.viber} className="link">
        Viber
      </a>
      <a href={links.whatsapp} target="_blank" rel="noopener" className="link">
        WhatsApp
      </a>
    </div>
  );
}
