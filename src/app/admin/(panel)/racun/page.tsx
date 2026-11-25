import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin, twoFactorRequired } from "@/server/auth/current";
import { listSessions } from "@/server/auth/account";
import { formatOrderTime } from "@/lib/admin/order-status";
import { PageHead } from "@/components/admin/page-head";
import { device } from "@/lib/admin/device";
import { PasswordForm, SessionButtons, TwoFactor } from "@/components/admin/account-forms";
import { eq } from "drizzle-orm";
import { adminUsers } from "@/server/db/schema";

export const metadata: Metadata = { title: "Račun" };

export default function AccountPage() {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead title="Račun" />
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Account />
      </Suspense>
    </div>
  );
}


async function Account() {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  const sessions = await listSessions(db, admin.id);
  const [tf] = await db.select({ on: adminUsers.totpSecret }).from(adminUsers).where(eq(adminUsers.id, admin.id)).limit(1);
  const now = new Date();
  return (
    <div className="mt-8 grid gap-12">
      <section className="grid gap-5 border-t border-ink pt-5">
        <div>
          <h2 className="text-[1.125rem] font-medium">{admin.name}</h2>
          <p className="text-meta text-ink-3">{admin.email}</p>
        </div>
        <PasswordForm />
      </section>

      <section className="grid gap-5 border-t border-ink pt-5">
        <h2 className="text-[1.125rem] font-medium">Dvostruka provjera</h2>
        {!tf?.on && twoFactorRequired() && (
          <p role="alert" className="flex max-w-xl items-start gap-2 border border-red/40 bg-stone px-4 py-3 text-meta">
            <span aria-hidden="true" className="mt-1.5 block size-1.5 shrink-0 bg-red" />
            Prije rada u adminu uključite dvostruku provjeru. Dok nije uključena, otvara se samo ova stranica.
          </p>
        )}
        <TwoFactor enabled={Boolean(tf?.on)} />
      </section>
      <section className="grid gap-5 border-t border-ink pt-5">
        <h2 className="text-[1.125rem] font-medium">Prijavljeni uređaji</h2>
        <ul className="border-t border-rule">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule py-3">
              <span>
                {device(s.userAgent)}
                {s.id === admin.sessionId && <span className="ml-2 text-meta-sm text-ok">ovaj uređaj</span>}
              </span>
              <span className="num text-meta-sm text-ink-3">
                Zadnja aktivnost {formatOrderTime(s.lastSeenAt, now)} · prijava {formatOrderTime(s.createdAt, now)}
              </span>
            </li>
          ))}
        </ul>
        <SessionButtons others={sessions.filter((s) => s.id !== admin.sessionId).length} />
        <p className="text-meta-sm text-ink-3">Sesija ističe nakon 12 sati bez aktivnosti, a najkasnije nakon 7 dana.</p>
      </section>
    </div>
  );
}
