import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const fromApp = createRequire(new URL("../apps/api/package.json", import.meta.url));
const prisma = fromApp.resolve("prisma/build/index.js");
const schema = fileURLToPath(new URL("../apps/api/prisma/schema.prisma", import.meta.url));
const node = process.env.NODE22_EXECUTABLE || process.execPath;

const result = spawnSync(node, [prisma, "generate", "--schema", schema], {
  stdio: "inherit",
  env: process.env,
});
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
