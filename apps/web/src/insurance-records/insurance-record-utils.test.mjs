import assert from "node:assert/strict";
import test from "node:test";

import {
  INSURANCE_RECORD_DISABLE_CONFIRM_TEXT,
  INSURANCE_RECORD_PAGE_CONFIG,
  applyRouteSuggestion,
  applyShippingNodeSuggestion,
  createInsuranceRecordForm,
  displayInsuranceValue,
  filterInsuranceBatches,
  filterInsuranceShippingNodes,
  formatCoverageRate,
  formatInsuranceMoney,
  getExpiryDisplay,
  getInsuranceRecordActionPermission,
  getInsuranceRecordSaveWarnings,
  getInsuranceTypeLabel,
  mapInsuranceFiltersToParams,
  mapInsuranceRecordFormToPayload,
  normalizeInsuranceSummary,
  validateInsuranceRecordForm,
} from "./insurance-record-utils.mjs";

function validDraft(overrides = {}) {
  return {
    ...createInsuranceRecordForm(),
    insuranceRecordNo: "INS-TEST-001",
    salesOrderExportRouteId: "route-a",
    responsibleDepartment: "业务",
    insuranceResponsibleParty: "业务协同",
    ...overrides,
  };
}

test("insurance labels, money, rate, expiry, and empty values are stable", () => {
  assert.equal(getInsuranceTypeLabel("marine_cargo"), "海运货物保险");
  assert.equal(getInsuranceTypeLabel("multimodal"), "多式联运保险");
  assert.equal(displayInsuranceValue(""), "—");
  assert.equal(formatInsuranceMoney(1100000, "USD"), "USD 1,100,000.00");
  assert.equal(formatInsuranceMoney(10, ""), "10.00");
  assert.equal(formatCoverageRate(110), "110%");
  assert.equal(getExpiryDisplay({ isExpired: true, daysUntilExpiry: -2.5 }), "已过期 2.5 天");
  assert.equal(getExpiryDisplay({ isExpiringSoon: true, daysUntilExpiry: 3 }), "3 天后到期");
});

test("insurance summary tolerates missing fields and keeps currencies separate", () => {
  const summary = normalizeInsuranceSummary({ total: 2, insuredAmountByCurrency: { USD: 100, CNY: 200 } });
  assert.equal(summary.total, 2);
  assert.equal(summary.inForceCount, 0);
  assert.equal(summary.expiring7DaysCount, 0);
  assert.deepEqual(summary.insuredAmountByCurrency, { USD: 100, CNY: 200 });
  assert.deepEqual(summary.premiumAmountByCurrency, {});
});

test("insurance form validates base, responsibility, and status-dependent fields", () => {
  assert.ok(validateInsuranceRecordForm(createInsuranceRecordForm()).length >= 4);
  assert.deepEqual(validateInsuranceRecordForm(validDraft()), []);
  assert.match(validateInsuranceRecordForm(validDraft({ insuranceResponsibleParty: "" })).join(" "), /责任人和保险责任主体/);

  const insured = validDraft({ insuranceStatus: "已投保" });
  assert.match(validateInsuranceRecordForm(insured).join(" "), /保险公司/);
  assert.match(validateInsuranceRecordForm(insured).join(" "), /保险金额和币种/);
  assert.match(validateInsuranceRecordForm(insured).join(" "), /投保人/);
  assert.match(validateInsuranceRecordForm(insured).join(" "), /被保险人/);

  const policyIssued = validDraft({
    insuranceStatus: "保单已出",
    insurerName: "示例保险公司",
    insuredAmount: "100",
    insuredCurrency: "USD",
    applicantParty: "投保人",
    insuredParty: "被保险人",
  });
  assert.match(validateInsuranceRecordForm(policyIssued).join(" "), /保单号/);
  assert.match(validateInsuranceRecordForm(policyIssued).join(" "), /保单签发时间/);

  const inForce = { ...policyIssued, insuranceStatus: "已生效", policyNo: "POL-1", policyIssuedAt: "2026-07-10T08:00" };
  assert.match(validateInsuranceRecordForm(inForce).join(" "), /保险起止时间/);
  assert.match(validateInsuranceRecordForm(validDraft({ insuranceStatus: "已到期" })).join(" "), /保险终止时间/);
});

test("insurance form validates amount pairs, dates, and claim notes", () => {
  assert.match(validateInsuranceRecordForm(validDraft({ insuredAmount: "100" })).join(" "), /保险金额和币种必须同时/);
  assert.match(validateInsuranceRecordForm(validDraft({ insuredAmount: "-1", insuredCurrency: "USD" })).join(" "), /保险金额必须大于 0/);
  assert.match(validateInsuranceRecordForm(validDraft({ premiumAmount: "-1", premiumCurrency: "USD" })).join(" "), /参考保费不能小于 0/);
  assert.match(validateInsuranceRecordForm(validDraft({ claimAmount: "1" })).join(" "), /索赔金额和币种必须同时/);
  assert.match(validateInsuranceRecordForm(validDraft({ coverageRate: "0" })).join(" "), /承保比例必须大于 0/);
  assert.match(validateInsuranceRecordForm(validDraft({ coverageStartAt: "2026-07-12T08:00", coverageEndAt: "2026-07-11T08:00" })).join(" "), /起始时间不能晚于/);
  assert.match(validateInsuranceRecordForm(validDraft({ claimStatus: "索赔中" })).join(" "), /索赔说明/);
});

test("insurance payload cleans numbers, dates, and server snapshots", () => {
  const form = validDraft({
    insuredAmount: "100.5",
    insuredCurrency: "USD",
    policyIssuedAt: "2026-07-10T08:00",
    salesOrderExportRouteNoSnapshot: "ROUTE-OLD",
    exportBatchNoSnapshot: "EXP-OLD",
    shippingNodeNoSnapshot: "SN-OLD",
  });
  const payload = mapInsuranceRecordFormToPayload(form);
  assert.equal(payload.insuredAmount, 100.5);
  assert.match(payload.policyIssuedAt, /^2026-07-10T/);
  assert.equal(Object.hasOwn(payload, "salesOrderExportRouteNoSnapshot"), false);
  assert.equal(Object.hasOwn(payload, "exportBatchNoSnapshot"), false);
  assert.equal(Object.hasOwn(payload, "shippingNodeNoSnapshot"), false);
  assert.equal(Object.hasOwn(mapInsuranceRecordFormToPayload(form, { editing: true }), "insuranceRecordNo"), false);
});

test("route, batch, and node suggestions filter relations and never overwrite entered text", () => {
  const routeApplied = applyRouteSuggestion(validDraft({ destinationPlace: "人工目的地", exportBatchId: "old", shippingNodeId: "old-node" }), {
    id: "route-b",
    destinationCountry: "模拟目的地 A",
    transportMode: "海运",
    insuranceResponsibleParty: "路径责任方",
  });
  assert.equal(routeApplied.destinationPlace, "人工目的地");
  assert.equal(routeApplied.transportMode, "海运");
  assert.equal(routeApplied.exportBatchId, "");
  assert.equal(routeApplied.shippingNodeId, "");

  const nodeApplied = applyShippingNodeSuggestion({ ...routeApplied, shipmentRefNoSnapshot: "手工归组", vesselName: "人工船名" }, {
    id: "node-1",
    shipmentRefNo: "SHIP-1",
    vesselName: "建议船名",
    voyageNo: "V001",
  });
  assert.equal(nodeApplied.shipmentRefNoSnapshot, "手工归组");
  assert.equal(nodeApplied.vesselName, "人工船名");
  assert.equal(nodeApplied.voyageNo, "V001");

  const batches = [{ id: "a", salesOrderExportRouteId: "route-a" }, { id: "b", salesOrderExportRouteId: "route-b" }];
  const nodes = [{ id: "n1", salesOrderExportRouteId: "route-a", exportBatchId: "a" }, { id: "n2", salesOrderExportRouteId: "route-a", exportBatchId: "x" }];
  assert.deepEqual(filterInsuranceBatches(batches, "route-a").map((item) => item.id), ["a"]);
  assert.deepEqual(filterInsuranceShippingNodes(nodes, "route-a", "a").map((item) => item.id), ["n1"]);
});

test("save warnings remain non-blocking and explain insurance boundaries", () => {
  const warnings = getInsuranceRecordSaveWarnings(
    validDraft({ insuranceStatus: "待投保", riskLevel: "高", premiumAmount: "10", premiumCurrency: "USD" }),
    { route: { routeStatus: "待确认", tradeTerm: "CIF" } },
  );
  assert.ok(warnings.some((item) => item.includes("CIF/CIP")));
  assert.ok(warnings.some((item) => item.includes("未关联出口批次")));
  assert.ok(warnings.some((item) => item.includes("高风险")));
  assert.ok(warnings.some((item) => item.includes("不代表财务应付")));
  assert.match(INSURANCE_RECORD_DISABLE_CONFIRM_TEXT, /不会修改出口路径、出口批次、船务节点、库存流水或手册余额/);
});

test("filters use explicit date boundaries and permissions use 73A codes", () => {
  const params = mapInsuranceFiltersToParams({ keyword: "  路径 A  ", coverageEndAtFrom: "2026-07-10", coverageEndAtTo: "2026-07-11", empty: "" });
  assert.equal(params.keyword, "路径 A");
  assert.match(params.coverageEndAtFrom, /^2026-07-/);
  assert.match(params.coverageEndAtTo, /^2026-07-/);
  assert.equal(Object.hasOwn(params, "empty"), false);
  assert.deepEqual(INSURANCE_RECORD_PAGE_CONFIG, { routeKey: "insurance-records", endpoint: "/insurance-records", pagePermission: "page.insurance-records" });
  assert.equal(getInsuranceRecordActionPermission("create"), "action.insuranceRecords.create");
  assert.equal(getInsuranceRecordActionPermission("edit"), "action.insuranceRecords.edit");
  assert.equal(getInsuranceRecordActionPermission("disable"), "action.insuranceRecords.disable");
});
