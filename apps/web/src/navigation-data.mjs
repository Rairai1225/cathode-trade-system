export const menuSections = [
  {
    label: "我的工作台",
    description: "进入系统后的个人入口，先看总览、待办、风险、卡点和常用入口。",
    collapsible: false,
    items: [{ key: "dashboard", label: "我的工作台", api: "/dashboard/summary", permission: "page.dashboard" }],
  },
  {
    label: "总览与驾驶舱",
    description: "面向管理层和协调人的全局视图，主要用于看进展、风险、部门待办和本周重点。",
    collapsible: true,
    items: [
      { key: "weekly-summary", label: "本周总结", api: "/dashboard/weekly-summary", permission: "page.weekly-summary" },
      { key: "executive-dashboard", label: "领导驾驶舱", api: "/dashboard/executive-overview", permission: "page.executive-dashboard" },
      { key: "project-progress", label: "项目进度（后续规划）", api: "", adminOnlyPlanning: true },
      { key: "department-todos", label: "部门待办（后续规划）", api: "", adminOnlyPlanning: true },
    ],
  },
  {
    label: "业务主线",
    description: "围绕进料加工主链路组织业务入口：客户项目、销售订单、采购测算、进口采购、进口、手册、外发、生产、质检和出口。",
    collapsible: true,
    items: [
      { key: "p1-flow-navigation", label: "保税流程导航", api: "/dashboard/p1-summary", permission: "page.p1-flow-navigation" },
      { key: "customers", label: "客户 / 项目：客户档案", api: "/customers", permission: "page.customers" },
      { key: "projects", label: "客户 / 项目：项目档案", api: "/projects", permission: "page.projects" },
      { key: "sales-orders", label: "销售订单", api: "/sales-orders", permission: "page.sales-orders" },
      { key: "sales-order-export-routes", label: "销售订单出口路径", api: "/sales-order-export-routes", permission: "page.sales-order-export-routes" },
      { key: "project-materials", label: "项目物料清单", api: "/project-materials", permission: "page.project-materials" },
      { key: "procurement-calculations", label: "采购量测算", api: "/procurement-calculations/preview", permission: "page.procurement-calculations" },
      { key: "import-procurements", label: "进口采购与在途", api: "/import-procurements", permission: "page.import-procurements" },
      { key: "manuals", label: "手册管理", api: "/manuals", permission: "page.manuals" },
      { key: "consumptions", label: "资料 / 单耗：单耗管理", api: "/consumptions", permission: "page.consumptions" },
      { key: "p1-import-batches", label: "进口批次", api: "/p1/import-batches", permission: "page.p1-import-batches" },
      { key: "p1-manual-balances", label: "入库 / 库存：手册余额", api: "/p1/manual-balances", permission: "page.p1-manual-balances" },
      { key: "p1-inventory-movements", label: "入库 / 库存：库存流水", api: "/p1/inventory-movements", permission: "page.p1-inventory-movements" },
      { key: "p1-inventory-reversals", label: "入库 / 库存：库存冲正", api: "/inventory-reversal-records", permission: "page.p1-inventory-reversals" },
      { key: "p1-outsourcing-orders", label: "外发委外工厂", api: "/p1/outsourcing-orders", permission: "page.p1-outsourcing-orders" },
      { key: "p1-production-records", label: "生产投入产出", api: "/p1/production-records", permission: "page.p1-production-records" },
      { key: "quality-inspections", label: "质检报告", api: "/quality-inspections", permission: "page.quality-inspections" },
      { key: "quality-inspection-releases", label: "质量放行", api: "/quality-inspection-releases", permission: "page.quality-inspection-releases" },
      { key: "p1-export-batches", label: "出口批次", api: "/p1/export-batches", permission: "page.p1-export-batches" },
      { key: "shipping-nodes", label: "船务节点台账", api: "/shipping-nodes", permission: "page.shipping-nodes" },
      { key: "insurance-records", label: "保险台账", api: "/insurance-records", permission: "page.insurance-records" },
      { key: "closeout-preparation", label: "报核准备（后续规划）", api: "", adminOnlyPlanning: true },
    ],
  },
  {
    label: "现场操作",
    description: "仓库、车间、PDA、标签和扫码相关入口，面向现场快速确认和追溯。",
    collapsible: true,
    items: [
      { key: "p1-workshop-simple", label: "车间简化操作", api: "/p1/workshop/pending-actions", permission: "page.p1-workshop-simple" },
      { key: "p1-pda-work-requests", label: "PDA 作业审核", api: "/pda-work-requests", permission: "page.p1-pda-work-requests" },
      { key: "p1-label-printing", label: "标签打印", api: "/internal-qr-codes", permission: "page.p1-label-printing" },
      { key: "p1-label-print-records", label: "标签打印记录", api: "/label-print-records", permission: "page.p1-label-print-records" },
      { key: "p1-scan-events", label: "扫码流水", api: "/scan-events", permission: "page.p1-scan-events" },
      { key: "p1-scan-confirmations", label: "扫码确认", api: "/scan-event-confirmations", permission: "page.p1-scan-confirmations" },
      { key: "p1-qr-status-changes", label: "二维码状态纠正", api: "/qr-status-change-records", permission: "page.p1-qr-status-changes" },
      { key: "p1-raw-material-relabeling", label: "原料到货换标指引", api: "", permission: "page.p1-raw-material-relabeling" },
      { key: "p1-supplier-label-records", label: "供应商原标签留存", api: "/supplier-label-records", permission: "page.p1-supplier-label-records" },
      { key: "p1-internal-qr-codes", label: "二维码台账", api: "/internal-qr-codes", permission: "page.p1-internal-qr-codes" },
    ],
  },
  {
    label: "风险与协同",
    description: "集中处理倒挂预警、卡点、异常处置、任务和风险。",
    collapsible: true,
    items: [
      { key: "p1-alerts", label: "倒挂预警", api: "/p1/alerts", permission: "page.p1-alerts" },
      { key: "bottlenecks", label: "卡点管理", api: "/p1/bottlenecks", permission: "page.bottlenecks" },
      { key: "exception-cases", label: "异常处置", api: "/exception-cases", permission: "page.exception-cases" },
      { key: "tasks", label: "任务管理", api: "/tasks", permission: "page.tasks" },
      { key: "risks", label: "风险事项", api: "/risks", permission: "page.risks" },
    ],
  },
  {
    label: "资料与合规",
    description: "围绕手册资料归集、海关资料包、监管视图、时间线和报核准备组织入口。",
    collapsible: true,
    items: [
      { key: "attachments", label: "资料库 / 附件中心", api: "/attachments", permission: "page.attachments" },
      { key: "customs-package", label: "海关资料包", api: "/p1/customs-package", permission: "page.customs-package" },
      { key: "manual-overview", label: "手册监管视图", api: "/p1/manual-overview", permission: "page.manual-overview" },
      { key: "manual-timeline", label: "手册全链路时间线", api: "/p1/manual-timeline", permission: "page.manual-timeline" },
      { key: "manual-documents", label: "手册资料清单", api: "/manual-documents", permission: "page.manual-documents" },
      { key: "closeout-check", label: "报核前检查（后续规划）", api: "", adminOnlyPlanning: true },
      { key: "closeout-draft", label: "报核底稿（后续规划）", api: "", adminOnlyPlanning: true },
    ],
  },
  {
    label: "基础资料",
    description: "维护后续业务引用的供应商、承运商、仓库、货位、批次号、客户、项目、物料、加工路径、字典、标签和包装规则等基础资料。",
    collapsible: true,
    items: [
      { key: "suppliers", label: "供应商档案", api: "/suppliers", permission: "page.suppliers" },
      { key: "carriers", label: "承运商档案", api: "/carriers", permission: "page.carriers" },
      { key: "warehouses", label: "仓库档案", api: "/warehouses", permission: "page.warehouses" },
      { key: "storage-locations", label: "货位档案", api: "/storage-locations", permission: "page.storage-locations" },
      { key: "batch-codes", label: "批次号档案", api: "/batch-codes", permission: "page.batch-codes" },
      { key: "materials", label: "料件档案", api: "/materials", permission: "page.materials" },
      { key: "product-items", label: "成品 / 中间品", api: "/product-items", permission: "page.product-items" },
      { key: "route-templates", label: "加工路径", api: "/route-templates", permission: "page.route-templates" },
      { key: "dictionaries", label: "基础字典", api: "/dictionaries", permission: "page.dictionaries" },
      { key: "qr-object-codes", label: "标签扫码编码库", api: "/qr-object-codes", permission: "page.qr-object-codes" },
      { key: "package-rules", label: "物料包装规则", api: "/package-rules", permission: "page.package-rules" },
      { key: "object-state-rules", label: "状态流转规则", api: "/object-state-rules", permission: "page.object-state-rules" },
    ],
  },
  {
    label: "系统管理",
    description: "管理员维护用户、角色、权限说明和审计日志。",
    collapsible: true,
    items: [
      { key: "system-users", label: "用户管理", api: "/users", permission: "page.system-users" },
      { key: "system-roles", label: "角色管理", api: "/roles", permission: "page.system-roles" },
      { key: "system-permissions", label: "权限说明", api: "/permissions", permission: "page.system-permissions" },
      { key: "audit-login-logs", label: "登录日志", api: "/audit/login-logs", permission: "page.audit-login-logs" },
      { key: "audit-operation-logs", label: "操作日志", api: "/audit/operation-logs", permission: "page.audit-operation-logs" },
      { key: "audit-business-logs", label: "业务日志", api: "/audit/business-logs", permission: "page.audit-business-logs" },
      { key: "about", label: "系统说明", api: "", permission: "page.about" },
    ],
  },
];

export const menuItems = menuSections.flatMap((section) => section.items);

export const SIDEBAR_EXPANDED_SECTIONS_STORAGE_KEY = "processing-platform-sidebar-expanded-sections";

export function getCollapsibleSectionLabels(sections = menuSections) {
  return sections.filter((section) => section.collapsible).map((section) => section.label);
}

export function getDefaultExpandedSectionLabels(sections = menuSections) {
  return getCollapsibleSectionLabels(sections);
}

export function findSectionLabelByRoute(route, sections = menuSections) {
  return sections.find((section) => section.items.some((item) => item.key === route))?.label || "";
}

export function normalizeExpandedSectionLabels(labels, currentRoute, sections = menuSections) {
  const allowedLabels = new Set(getCollapsibleSectionLabels(sections));
  const rawLabels = Array.isArray(labels) ? labels : getDefaultExpandedSectionLabels(sections);
  const currentSectionLabel = findSectionLabelByRoute(currentRoute, sections);
  const normalizedLabels = rawLabels.filter((label) => allowedLabels.has(label));

  if (allowedLabels.has(currentSectionLabel) && !normalizedLabels.includes(currentSectionLabel)) {
    normalizedLabels.push(currentSectionLabel);
  }

  return Array.from(new Set(normalizedLabels));
}

export function parseStoredExpandedSectionLabels(rawValue, currentRoute, sections = menuSections) {
  if (!rawValue) return normalizeExpandedSectionLabels(null, currentRoute, sections);

  try {
    return normalizeExpandedSectionLabels(JSON.parse(rawValue), currentRoute, sections);
  } catch {
    return normalizeExpandedSectionLabels(null, currentRoute, sections);
  }
}

export function toggleExpandedSectionLabel(labels, sectionLabel, currentRoute, sections = menuSections) {
  const currentSectionLabel = findSectionLabelByRoute(currentRoute, sections);
  const normalizedLabels = normalizeExpandedSectionLabels(labels, currentRoute, sections);
  const collapsibleLabels = new Set(getCollapsibleSectionLabels(sections));

  if (!collapsibleLabels.has(sectionLabel) || sectionLabel === currentSectionLabel) {
    return normalizedLabels;
  }

  if (normalizedLabels.includes(sectionLabel)) {
    return normalizedLabels.filter((label) => label !== sectionLabel);
  }

  return [...normalizedLabels, sectionLabel];
}
