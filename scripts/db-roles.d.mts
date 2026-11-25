import type { Sql } from "postgres";

/** See db-roles.mjs: creates or updates the shop's least-privilege database role. */
export function ensureAppRole(sql: Sql, opts: { role?: string; password: string }): Promise<void>;
