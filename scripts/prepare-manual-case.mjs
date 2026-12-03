// Create an opt-in, local synthetic case workspace from source and empty migrations.
import { execFileSync } from "node:child_process";
import { constants, existsSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  realpath,
  rename,
  symlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../", import.meta.url));
const target = process.argv[2] && resolve(process.argv[2]);
if (!target || existsSync(target))
  throw new Error("请选择一个尚不存在的演练目录，已有文件与数据库不能被覆盖");
const dependencies = await realpath(join(source, "node_modules"));
const sameOrigin = process.argv[3] === "--same-origin";
const apiPort = sameOrigin ? null : Number(process.argv[3] || 3027);
if (!sameOrigin && (!Number.isInteger(apiPort) || apiPort < 1024 || apiPort > 65535))
  throw new Error("本机端口无效");
await mkdir(dirname(target), { recursive: true });
const stage = await mkdtemp(
  join(dirname(target), "." + basename(target) + "-"),
);
const api = join(stage, "apps/api");
const web = join(stage, "apps/web");
const environment = { ...process.env, PORTFOLIO_DEMO_DATE: "2026-11-01" };
delete environment.PORTFOLIO_EDITOR_PASSWORD;
delete environment.DATABASE_URL;
async function copy(relative) {
  await cp(join(source, relative), join(stage, relative), { recursive: true });
}

// Keep this case's generated client with its database even if another preview
// upgrades its own schema. The other installed packages are used read-only.
async function prepareCaseDependencies() {
  const local = join(stage, "node_modules");
  await mkdir(join(local, "@prisma"), { recursive: true });
  for (const name of await readdir(dependencies)) {
    if (name === "@prisma" || name === ".prisma") continue;
    await symlink(join(dependencies, name), join(local, name));
  }
  for (const name of await readdir(join(dependencies, "@prisma"))) {
    if (name !== "client") {
      await symlink(join(dependencies, "@prisma", name), join(local, "@prisma", name), "dir");
    }
  }
  const copyOptions = { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE };
  await cp(join(dependencies, "@prisma/client"), join(local, "@prisma/client"), copyOptions);
  if (existsSync(join(dependencies, ".prisma/client"))) {
    await cp(join(dependencies, ".prisma/client"), join(local, ".prisma/client"), copyOptions);
  }
}
try {
  await mkdir(join(api, "prisma"), { recursive: true });
  await mkdir(web, { recursive: true });
  await writeFile(
    join(stage, ".synthetic-manual-case"),
    "local synthetic rehearsal only\n",
    { mode: 0o600 },
  );
  await prepareCaseDependencies();
  for (const path of [
    "package.json",
    "apps/api/src",
    "apps/api/package.json",
    "apps/api/scripts",
    "apps/api/prisma/schema.prisma",
    "apps/api/prisma/migrations",
    "packages/shared",
    "apps/web/src",
    "apps/web/index.html",
    "apps/web/package.json",
    "apps/web/vite.config.js",
  ])
    await copy(path);
  for (const file of await readdir(join(source, "apps/api/prisma"))) {
    if (file.endsWith(".mjs")) await copy("apps/api/prisma/" + file);
  }
  const run = (script) =>
    execFileSync(process.execPath, [script], {
      cwd: api,
      env: environment,
      stdio: "inherit",
    });
  run("scripts/generate.mjs");
  run("prisma/migrate.mjs");
  run("prisma/seed.mjs");
  run("prisma/seed-first-manual-case.mjs");
  execFileSync(
    join(dependencies, ".bin/vite"),
    ["build", "--outDir", join(stage, "site")],
    {
      cwd: web,
      env: {
        ...environment,
        VITE_API_BASE_URL: sameOrigin ? "/api/v1" : `http://127.0.0.1:${apiPort}/api/v1`,
      },
      stdio: "inherit",
    },
  );
  await writeFile(
    join(stage, "case-runtime.json"),
    JSON.stringify(
      { manualId: "case-f01-manual", apiPort, onlyLoopback: true },
      null,
      2,
    ),
  );
  if (!sameOrigin) {
    await cp(
      join(source, "scripts/start-manual-case.mjs"),
      join(stage, "start-manual-case.mjs"),
    );
    await writeFile(
      join(stage, "启动首册案例.command"),
      '#!/bin/zsh\ncd -- "${0:A:h}"\nexec node ./start-manual-case.mjs . --open\n',
      { mode: 0o755 },
    );
  }
  await rename(stage, target);
  console.log("已建独立演练目录", target);
} catch (error) {
  console.error("创建失败。仅本次临时目录含诊断现场", stage);
  throw error;
}
