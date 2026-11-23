"use client";

/** Opens the browser's print dialog (choose a printer or "Save as PDF"). */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-ink">
      Štampaj
    </button>
  );
}
