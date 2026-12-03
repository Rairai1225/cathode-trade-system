import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const { buildAttachmentListWhere } = require("./attachment-api.js");

test("buildAttachmentListWhere includes document library version and uploaded date filters", () => {
  const where = buildAttachmentListWhere(
    new URL(
      "http://127.0.0.1/api/v1/attachments?keyword=单耗&category=单耗依据资料&entityType=Consumption&entityId=consumption-1&isOfficial=true&submittedToCustoms=false&uploadedBy=user-1&fileVersion=V1.0&uploadedAtFrom=2026-06-01&uploadedAtTo=2026-06-13",
    ),
  );

  assert.equal(where.deletedAt, null);
  assert.equal(where.fileCategory, "单耗依据资料");
  assert.equal(where.relatedEntityType, "Consumption");
  assert.equal(where.relatedEntityId, "consumption-1");
  assert.equal(where.isOfficial, true);
  assert.equal(where.submittedToCustoms, false);
  assert.equal(where.uploaderId, "user-1");
  assert.equal(where.fileVersion, "V1.0");
  assert.deepEqual(where.uploadedAt, {
    gte: new Date("2026-06-01T00:00:00.000Z"),
    lte: new Date("2026-06-13T23:59:59.999Z"),
  });
  assert.ok(where.OR.some((condition) => condition.fileName?.contains === "单耗"));
});

test("buildAttachmentListWhere rejects invalid uploaded date filters", () => {
  assert.throws(
    () => buildAttachmentListWhere(new URL("http://127.0.0.1/api/v1/attachments?uploadedAtFrom=not-a-date")),
    /上传日期起始不是有效日期/,
  );
  assert.throws(
    () => buildAttachmentListWhere(new URL("http://127.0.0.1/api/v1/attachments?uploadedAtTo=not-a-date")),
    /上传日期截止不是有效日期/,
  );
});

test("buildAttachmentListWhere supports comma separated category aliases", () => {
  const where = buildAttachmentListWhere(
    new URL("http://127.0.0.1/api/v1/attachments?category=手册备案资料,手册资料"),
  );

  assert.deepEqual(where.fileCategory, { in: ["手册备案资料", "手册资料"] });
});
