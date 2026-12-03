import assert from "node:assert/strict";
import test from "node:test";

import { assaysFromReports, buildReview } from "./production-material-review-api.js";

function assay(id, name, value, extra = {}) {
  return { id, itemName: name, measuredValue: value, unit: "%", ...extra };
}

const report = {
  id: "quality-1",
  reportNo: "SIM-QC",
  inspectionStatus: "已完成",
  batchCodeId: "batch-1",
  items: [
    assay("wet", "镍元素含量（湿基）", "12.5"),
    assay("dry", "Ni 含量（干基）", "12.5"),
    assay("water", "游离水分", "20"),
  ],
};
const proofs = Object.fromEntries(["stock", "allocation", "recovery", "loss"].map((key) => [key, `proof-${key}`]));

function context(overrides = {}) {
  return {
    productionNo: "SIM-PROD",
    materialId: "raw-1",
    materialName: "演示料",
    manualId: "manual-1",
    consumptionId: "rule-1",
    version: "V2",
    inputKg: 40,
    assays: assaysFromReports([report]),
    attachments: Object.values(proofs).map((id) => ({ id, version: "v1" })),
    issues: [],
    movements: [{ movementNo: "SIM-IN" }],
    outputs: [{ movementNo: "SIM-OUT" }],
    ...overrides,
  };
}

function review(overrides = {}) {
  return {
    status: "reviewed",
    assayId: "wet",
    scopeConfirmed: true,
    values: { openingKg: 1, closingKg: 1, productKg: 2, recoveredKg: 1, confirmedLossKg: 0 },
    evidence: { ...proofs },
    note: "内部测试按同一批次和同一元素口径分摊。",
    ...overrides,
  };
}

function rejected(action) {
  assert.throws(action, (error) => error.statusCode === 400 && error.code === "MATERIAL_REVIEW_INVALID");
}

test("wet assay uses as-received mass and dry assay uses moisture from its own report exactly once", () => {
  const sameBatch = context();
  const wet = buildReview(sameBatch, review());
  const dry = buildReview(sameBatch, review({ assayId: "dry" }));

  assert.equal(wet.source.nickelKg, 5);
  assert.equal(wet.pendingKg, 2);
  assert.equal(wet.source.moistureItemId, null);
  assert.equal(dry.source.nickelKg, 4);
  assert.equal(dry.pendingKg, 1);
  assert.equal(dry.source.moistureItemId, "water");
  assert.equal(dry.basis, "kg Ni");
  assert.equal(dry.values.confirmedLossKg, 0);
  assert.equal(dry.source.movements[0].movementNo, "SIM-IN");
  assert.equal(dry.evidence.allocation.version, "v1");
});

test("ambiguous bases, invalid rates and unreviewable QC items do not provide evidence", () => {
  const items = [
    assay("both", "镍含量（湿基 / 干基）", 10),
    assay("unknown-basis", "镍元素含量", 10),
    assay("too-high", "镍含量（湿基）", 110),
    assay("wrong-unit", "镍含量（湿基）", 12, { unit: "g" }),
    assay("deleted", "镍含量（湿基）", 12, { deletedAt: new Date(0) }),
    assay("disabled", "镍含量（湿基）", 12, { status: "停用" }),
    assay("dry-without-water", "镍含量（干基）", 12),
    assay("other-element", "铁含量（湿基）", 12),
  ];
  assert.deepEqual(assaysFromReports([{ ...report, items }, { ...report, status: "停用" }, { ...report, inspectionStatus: "待复核" }]), []);
  const ambiguousWater = [...report.items, assay("second-water", "自由水分", 4)];
  assert.deepEqual(assaysFromReports([{ ...report, items: ambiguousWater }]).map((row) => row.id), ["wet"]);
  const otherReport = { ...report, id: "other", items: [assay("water-2", "游离水分", 2)] };
  assert.deepEqual(assaysFromReports([{ ...report, items }, otherReport]), []);
});

test("only compatible posted material, complete quantities and supporting evidence allow a residual", () => {
  const base = review();
  const incompleteCases = [
    [context({ inputKg: null, issues: ["流水已冲正"] }), {}],
    [context(), { assayId: null }],
    [context(), { scopeConfirmed: false }],
    [context(), { values: { ...base.values, recoveredKg: "" } }],
    [context(), { evidence: { ...proofs, recovery: null } }],
    [context(), { note: "  " }],
  ];
  for (const [candidate, changes] of incompleteCases) {
    const draft = buildReview(candidate, review({ ...changes, status: "draft" }));
    assert.equal(draft.pendingKg, null);
    assert.ok(draft.issues.length > 0);
    rejected(() => buildReview(candidate, review(changes)));
  }
  const zero = buildReview(context(), review({
    values: { ...base.values, openingKg: "0", closingKg: 0, productKg: "5", recoveredKg: 0 },
    evidence: { ...proofs, loss: null },
  }));
  assert.equal(zero.pendingKg, 0);
  assert.deepEqual(zero.issues, []);
});

test("a positive residual remains pending and confirmed loss needs a distinct proof and reviewed status", () => {
  const proposedLoss = { ...review().values, confirmedLossKg: 1 };
  const approved = buildReview(context(), review({ values: proposedLoss }));
  assert.equal(approved.pendingKg, 1);
  assert.equal(approved.values.confirmedLossKg, 1);
  assert.equal(approved.values.recoveredKg, 1);
  for (const deltas of [
    { status: "draft" },
    { evidence: { ...proofs, loss: "" } },
    { evidence: { ...proofs, loss: proofs.recovery } },
    { evidence: { ...proofs, loss: "foreign-attachment" } },
    { assayId: "foreign-qc-item" },
  ]) {
    rejected(() => buildReview(context(), review({ values: proposedLoss, ...deltas })));
  }
});

test("over-allocation remains a review issue without altering classified loss", () => {
  const values = { ...review().values, productKg: 9 };
  const draft = buildReview(context(), review({ status: "draft", values }));
  assert.equal(draft.pendingKg, -5);
  assert.ok(draft.issues.length > 0);
  assert.equal(draft.values.confirmedLossKg, 0);
  rejected(() => buildReview(context(), review({ values })));
  for (const bad of [-1, "1kg", false, Infinity, NaN]) {
    rejected(() => buildReview(context(), review({ values: { ...values, productKg: bad } })));
  }
});

test("non-representable balances and attributed nickel above finished product mass cannot be reviewed", () => {
  const wet = { ...context().assays[0], ratePct: 100 };
  const huge = context({ inputKg: Number.MAX_VALUE, assays: [wet] });
  const quantities = { ...review().values, openingKg: Number.MAX_VALUE };
  const draft = buildReview(huge, review({ status: "draft", values: quantities }));
  assert.equal(draft.pendingKg, null);
  assert.ok(draft.issues.length > 0);
  rejected(() => buildReview(huge, review({ values: quantities })));

  const smallOutputs = context({ outputs: [{ quantity: 500, unit: "g" }, { quantity: 0.001, unit: "t" }] });
  const tooMuch = buildReview(smallOutputs, review({ status: "draft" }));
  assert.equal(tooMuch.pendingKg, null);
  assert.ok(tooMuch.issues.some((item) => item.includes("成品总重量")));
  rejected(() => buildReview(smallOutputs, review()));
});
