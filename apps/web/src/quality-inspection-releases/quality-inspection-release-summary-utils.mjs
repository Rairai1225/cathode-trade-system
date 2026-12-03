import { getRouteSearchParams } from "../navigation.js";

export const QUALITY_INSPECTION_RELEASE_SOURCE_FILTER_KEYS = [
  "qualityInspectionReportId",
  "importBatchId",
  "exportBatchId",
  "salesOrderExportRouteId",
];

export const QUALITY_INSPECTION_RELEASE_PAGE_SIZE_LIMIT = 100;
export const QUALITY_INSPECTION_RELEASE_SAFE_LIMIT = 5000;

const STATUS_PRIORITY = new Map([
  ["已决定", 0],
  ["待复核", 1],
  ["草稿", 2],
  ["已撤销", 3],
]);

function clean(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function timestamp(value) {
  if (!value) return 0;
  const result = new Date(value).getTime();
  return Number.isFinite(result) ? result : 0;
}

export function displayReleaseSummaryValue(value) {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

export function normalizeReleasePanelSummary(summary = {}) {
  const count = (field) => {
    if (!Object.prototype.hasOwnProperty.call(summary || {}, field)) return null;
    const value = Number(summary[field]);
    return Number.isFinite(value) ? value : null;
  };
  return {
    total: count("total"),
    activeCount: count("activeCount"),
    draftCount: count("draftCount"),
    pendingReviewCount: count("pendingReviewCount"),
    decidedCount: count("decidedCount"),
    releasedCount: count("releasedCount"),
    conditionalReleasedCount: count("conditionalReleasedCount"),
    rejectedCount: count("rejectedCount"),
    revokedCount: count("revokedCount"),
    expiredCount: count("expiredCount"),
    highRiskCount: count("highRiskCount"),
    iqcCount: count("iqcCount"),
    oqcCount: count("oqcCount"),
    boundaryNote: clean(summary?.boundaryNote),
  };
}

export function dedupeQualityInspectionReleases(records = []) {
  const result = [];
  const seen = new Set();
  for (const record of records) {
    const key = clean(record?.id) || `no:${clean(record?.releaseNo)}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(record);
  }
  return result;
}

function displayPriority(record) {
  if (record?.status === "启用" && record?.releaseStatus !== "已撤销") {
    return STATUS_PRIORITY.get(record?.releaseStatus) ?? 4;
  }
  if (record?.releaseStatus === "已撤销") return STATUS_PRIORITY.get("已撤销");
  return 4;
}

export function sortQualityInspectionReleasesForDisplay(records = []) {
  return dedupeQualityInspectionReleases(records).sort((left, right) => {
    const priority = displayPriority(left) - displayPriority(right);
    if (priority) return priority;
    const decided = timestamp(right?.decidedAt) - timestamp(left?.decidedAt);
    if (decided) return decided;
    const updated = timestamp(right?.updatedAt) - timestamp(left?.updatedAt);
    if (updated) return updated;
    return timestamp(right?.createdAt) - timestamp(left?.createdAt);
  });
}

export function selectCurrentQualityInspectionRelease(records = [], { complete = true } = {}) {
  const sorted = sortQualityInspectionReleasesForDisplay(records);
  return {
    record: sorted[0] || null,
    records: sorted,
    label: complete ? "当前放行记录" : "本次优先展示记录",
  };
}

export function parseQualityInspectionReleaseSourceFilters(route) {
  const params = getRouteSearchParams(route);
  const result = {};
  for (const key of QUALITY_INSPECTION_RELEASE_SOURCE_FILTER_KEYS) {
    const value = clean(params.get(key));
    if (value) result[key] = value;
  }
  return result;
}

export function clearQualityInspectionReleaseSourceFilters(filters = {}) {
  const next = { ...filters };
  for (const key of QUALITY_INSPECTION_RELEASE_SOURCE_FILTER_KEYS) next[key] = "";
  return next;
}

export function buildQualityInspectionReleaseLedgerRoute(filters = {}) {
  const params = new URLSearchParams();
  for (const key of QUALITY_INSPECTION_RELEASE_SOURCE_FILTER_KEYS) {
    const value = clean(filters[key]);
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `quality-inspection-releases?${query}` : "quality-inspection-releases";
}

export function describeQualityInspectionReleaseSourceFilters(filters = {}) {
  const labels = {
    qualityInspectionReportId: "质检报告",
    importBatchId: "进口批次",
    exportBatchId: "出口批次",
    salesOrderExportRouteId: "出口路径",
  };
  return QUALITY_INSPECTION_RELEASE_SOURCE_FILTER_KEYS
    .filter((key) => clean(filters[key]))
    .map((key) => ({ key, label: labels[key], value: clean(filters[key]) }));
}

export async function loadAllQualityInspectionReleases(fetchPage, params = {}, {
  pageSize = QUALITY_INSPECTION_RELEASE_PAGE_SIZE_LIMIT,
  safeLimit = QUALITY_INSPECTION_RELEASE_SAFE_LIMIT,
} = {}) {
  const boundedPageSize = Math.min(Math.max(Number(pageSize) || 1, 1), QUALITY_INSPECTION_RELEASE_PAGE_SIZE_LIMIT);
  const maxPages = Math.max(Math.floor(safeLimit / boundedPageSize), 1);
  const first = await fetchPage({ ...params, page: 1, pageSize: boundedPageSize });
  const total = Math.max(Number(first?.total) || 0, 0);
  let records = dedupeQualityInspectionReleases(first?.items || []);
  const expectedPages = Math.max(Math.ceil(total / boundedPageSize), 1);
  let error = null;

  for (let start = 2; start <= Math.min(expectedPages, maxPages); start += 4) {
    const pages = Array.from({ length: Math.min(4, Math.min(expectedPages, maxPages) - start + 1) }, (_, index) => start + index);
    const results = await Promise.allSettled(pages.map((page) => fetchPage({ ...params, page, pageSize: boundedPageSize })));
    for (const result of results) {
      if (result.status === "fulfilled") records = dedupeQualityInspectionReleases([...records, ...(result.value?.items || [])]);
      else error ||= result.reason;
    }
    if (error) break;
  }

  return {
    items: records,
    total,
    complete: !error && total <= safeLimit && records.length >= total,
    error,
  };
}
