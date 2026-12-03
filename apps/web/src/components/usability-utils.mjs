function padSequence(value) {
  return String(value).padStart(3, "0");
}

export function buildYearMonthPart(date = new Date()) {
  const source = date instanceof Date ? date : new Date(date);
  const year = source.getFullYear();
  const month = String(source.getMonth() + 1).padStart(2, "0");
  return `${year}${month}`;
}

export function getCodePrefixByModule(moduleName) {
  const prefixMap = {
    customer: "CUS",
    customers: "CUS",
    客户管理: "CUS",
    project: "PRJ",
    projects: "PRJ",
    项目管理: "PRJ",
    manual: "MAN",
    manuals: "MAN",
    进料加工手册: "MAN",
    material: "MAT",
    materials: "MAT",
    料件管理: "MAT",
    productItem: "ITEM",
    productItems: "ITEM",
    "成品/中间品": "ITEM",
  };

  return prefixMap[moduleName] || "";
}

export function generateNextBusinessCode(prefix, existingCodes = [], date = new Date()) {
  const currentMonth = buildYearMonthPart(date);
  const escapedPrefix = String(prefix).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escapedPrefix}-${currentMonth}-(\\d{3,})$`);
  const maxSequence = existingCodes.reduce((max, code) => {
    const match = String(code || "").trim().match(pattern);
    if (!match) return max;
    const value = Number(match[1]);
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);

  return `${prefix}-${currentMonth}-${padSequence(maxSequence + 1)}`;
}

export function generateBusinessCode(prefix, existingCodes = [], date = new Date()) {
  return generateNextBusinessCode(prefix, existingCodes, date);
}
