import database from "../src/db.js";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

const migrationsDir = "prisma/migrations";
const databaseFile = "prisma/dev.db";
const { prisma } = database;

function splitSql(sql) {
  return sql
    .replace(/^--.*$/gm, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function tableExists(tableName) {
  const rows = await prisma.$queryRawUnsafe(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    tableName,
  );
  return rows.length > 0;
}

async function hasMigration(name, db = prisma) {
  const rows = await db.$queryRawUnsafe(
    'SELECT name FROM "_local_migrations" WHERE name = ?',
    name,
  );
  return rows.length > 0;
}

async function markMigration(name, db = prisma) {
  await db.$executeRawUnsafe(
    'INSERT OR IGNORE INTO "_local_migrations" ("name", "appliedAt") VALUES (?, CURRENT_TIMESTAMP)',
    name,
  );
}

async function applyMigration(name, filePath) {
  const sql = readFileSync(filePath, "utf8");
  const statements = splitSql(sql);

  const applied = await prisma.$transaction(async (db) => {
    if (await hasMigration(name, db)) return false;
    for (const statement of statements) await db.$executeRawUnsafe(statement);
    await markMigration(name, db);
    return true;
  }, { timeout: 120000 });
  if (applied) console.log(`已应用迁移：${name}`);
}

async function main() {
  mkdirSync(dirname(databaseFile), { recursive: true });
  mkdirSync(migrationsDir, { recursive: true });

  await prisma.$executeRawUnsafe(
    'CREATE TABLE IF NOT EXISTS "_local_migrations" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  );

  const migrationNames = readdirSync(migrationsDir)
    .filter((name) => existsSync(join(migrationsDir, name, "migration.sql")))
    .sort();

  if (await tableExists("users")) {
    await markMigration("20260529002000_init_p0");
  }

  for (const name of migrationNames) {
    if (await hasMigration(name)) continue;
    await applyMigration(name, join(migrationsDir, name, "migration.sql"));
  }

  console.log(`SQLite 数据库已就绪：${databaseFile}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
