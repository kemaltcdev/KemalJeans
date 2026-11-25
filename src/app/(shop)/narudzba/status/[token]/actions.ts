"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import type { FitFeel } from "@/lib/fit/words";
import { CATALOG_TAG } from "@/server/cache-tags";
import { db } from "@/server/db/client";
import { saveFitReport } from "@/server/orders/fit-report";

export type FitReportState = { feel: FitFeel | null; error?: string };

/** "Kako Vam stoji?" on the order status page; works as a plain form without JavaScript. */
export async function reportFitAction(prev: FitReportState, form: FormData): Promise<FitReportState> {
  const token = String(form.get("token") ?? "");
  const r = await saveFitReport(db, {
    token,
    lineId: String(form.get("lineId") ?? ""),
    feel: String(form.get("feel") ?? "") as FitFeel,
  });
  if (!r.ok) return { ...prev, error: r.error };
  revalidateTag(CATALOG_TAG, "max"); // the model's fit feedback changed
  revalidatePath(`/narudzba/status/${token}`);
  return { feel: form.get("feel") as FitFeel };
}
