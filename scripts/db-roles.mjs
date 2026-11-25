/**
 * Least privilege for the running shop. Migrations run as the database owner; the shop itself
 * connects as its own role (default "kemal_app") that may only read and write rows:
 * - no CREATE / ALTER / DROP / TRUNCATE (cannot change or wipe the database structure);
 * - append-only admin activity log (no UPDATE / DELETE on admin_audit);
 * - no access to the migration history (schema "drizzle") and no role management.
 * Idempotent: runs after every migration (scripts/migrate.mjs). Plain JS with no dependencies
 * beyond the postgres client, so it ships in the small runtime image.
 *
 * @param {import("postgres").Sql} sql  connection as the database owner
 * @param {{ role?: string; password: string }} opts
 */
export async function ensureAppRole(sql, { role = "kemal_app", password }) {
  if (!/^[a-z_][a-z0-9_]{0,40}$/.test(role)) throw new Error(`Neispravan naziv uloge baze: ${role}`);
  if (typeof password !== "string" || password.length < 16) throw new Error("Lozinka za ulogu baze mora imati najmanje 16 znakova (APP_DB_PASSWORD).");

  const [{ exists }] = await sql`select exists (select 1 from pg_roles where rolname = ${role}) as exists`;
  // Identifiers and the password are sent as parameters and quoted by PostgreSQL's own
  // format(%I identifier, %L literal); the templates themselves are constants in this file.
  const run = async (template, ...args) => {
    const params = args.map((_, i) => `$${i + 2}::text`).join(", ");
    const [{ q }] = await sql.unsafe(`select format($1${params ? ", " + params : ""}) as q`, [template, ...args]);
    await sql.unsafe(q);
  };

  if (!exists) await run("CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION", role);
  await run("ALTER ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION PASSWORD %L", role, password);

  const [{ db }] = await sql`select current_database() as db`;
  await run("GRANT CONNECT ON DATABASE %I TO %I", db, role);
  await run("GRANT USAGE ON SCHEMA public TO %I", role);
  await run("REVOKE CREATE ON SCHEMA public FROM %I", role);
  await run("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
  await run("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I", role);
  await run("GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO %I", role);
  // Tables and sequences that future migrations create get the same rights automatically.
  await run("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I", role);
  await run("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I", role);

  const [{ audit }] = await sql`select to_regclass('public.admin_audit') is not null as audit`;
  if (audit) await run("REVOKE UPDATE, DELETE, TRUNCATE ON public.admin_audit FROM %I", role);
  const [{ drizzle }] = await sql`select exists (select 1 from pg_namespace where nspname = 'drizzle') as drizzle`;
  if (drizzle) await run("REVOKE ALL ON SCHEMA drizzle FROM %I", role);
}
