import { getRouteSearchParams } from "../navigation.js";

export const INSURANCE_SOURCE_FILTER_KEYS = [
  "salesOrderExportRouteId",
  "exportBatchId",
  "shippingNodeId",
  "shipmentRefNo",
];

export const INSURANCE_RECORD_PAGE_SIZE_LIMIT = 100;
export const INSURANCE_RECORD_SAFE_LIMIT = 5000;

const STATUS_PRIORITY = new Map([
  ["已生效", 0],
  ["保单已出", 1],
  ["已投保", 2],
  ["待投保", 3],
  ["待确认", 3],
]);

function clean(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function timestamp(value, fallback = 0) {
  if (!value) return fallback;
  const result = new Date(value).getTime();
  return Number.isFinite(result) ? result : fallback;
}

export function displayInsuranceSummaryValue(value) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

export function normalizeInsurancePanelSummary(summary = {}) {
  const count = (field) => {
    if (!Object.prototype.hasOwnProperty.call(summary || {}, field)) return null;
    const value = Number(summary[field]);
    return Number.isFinite(value) ? value : null;
  };
  return {
    total: count("total"),
    activeCount: count("activeCount"),
    draftCount: count("draftCount"),
    pendingInsuranceCount: count("pendingInsuranceCount"),
    insuredCount: count("insuredCount"),
    policyIssuedCount: count("policyIssuedCount"),
    inForceCount: count("inForceCount"),
    expiredCount: count("expiredCount"),
    expiring7DaysCount: count("expiring7DaysCount"),
    highRiskCount: count("highRiskCount"),
    missingPolicyNoCount: count("missingPolicyNoCount"),
    missingDocumentCount: count("missingDocumentCount"),
    openClaimCount: count("openClaimCount"),
    insuredAmountByCurrency: summary?.insuredAmountByCurrency && typeof summary.insuredAmountByCurrency === "object" ? summary.insuredAmountByCurrency : {},
    premiumAmountByCurrency: summary?.premiumAmountByCurrency && typeof summary.premiumAmountByCurrency === "object" ? summary.premiumAmountByCurrency : {},
    boundaryNote: clean(summary?.boundaryNote),
  };
}

export function dedupeInsuranceRecords(records = []) {
  const result = [];
  const seen = new Set();
  for (const record of records) {
    const key = clean(record?.id) || `no:${clean(record?.insuranceRecordNo)}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(record);
  }
  return result;
}

export function sortInsuranceRecordsForDisplay(records = [], now = new Date()) {
  const nowTime = now.getTime();
  return dedupeInsuranceRecords(records).sort((left, right) => {
    const statusDiff = (STATUS_PRIORITY.get(left?.insuranceStatus) ?? 9) - (STATUS_PRIORITY.get(right?.insuranceStatus) ?? 9);
    if (statusDiff) return statusDiff;
    const coverageRank = (item) => {
      if (!item?.coverageEndAt) return 1;
      return timestamp(item.coverageEndAt) >= nowTime ? 0 : 2;
    };
    const coverageDiff = coverageRank(left) - coverageRank(right);
    if (coverageDiff) return coverageDiff;
    const leftEnd = timestamp(left?.coverageEndAt, Number.MAX_SAFE_INTEGER);
    const rightEnd = timestamp(right?.coverageEndAt, Number.MAX_SAFE_INTEGER);
    if (leftEnd !== rightEnd) return leftEnd - rightEnd;
    const updatedDiff = timestamp(right?.updatedAt) - timestamp(left?.updatedAt);
    if (updatedDiff) return updatedDiff;
    return timestamp(right?.createdAt) - timestamp(left?.createdAt);
  });
}

export function selectPrimaryInsuranceRecord(records = [], { complete = true, now = new Date() } = {}) {
  const sorted = sortInsuranceRecordsForDisplay(records, now);
  return {
    record: sorted[0] || null,
    label: complete ? "当前主要保险记录" : "本次优先展示记录",
    records: sorted,
  };
}

export function formatInsuranceCurrencyMap(values = {}) {
  return Object.entries(values || {})
    .filter(([currency, amount]) => clean(currency) && Number.isFinite(Number(amount)))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, amount]) => `${currency} ${new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount))}`);
}

export function parseInsuranceSourceFilters(route) {
  const params = getRouteSearchParams(route);
  const result = {};
  for (const key of INSURANCE_SOURCE_FILTER_KEYS) {
    const value = clean(params.get(key));
    if (value) result[key] = value;
  }
  return result;
}

export function clearInsuranceSourceFilters(filters = {}) {
  const next = { ...filters };
  for (const key of INSURANCE_SOURCE_FILTER_KEYS) next[key] = "";
  return next;
}

export function buildInsuranceLedgerRoute(filters = {}) {
  const params = new URLSearchParams();
  for (const key of INSURANCE_SOURCE_FILTER_KEYS) {
    const value = clean(filters[key]);
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `insurance-records?${query}` : "insurance-records";
}

export function describeInsuranceSourceFilters(filters = {}) {
  const labels = {
    salesOrderExportRouteId: "出口路径",
    exportBatchId: "出口批次",
    shippingNodeId: "船务节点",
    shipmentRefNo: "船务归组",
  };
  return INSURANCE_SOURCE_FILTER_KEYS
    .filter((key) => clean(filters[key]))
    .map((key) => ({ key, label: labels[key], value: clean(filters[key]) }));
}

export async function loadAllInsuranceRecords(fetchPage, params = {}, {
  pageSize = INSURANCE_RECORD_PAGE_SIZE_LIMIT,
  safeLimit = INSURANCE_RECORD_SAFE_LIMIT,
} = {}) {
  const boundedPageSize = Math.min(Math.max(Number(pageSize) || 1, 1), INSURANCE_RECORD_PAGE_SIZE_LIMIT);
  const maxPages = Math.max(Math.floor(safeLimit / boundedPageSize), 1);
  const first = await fetchPage({ ...params, page: 1, pageSize: boundedPageSize });
  const total = Math.max(Number(first?.total) || 0, 0);
  let records = dedupeInsuranceRecords(first?.items || []);
  const expectedPages = Math.max(Math.ceil(total / boundedPageSize), 1);
  let error = null;

  for (let start = 2; start <= Math.min(expectedPages, maxPages); start += 4) {
    const pages = Array.from({ length: Math.min(4, Math.min(expectedPages, maxPages) - start + 1) }, (_, index) => start + index);
    const results = await Promise.allSettled(pages.map((page) => fetchPage({ ...params, page, pageSize: boundedPageSize })));
    for (const result of results) {
      if (result.status === "fulfilled") records = dedupeInsuranceRecords([...records, ...(result.value?.items || [])]);
      else error ||= result.reason;
    }
    if (error) break;
  }

  const complete = !error && total <= safeLimit && records.length >= total;
  return { items: records, total, complete, error };
}
