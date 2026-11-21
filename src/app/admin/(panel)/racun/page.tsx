import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { listSessions } from "@/server/auth/account";
import { formatOrderTime } from "@/lib/admin/order-status";
import { PageHead } from "@/components/admin/page-head";
import { PasswordForm, SessionButtons } from "@/components/admin/account-forms";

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

/** "Chrome na Windowsu" style description from a user agent, for the session list. */
function device(ua: string | null) {
  if (!ua) return "Nepoznat uređaj";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Preglednik";
  const os = /Android/.test(ua) ? "Androidu" : /iPhone|iPad/.test(ua) ? "iPhoneu" : /Windows/.test(ua) ? "Windowsu" : /Mac OS/.test(ua) ? "Macu" : /Linux/.test(ua) ? "Linuxu" : "uređaju";
  return `${browser} na ${os}`;
}

async function Account() {
  const admin = await requireAdmin();
  const sessions = await listSessions(db, admin.id);
  const now = new Date();
  return (
    <div className="mt-8 grid gap-12">
      <section className="grid gap-5 border-t border-ink pt-5">
        <div>
          <h2 className="text-[1.125rem] font-medium">{admin.name}</h2>
          <p className="text-[0.875rem] text-ink-3">{admin.email}</p>
        </div>
        <PasswordForm />
      </section>

      <section className="grid gap-5 border-t border-ink pt-5">
        <h2 className="text-[1.125rem] font-medium">Prijavljeni uređaji</h2>
        <ul className="border-t border-rule">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule py-3">
              <span>
                {device(s.userAgent)}
                {s.id === admin.sessionId && <span className="ml-2 text-[0.8125rem] text-ok">ovaj uređaj</span>}
              </span>
              <span className="num text-[0.8125rem] text-ink-3">
                Zadnja aktivnost {formatOrderTime(s.lastSeenAt, now)} · prijava {formatOrderTime(s.createdAt, now)}
              </span>
            </li>
          ))}
        </ul>
        <SessionButtons others={sessions.filter((s) => s.id !== admin.sessionId).length} />
        <p className="text-[0.8125rem] text-ink-3">Sesija ističe nakon 12 sati bez aktivnosti, a najkasnije nakon 7 dana.</p>
      </section>
    </div>
  );
}
