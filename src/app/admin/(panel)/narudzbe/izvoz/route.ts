import { notFound } from "next/navigation";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/admin/order-status";
import { db } from "@/server/db/client";
import { getAdmin, twoFactorRequired } from "@/server/auth/current";
import { audit } from "@/server/admin/log";
import { ordersCsv, ordersForExport } from "@/server/admin/order-tools";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Orders as a CSV file for Excel (courier, bookkeeping). ?status=, ?od=YYYY-MM-DD, ?do=YYYY-MM-DD (inclusive). */
export async function GET(request: Request) {
  const admin = await getAdmin();
  if (!admin) notFound();
  if (!admin.twoFactor && twoFactorRequired()) notFound();
  const sp = new URL(request.url).searchParams;
  const status = (ORDER_STATUSES as readonly string[]).includes(sp.get("status") ?? "") ? (sp.get("status") as OrderStatus) : undefined;
  const od = sp.get("od");
  const doDan = sp.get("do");
  const from = od && DAY.test(od) ? new Date(`${od}T00:00:00+01:00`) : undefined;
  const to = doDan && DAY.test(doDan) ? new Date(new Date(`${doDan}T00:00:00+01:00`).getTime() + 86_400_000) : undefined;
  const rows = await ordersForExport(db, { status, from, to });
  const csv = ordersCsv(rows);
  // A full customer list leaving the shop: always on record.
  await audit(admin, "izvoz-csv", `${rows.length} narudžbi`, `status: ${status ?? "sve"}, od: ${od ?? "—"}, do: ${doDan ?? "—"}`);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="narudzbe-${status ?? "sve"}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
