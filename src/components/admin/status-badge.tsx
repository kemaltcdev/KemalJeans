import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";

const MARK: Record<OrderStatus, string> = {
  nova: "bg-red",
  potvrdjena: "bg-ink",
  poslana: "bg-ink-3",
  isporucena: "bg-ok",
  otkazana: "bg-ghost",
  vracena: "bg-ghost",
};

/** Status as a small square mark plus its name; red only for "Nova" (needs attention). */
export function StatusBadge({ status }: { status: OrderStatus }) {
  const muted = status === "otkazana" || status === "vracena";
  return (
    <span className={`inline-flex items-center gap-2 text-[0.8125rem] whitespace-nowrap ${muted ? "text-ink-3" : "text-ink"}`}>
      <span aria-hidden="true" className={`block size-1.5 shrink-0 ${MARK[status]}`} />
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
