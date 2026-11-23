import "server-only";
import { after } from "next/server";
import { db } from "./db/client";
import { sendMail } from "./mail";
import { dispatchStockAlerts } from "./stock-alerts";

/**
 * After a change that may have put stock back (stock table, product save, cancel/return,
 * exchange), e-mails shoppers waiting for those sizes. Runs after the response is sent.
 */
export function notifyRestockedAfterResponse() {
  after(async () => {
    try {
      await dispatchStockAlerts(db, sendMail);
    } catch (e) {
      console.error("[obavijesti] slanje nije uspjelo:", e instanceof Error ? e.message : e);
    }
  });
}
