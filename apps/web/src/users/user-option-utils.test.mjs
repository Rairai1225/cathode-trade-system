import assert from "node:assert/strict";
import test from "node:test";
import { mergeUserOptions, shouldLoadUserDirectory } from "./user-option-utils.mjs";

test("context users merge recursively and keep the latest summary by id", () => {
  const users = mergeUserOptions(
    { id: "u1", name: "旧名称" },
    [{ id: "u2", name: "用户二" }, [{ id: "u1", name: "用户一", email: "u1@example.test" }]],
    null,
  );
  assert.deepEqual(users, [
    { id: "u1", name: "用户一", email: "u1@example.test" },
    { id: "u2", name: "用户二" },
  ]);
});

test("full user directory loads only for an allowed manager and only once", () => {
  assert.equal(shouldLoadUserDirectory({ allowed: true, canManageUsers: true, loaded: false, loading: false }), true);
  assert.equal(shouldLoadUserDirectory({ allowed: false, canManageUsers: true, loaded: false, loading: false }), false);
  assert.equal(shouldLoadUserDirectory({ allowed: true, canManageUsers: false, loaded: false, loading: false }), false);
  assert.equal(shouldLoadUserDirectory({ allowed: true, canManageUsers: true, loaded: true, loading: false }), false);
  assert.equal(shouldLoadUserDirectory({ allowed: true, canManageUsers: true, loaded: false, loading: true }), false);
});
