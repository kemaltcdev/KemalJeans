"use client";

import { useActionState, useRef } from "react";
import { bulkStatusAction, type BulkState } from "@/app/admin/(panel)/narudzbe/actions";

/**
 * Wraps the order list in one form: tick orders, then move them one status step or open
 * their packing slips for printing. The row checkboxes are plain inputs named "ids".
 */
export function BulkOrders({ children }: { children: React.ReactNode }) {
  const [state, action, pending] = useActionState<BulkState, FormData>(bulkStatusAction, null);
  const form = useRef<HTMLFormElement>(null);

  function openSlips() {
    const ids = new FormData(form.current!).getAll("ids").map(String);
    if (ids.length === 0) return;
    window.open(`/admin/otpremnice?ids=${ids.join(",")}`, "_blank", "noopener");
  }

  return (
    <form ref={form} action={action}>
      <div className="flex flex-wrap items-center gap-2 border-t border-ink py-3">
        <label className="sr-only" htmlFor="bulk-to">
          Novi status za označene
        </label>
        <select id="bulk-to" name="to" defaultValue="" className="min-h-10 border border-rule bg-paper px-2 text-[0.875rem]">
          <option value="" disabled>
            Označene: novi status…
          </option>
          <option value="potvrdjena">Potvrđena</option>
          <option value="poslana">Poslana</option>
          <option value="isporucena">Isporučena</option>
        </select>
        <button type="submit" disabled={pending} className="btn btn-ink min-h-10 px-4 disabled:bg-ink/70">
          {pending ? "Mijenjam…" : "Primijeni"}
        </button>
        <button type="button" onClick={openSlips} className="btn btn-line min-h-10 px-4">
          Otpremnice za označene
        </button>
        {state && (
          <p role={state.ok ? "status" : "alert"} className={`basis-full text-[0.875rem] ${state.ok ? "text-ok" : "text-red"}`}>
            {state.text}
          </p>
        )}
      </div>
      {children}
    </form>
  );
}
