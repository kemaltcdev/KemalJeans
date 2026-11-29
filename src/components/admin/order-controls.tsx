"use client";

import { useActionState, useState } from "react";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";
import { changeStatusAction, recordExchangeAction, saveNoteAction, type FormState, blockPhoneAction, unblockPhoneAction } from "@/app/admin/(panel)/narudzbe/actions";

const INIT: FormState = { ok: false, error: null };

const VERB: Record<OrderStatus, string> = {
  nova: "Vrati u Nova",
  potvrdjena: "Potvrdi narudžbu",
  poslana: "Označi kao poslano",
  isporucena: "Označi kao isporučeno",
  otkazana: "Otkaži narudžbu",
  vracena: "Označi kao vraćeno",
};

function Message({ state, okText }: { state: FormState; okText?: string }) {
  if (state.error)
    return (
      <p role="alert" className="flex items-center gap-2 text-meta-sm text-red">
        <span aria-hidden="true" className="block size-1.5 shrink-0 bg-red" />
        {state.error}
      </p>
    );
  if (state.ok && okText)
    return (
      <p role="status" className="text-meta-sm text-ok">
        {okText}
      </p>
    );
  return null;
}

/** One form per allowed next status; cancel/return also offer putting the pieces back on stock. */
export function StatusControls({ orderId, next }: { orderId: string; next: OrderStatus[] }) {
  const [state, action, pending] = useActionState(changeStatusAction, INIT);
  if (next.length === 0) return <p className="text-meta text-ink-3">Narudžba je završena; status se više ne mijenja.</p>;
  const forward = next.filter((s) => s !== "otkazana" && s !== "vracena");
  const back = next.filter((s) => s === "otkazana" || s === "vracena");
  return (
    <div className="grid gap-4">
      {forward.map((s) => (
        <form key={s} action={action}>
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="to" value={s} />
          <button type="submit" disabled={pending} className="btn btn-ink w-full">
            {VERB[s]}
          </button>
        </form>
      ))}
      {back.map((s) => (
        <form key={s} action={action} className="grid gap-3 border border-rule p-4">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="to" value={s} />
          <label className="flex items-start gap-3 text-meta">
            <input type="checkbox" name="restock" defaultChecked className="mt-0.5 size-4 shrink-0 accent-ink" />
            <span>
              Vrati komade na zalihe
              <span className="block text-meta-sm text-ink-3">Isključite ako je roba oštećena ili se ne vraća u prodaju.</span>
            </span>
          </label>
          <button type="submit" disabled={pending} className="btn btn-line w-full">
            {VERB[s]}
          </button>
        </form>
      ))}
      <Message state={state} />
      <p className="text-caption text-ink-3">Sljedeći korak: {next.map((s) => ORDER_STATUS_LABEL[s]).join(" ili ")}.</p>
    </div>
  );
}

export function NoteForm({ orderId, note }: { orderId: string; note: string }) {
  const [state, action, pending] = useActionState(saveNoteAction, INIT);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <label htmlFor="admin-note" className="label text-ink-3">
        Interna napomena
      </label>
      <textarea
        id="admin-note"
        name="note"
        defaultValue={note}
        rows={3}
        maxLength={2000}
        className="w-full resize-y border border-line bg-paper px-3 py-2.5 text-body-sm outline-none focus:border-ink"
        aria-describedby="admin-note-hint"
      />
      <p id="admin-note-hint" className="text-caption text-ink-3">
        Vidi je samo admin, ne kupac.
      </p>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="btn btn-line">
          Sačuvaj napomenu
        </button>
        <Message state={state} okText="Sačuvano." />
      </div>
    </form>
  );
}

export type SizeOption = { size: string; length?: string; stock: number; label: string };

/** Records a size exchange for one line; offered sizes are this model's other sizes in the same colour. */
export function ExchangeForm({ orderLineId, options }: { orderLineId: string; options: SizeOption[] }) {
  const [state, action, pending] = useActionState(recordExchangeAction, INIT);
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="label link text-ink-3 hover:text-ink">
        Zamjena veličine
      </button>
    );
  return (
    <form action={action} className="mt-3 grid gap-4 border border-rule bg-stone p-4">
      <input type="hidden" name="orderLineId" value={orderLineId} />
      <div className="grid gap-1.5">
        <label htmlFor={`t-${orderLineId}`} className="label text-ink-3">
          Nova veličina
        </label>
        <select id={`t-${orderLineId}`} name="target" required defaultValue="" className="min-h-11 border border-line bg-paper px-3 text-body-sm">
          <option value="" disabled>
            Izaberite
          </option>
          {options.map((o) => (
            <option key={`${o.size}|${o.length ?? ""}`} value={`${o.size}|${o.length ?? ""}`}>
              {o.label} · {o.stock === 0 ? "nema na stanju" : `${o.stock} kom.`}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="grid gap-2">
        <legend className="label mb-1 text-ink-3">Razlog</legend>
        {[
          ["premalo", "Premalo"],
          ["preveliko", "Preveliko"],
          ["drugo", "Drugo"],
        ].map(([v, l]) => (
          <label key={v} className="flex items-center gap-3 text-body-sm">
            <input type="radio" name="reason" value={v} required className="size-4 accent-ink" />
            {l}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-1.5">
        <label htmlFor={`n-${orderLineId}`} className="label text-ink-3">
          Napomena (neobavezno)
        </label>
        <input id={`n-${orderLineId}`} name="note" maxLength={500} className="field-input" />
      </div>
      <label className="flex items-start gap-3 text-meta">
        <input type="checkbox" name="adjustStock" defaultChecked className="mt-0.5 size-4 shrink-0 accent-ink" />
        <span>
          Ispravi zalihe
          <span className="block text-meta-sm text-ink-3">Nova veličina −1 komad, vraćena +1 komad.</span>
        </span>
      </label>
      <Message state={state} okText="Zamjena je zabilježena." />
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="btn btn-ink">
          Zabilježi zamjenu
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-line">
          Odustani
        </button>
      </div>
    </form>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="label link text-ink-3 hover:text-ink"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? "Kopirano" : label}
    </button>
  );
}

/** Block or unblock the order's phone number for online orders. */
export function PhoneBlock({ orderId, blocked }: { orderId: string; blocked: boolean }) {
  // Two forms, so a "blocked" message never lingers beside the unblock button (and back).
  return blocked ? <UnblockPhone orderId={orderId} /> : <BlockPhone orderId={orderId} />;
}

function UnblockPhone({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(unblockPhoneAction, INIT);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <button type="submit" disabled={pending} className="btn btn-line">
        Odblokiraj broj
      </button>
      <Message state={state} okText="Broj je odblokiran." />
    </form>
  );
}

function BlockPhone({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(blockPhoneAction, INIT);
  return (
    <details className="text-meta">
      <summary className="cursor-pointer text-ink-2">Blokiraj ovaj broj</summary>
      <form action={action} className="mt-3 grid gap-3">
        <input type="hidden" name="orderId" value={orderId} />
        <label htmlFor="block-reason" className="label text-ink-3">
          Razlog (vidi ga samo admin)
        </label>
        <input
          id="block-reason"
          name="reason"
          maxLength={200}
          placeholder="npr. nije preuzeo paket"
          className="min-h-11 w-full border border-line bg-paper px-3 text-body-sm outline-none focus:border-ink"
        />
        <p className="text-caption text-ink-3">S ovog broja se više ne može naručiti preko stranice; kupcu piše da nazove.</p>
        <div className="flex items-center gap-4">
          <button type="submit" disabled={pending} className="btn btn-line">
            Blokiraj
          </button>
          <Message state={state} okText="Broj je blokiran." />
        </div>
      </form>
    </details>
  );
}
