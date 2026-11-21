import { Suspense } from "react";
import { AdminNav } from "@/components/admin/nav";
import { db } from "@/server/db/client";
import { getAdmin } from "@/server/auth/current";
import { newOrdersCount } from "@/server/admin/dashboard";
import { logoutAction } from "./actions";

/** Panel frame. The shell is static; anything that needs the session streams in behind Suspense. */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:flex">
      <Suspense fallback={<div className="h-14 border-b border-rule lg:h-dvh lg:w-60 lg:border-r lg:border-b-0 lg:bg-stone" />}>
        <AdminNav
          badge={
            <Suspense fallback={null}>
              <NewOrdersBadge />
            </Suspense>
          }
          account={
            <Suspense fallback={null}>
              <Account />
            </Suspense>
          }
        />
      </Suspense>
      <main id="sadrzaj" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}

async function NewOrdersBadge() {
  if (!(await getAdmin())) return null;
  const n = await newOrdersCount(db);
  if (n === 0) return null;
  return (
    <span className="num grid h-5 min-w-5 place-items-center bg-red px-1.5 text-[0.6875rem] font-medium text-paper" aria-label={`${n} novih`}>
      {n}
    </span>
  );
}

async function Account() {
  const admin = await getAdmin();
  if (!admin) return null;
  return (
    <div className="grid gap-2 border-t border-rule pt-4 text-[0.8125rem]">
      <p className="truncate text-ink-2" title={admin.email}>
        {admin.name}
      </p>
      <form action={logoutAction}>
        <button type="submit" className="label link text-ink-3 hover:text-ink">
          Odjava
        </button>
      </form>
    </div>
  );
}
