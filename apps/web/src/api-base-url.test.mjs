import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildHealthUrlFromApiBaseUrl, resolveApiBaseUrl } from "./api-base-url.mjs";

describe("resolveApiBaseUrl", () => {
  test("prefers configured VITE API base URL", () => {
    const result = resolveApiBaseUrl({
      configuredBaseUrl: " http://api.example.test/api/v1/ ",
      location: { protocol: "http:", hostname: "192.0.2.30" },
    });

    assert.equal(result, "http://api.example.test/api/v1");
  });

  test("uses current page hostname when no API base URL is configured", () => {
    const result = resolveApiBaseUrl({
      configuredBaseUrl: "",
      location: { protocol: "http:", hostname: "192.0.2.30" },
    });

    assert.equal(result, "http://192.0.2.30:3001/api/v1");
  });

  test("uses localhost for local browser access without forcing PDA to 127.0.0.1", () => {
    const result = resolveApiBaseUrl({
      location: { protocol: "http:", hostname: "localhost" },
    });

    assert.equal(result, "http://localhost:3001/api/v1");
  });
});

describe("buildHealthUrlFromApiBaseUrl", () => {
  test("builds the PDA health alias from the API origin", () => {
    assert.equal(
      buildHealthUrlFromApiBaseUrl("http://192.0.2.30:3001/api/v1"),
      "http://192.0.2.30:3001/api/health",
    );
  });
});
