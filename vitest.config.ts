import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/server/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    globalSetup: ["src/server/test/global-setup.ts"],
    // Database tests share one test database; run files one after another.
    fileParallelism: false,
    // Anything that imports the app `db` talks to the test database.
    env: { DATABASE_URL: process.env.DATABASE_URL_TEST ?? "", PWNED_PASSWORDS: "off" },
  },
});
