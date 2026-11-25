"use client";

import Link from "next/link";
import { useActionState } from "react";
import { reportFitAction, type FitReportState } from "@/app/(shop)/narudzba/status/[token]/actions";
import { REPORT_LABEL, type FitFeel } from "@/lib/fit/words";

const ORDER: FitFeel[] = ["usko", "taman", "siroko"];

/** Three answers for one order line; the chosen one stays marked and can be changed. */
export function FitReportForm({ token, lineId, feel, title }: { token: string; lineId: string; feel: FitFeel | null; title: string }) {
  const [state, action, pending] = useActionState<FitReportState, FormData>(reportFitAction, { feel });
  const current = state.feel;
  return (
    <form action={action} aria-label={`Kako Vam stoji: ${title}`}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="lineId" value={lineId} />
      <div className="grid grid-cols-3 gap-1.5" aria-busy={pending}>
        {ORDER.map((f) => (
          <button key={f} type="submit" name="feel" value={f} aria-pressed={current === f} disabled={pending} className="cell text-meta">
            {REPORT_LABEL[f]}
          </button>
        ))}
      </div>
      <p className="mt-2 min-h-5 text-meta-sm text-ink-2" aria-live="polite">
        {state.error ? (
          <span className="text-red">{state.error}</span>
        ) : current ? (
          <>
            Hvala na odgovoru.
            {current !== "taman" && (
              <>
                {" "}
                Treba Vam druga veličina?{" "}
                <Link href="/zamjena-i-povrat" className="link text-ink">
                  Kako ide zamjena
                </Link>
              </>
            )}
          </>
        ) : null}
      </p>
    </form>
  );
}
