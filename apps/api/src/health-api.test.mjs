import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildHealthData } from "./health-api.js";

describe("buildHealthData", () => {
  test("returns the PDA health-check fields", () => {
    const data = buildHealthData({
      serverTime: "2026-06-19T10:00:00.000Z",
      environment: "test",
      database: "ok",
    });

    assert.equal(data.serverTime, "2026-06-19T10:00:00.000Z");
    assert.equal(data.appName, "进料加工管理平台");
    assert.equal(data.version, "0.1.0");
    assert.equal(data.environment, "test");
    assert.equal(data.database, "ok");
  });
});
