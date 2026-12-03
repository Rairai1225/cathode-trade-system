import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const apiRoot = join(scriptDir, "..");
const repoRoot = join(apiRoot, "..", "..");
const schemaPath = join(apiRoot, "prisma", "schema.prisma");
const generatedSchemaPath = join(repoRoot, "node_modules", ".prisma", "client", "schema.prisma");
const prismaCliPath = join(repoRoot, "node_modules", "prisma", "build", "index.js");

function normalizeSchema(value) {
  return value.replace(/\s+/g, "");
}

function generatedClientIsCurrent() {
  if (!existsSync(schemaPath) || !existsSync(generatedSchemaPath)) return false;
  const sourceSchema = normalizeSchema(readFileSync(schemaPath, "utf8"));
  const generatedSchema = normalizeSchema(readFileSync(generatedSchemaPath, "utf8"));
  return sourceSchema === generatedSchema;
}

if (generatedClientIsCurrent()) {
  console.log("Prisma Client 已是最新，无需重新生成。");
  process.exit(0);
}

if (!existsSync(prismaCliPath)) {
  console.error("缺少 Prisma CLI，请先执行 npm install。");
  process.exit(1);
}

const result = spawnSync("node", [prismaCliPath, "generate", "--schema", "prisma/schema.prisma"], {
  cwd: apiRoot,
  encoding: "utf8",
  env: {
    ...process.env,
    CHECKPOINT_DISABLE: "1",
    PRISMA_HIDE_UPDATE_MESSAGE: "1",
    XDG_CACHE_HOME: join(apiRoot, ".cache"),
  },
  timeout: 120_000,
});

process.stdout.write(result.stdout || "");
process.stderr.write(result.stderr || "");

if (result.error) {
  if (result.error.code === "ETIMEDOUT") {
    console.error("Prisma Client 生成超时。请稍后重试 npm run db:generate。");
  } else {
    console.error(result.error.message);
  }
  process.exit(1);
}

process.exit(result.status || 0);
