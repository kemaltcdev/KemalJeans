/**
 * Isolated server for Playwright: test database, fixed admin login path, its own build
 * directory (.next-e2e) and port, so end-to-end runs never touch development data.
 */
import { spawn } from "node:child_process";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const port = process.env.E2E_PORT ?? "3100";
const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL_TEST,
  ADMIN_LOGIN_PATH: process.env.E2E_ADMIN_PATH ?? "/ulaz-e2e-test",
  // every test order comes from this machine
  ORDER_LIMIT_PER_IP: "1000",
  ORDER_LIMIT_OPEN_PER_PHONE: "1000",
  NEXT_DIST_DIR: ".next-e2e",
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
  RESEND_API_KEY: "",
  NODE_ENV: "production",
  // the e2e admin signs in with a password only; production requires two-step login
  ADMIN_REQUIRE_2FA: "false",
  PWNED_PASSWORDS: "off",
};

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { env, stdio: "inherit", shell: process.platform === "win32" });
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(" ")} → ${code}`))));
  });
}

await run("npx", ["tsx", "--conditions=react-server", "scripts/e2e-prepare.ts"]);
await run("npx", ["next", "build"]);
await run("npx", ["next", "start", "-p", port]);
