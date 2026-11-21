import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export function createDb(url: string) {
  const client = postgres(url, { max: 10, idle_timeout: 20, onnotice: () => {} });
  return drizzle(client, { schema, casing: "snake_case" });
}

export type DB = ReturnType<typeof createDb>;
/** A transaction handle; every data function accepts either. */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DbOrTx = DB | Tx;

// One pool per process, also across dev hot reloads.
const g = globalThis as unknown as { __kjDb?: DB };

function connect(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL nije postavljen (vidi .env.example).");
  return (g.__kjDb ??= createDb(url));
}

/** The application database (from DATABASE_URL). Connects on first use. */
export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    const real = connect();
    const v = Reflect.get(real, prop, real);
    return typeof v === "function" ? v.bind(real) : v;
  },
});
