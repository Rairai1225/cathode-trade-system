import { execFileSync } from "node:child_process";

export const DEV_PORTS = [
  { port: 3000, name: "web" },
  { port: 3001, name: "api" },
  { port: 3002, name: "legacy web temp" },
  { port: 3100, name: "legacy smoke temp" },
];

export function readListeningProcesses(port) {
  try {
    const output = execFileSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });

    return parseLsofOutput(output, port);
  } catch (error) {
    if (error.code === "ENOENT") {
      return { unavailable: true, rows: [] };
    }

    if (error.status === 1) {
      return { unavailable: false, rows: [] };
    }

    throw error;
  }
}

export function parseLsofOutput(output, port) {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const rows = lines
    .slice(1)
    .map((line) => {
      const parts = line.split(/\s+/);
      return {
        command: parts[0] || "",
        pid: Number(parts[1] || 0),
        port,
        name: parts.slice(8).join(" ") || `TCP *:${port}`,
      };
    })
    .filter((row) => row.command && Number.isInteger(row.pid) && row.pid > 0);

  return { unavailable: false, rows };
}

export function readAllDevPortProcesses() {
  const results = [];
  let lsofUnavailable = false;

  for (const target of DEV_PORTS) {
    const result = readListeningProcesses(target.port);
    if (result.unavailable) {
      lsofUnavailable = true;
    }
    results.push({ ...target, ...result });
  }

  return { lsofUnavailable, results };
}

export function formatPortRows(rows) {
  return rows.map((row) => `${row.command}\tPID ${row.pid}\t${row.name}`).join("\n");
}
