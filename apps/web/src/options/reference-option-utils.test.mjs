import assert from "node:assert/strict";
import test from "node:test";
import {
  buildReferenceSessionKey,
  mergeReferenceOptions,
  shouldLoadReferenceDirectory,
} from "./reference-option-utils.mjs";

test("reference options merge nested context summaries by id and keep latest fields", () => {
  const result = mergeReferenceOptions(
    [{ id: "a", name: "old" }],
    [[{ id: "b", name: "second" }], { id: "a", code: "A-01", name: "new" }],
    null,
  );
  assert.deepEqual(result, [
    { id: "a", name: "new", code: "A-01" },
    { id: "b", name: "second" },
  ]);
});

test("directory loading requires action, directory permission, path, and an empty cache", () => {
  const base = { allowed: true, canReadDirectory: true, loaded: false, loading: false, requestPath: "/suppliers" };
  assert.equal(shouldLoadReferenceDirectory(base), true);
  assert.equal(shouldLoadReferenceDirectory({ ...base, allowed: false }), false);
  assert.equal(shouldLoadReferenceDirectory({ ...base, canReadDirectory: false }), false);
  assert.equal(shouldLoadReferenceDirectory({ ...base, loaded: true }), false);
  assert.equal(shouldLoadReferenceDirectory({ ...base, loading: true }), false);
  assert.equal(shouldLoadReferenceDirectory({ ...base, requestPath: "" }), false);
});

test("reference session key changes with user role and directory permission", () => {
  const access = { user: { id: "u1", roleCode: "admin" } };
  assert.notEqual(
    buildReferenceSessionKey(access, "page.suppliers", true),
    buildReferenceSessionKey(access, "page.suppliers", false),
  );
  assert.notEqual(
    buildReferenceSessionKey(access, "page.suppliers", true),
    buildReferenceSessionKey({ user: { id: "u2", roleCode: "quality" } }, "page.suppliers", true),
  );
});
