function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

const commonStatusOptions = ["启用", "停用"];

export const MASTER_DATA_PAGE_CONFIGS = {
  suppliers: {
    title: "供应商档案",
    eyebrow: "基础资料",
    endpoint: "/suppliers",
    pagePermission: "page.suppliers",
    actions: {
      create: "action.suppliers.create",
      edit: "action.suppliers.edit",
      disable: "action.suppliers.disable",
    },
    codeField: "supplierCode",
    nameField: "supplierName",
    description: "统一维护进口和保税料件供应商，供进口批次、批次号、标签扫码后续引用。",
    filters: ["keyword", "supplierType", "countryOrRegion", "isBondedMaterialSupplier", "status"],
    columns: [
      ["supplierCode", "编码"],
      ["supplierName", "名称"],
      ["supplierType", "类型"],
      ["countryOrRegion", "国家 / 地区"],
      ["mainMaterials", "主要供应物料"],
      ["contactPerson", "联系人"],
      ["status", "状态"],
    ],
    fields: [
      ["supplierCode", "供应商编码", "text", true],
      ["supplierName", "供应商名称", "text", true],
      ["supplierShortName", "简称", "text"],
      ["supplierType", "供应商类型", "select", false, ["原料供应商", "境外供应商", "国内供应商", "贸易商", "关联方", "其他"]],
      ["countryOrRegion", "国家 / 地区", "text"],
      ["unifiedSocialCreditCode", "统一社会信用代码", "text"],
      ["mainMaterials", "主要供应物料", "text"],
      ["isBondedMaterialSupplier", "保税料供应商", "checkbox"],
      ["contactPerson", "联系人", "text"],
      ["contactPhone", "联系电话", "text"],
      ["contactEmail", "邮箱", "text"],
      ["address", "地址", "textarea"],
      ["status", "状态", "select", true, commonStatusOptions],
      ["remark", "备注", "textarea"],
    ],
    defaults: {
      supplierCode: "",
      supplierName: "",
      supplierShortName: "",
      supplierType: "境外供应商",
      countryOrRegion: "",
      unifiedSocialCreditCode: "",
      mainMaterials: "",
      isBondedMaterialSupplier: false,
      contactPerson: "",
      contactPhone: "",
      contactEmail: "",
      address: "",
      status: "启用",
      remark: "",
    },
  },
  carriers: {
    title: "承运商档案",
    eyebrow: "基础资料",
    endpoint: "/carriers",
    pagePermission: "page.carriers",
    actions: {
      create: "action.carriers.create",
      edit: "action.carriers.edit",
      disable: "action.carriers.disable",
    },
    codeField: "carrierCode",
    nameField: "carrierName",
    description: "维护海运、陆运、货代和报关协作物流商，供进口运输和后续出货链条引用。",
    filters: ["keyword", "carrierType", "transportMode", "status"],
    columns: [
      ["carrierCode", "编码"],
      ["carrierName", "名称"],
      ["carrierType", "类型"],
      ["transportMode", "运输方式"],
      ["serviceScope", "服务范围"],
      ["contactPerson", "联系人"],
      ["status", "状态"],
    ],
    fields: [
      ["carrierCode", "承运商编码", "text", true],
      ["carrierName", "承运商名称", "text", true],
      ["carrierType", "承运商类型", "select", false, ["海运", "陆运", "空运", "货代", "报关协作", "综合物流", "其他"]],
      ["transportMode", "运输方式", "select", false, ["海运", "空运", "陆运", "铁路", "综合物流", "其他"]],
      ["serviceScope", "服务范围", "textarea"],
      ["contactPerson", "联系人", "text"],
      ["contactPhone", "联系电话", "text"],
      ["contactEmail", "邮箱", "text"],
      ["status", "状态", "select", true, commonStatusOptions],
      ["remark", "备注", "textarea"],
    ],
    defaults: {
      carrierCode: "",
      carrierName: "",
      carrierType: "货代",
      transportMode: "海运",
      serviceScope: "",
      contactPerson: "",
      contactPhone: "",
      contactEmail: "",
      status: "启用",
      remark: "",
    },
  },
  warehouses: {
    title: "仓库档案",
    eyebrow: "基础资料",
    endpoint: "/warehouses",
    pagePermission: "page.warehouses",
    actions: {
      create: "action.warehouses.create",
      edit: "action.warehouses.edit",
      disable: "action.warehouses.disable",
    },
    codeField: "warehouseCode",
    nameField: "warehouseName",
    description: "统一维护保税原料仓、中间品仓、成品仓和外协暂存仓，供库存流水和现场操作引用。",
    filters: ["keyword", "warehouseType", "bondedFlag", "ownerCompany", "status"],
    columns: [
      ["warehouseCode", "编码"],
      ["warehouseName", "名称"],
      ["warehouseType", "类型"],
      ["bondedFlag", "保税相关"],
      ["ownerCompany", "所属公司"],
      ["managerName", "负责人"],
      ["status", "状态"],
    ],
    fields: [
      ["warehouseCode", "仓库编码", "text", true],
      ["warehouseName", "仓库名称", "text", true],
      ["warehouseType", "仓库类型", "select", false, ["保税仓", "普通原料仓", "中间品仓", "成品仓", "不合格品仓", "外协仓", "临时仓", "其他"]],
      ["bondedFlag", "是否保税相关", "checkbox"],
      ["ownerCompany", "所属公司", "text"],
      ["locationAddress", "地址", "textarea"],
      ["managerName", "负责人", "text"],
      ["managerPhone", "联系电话", "text"],
      ["status", "状态", "select", true, commonStatusOptions],
      ["remark", "备注", "textarea"],
    ],
    defaults: {
      warehouseCode: "",
      warehouseName: "",
      warehouseType: "保税仓",
      bondedFlag: true,
      ownerCompany: "运营工厂",
      locationAddress: "",
      managerName: "",
      managerPhone: "",
      status: "启用",
      remark: "",
    },
  },
  "storage-locations": {
    title: "货位档案",
    eyebrow: "基础资料",
    endpoint: "/storage-locations",
    pagePermission: "page.storage-locations",
    actions: {
      create: "action.storageLocations.create",
      edit: "action.storageLocations.edit",
      disable: "action.storageLocations.disable",
    },
    codeField: "locationCode",
    nameField: "locationName",
    description: "维护仓库下的货位编码和保税属性；停用货位不会影响历史库存流水显示。",
    filters: ["keyword", "warehouseId", "locationType", "bondedFlag", "status"],
    columns: [
      ["locationCode", "货位编码"],
      ["locationName", "货位名称"],
      ["warehouse", "所属仓库"],
      ["locationType", "类型"],
      ["bondedFlag", "保税相关"],
      ["status", "状态"],
    ],
    fields: [
      ["warehouseId", "所属仓库", "warehouse-select", true],
      ["locationCode", "货位编码", "text", true],
      ["locationName", "货位名称", "text", true],
      ["locationType", "货位类型", "select", false, ["普通货位", "保税货位", "待检货位", "冻结货位", "不合格品货位", "发货暂存", "其他"]],
      ["bondedFlag", "是否保税相关", "checkbox"],
      ["status", "状态", "select", true, commonStatusOptions],
      ["remark", "备注", "textarea"],
    ],
    defaults: {
      warehouseId: "",
      locationCode: "",
      locationName: "",
      locationType: "保税货位",
      bondedFlag: true,
      status: "启用",
      remark: "",
    },
  },
  "batch-codes": {
    title: "批次号档案",
    eyebrow: "基础资料",
    endpoint: "/batch-codes",
    pagePermission: "page.batch-codes",
    actions: {
      create: "action.batchCodes.create",
      edit: "action.batchCodes.edit",
      disable: "action.batchCodes.disable",
    },
    codeField: "batchCode",
    nameField: "batchName",
    description: "维护进口、外发返还、生产产出和出口相关批次号台账；质量状态只做记录，不触发 IQC 流程。",
    filters: ["keyword", "manualId", "materialId", "productItemId", "supplierId", "sourceType", "qualityStatus", "bondedStatus", "status"],
    columns: [
      ["batchCode", "批次号"],
      ["batchName", "批次说明"],
      ["sourceType", "来源类型"],
      ["relatedItem", "关联物料"],
      ["supplier", "供应商"],
      ["qualityStatus", "质量状态"],
      ["bondedStatus", "保税状态"],
      ["status", "状态"],
    ],
    fields: [
      ["batchCode", "批次号", "text", true],
      ["batchName", "批次说明", "text"],
      ["manualId", "关联手册", "manual-select"],
      ["materialId", "关联料件", "material-select"],
      ["productItemId", "关联成品 / 中间品", "product-select"],
      ["supplierId", "关联供应商", "supplier-select"],
      ["sourceType", "来源类型", "select", false, ["进口", "国内采购", "外发返还", "生产产出", "库存调整", "其他"]],
      ["productionDate", "生产日期", "date"],
      ["receivedDate", "到货日期", "date"],
      ["qualityStatus", "质量状态", "select", false, ["待检", "合格", "不合格", "冻结", "让步接收", "未涉及"]],
      ["bondedStatus", "保税状态", "select", false, ["保税", "非保税", "待确认"]],
      ["status", "状态", "select", true, commonStatusOptions],
      ["remark", "备注", "textarea"],
    ],
    defaults: {
      batchCode: "",
      batchName: "",
      manualId: "",
      materialId: "",
      productItemId: "",
      supplierId: "",
      sourceType: "进口",
      productionDate: "",
      receivedDate: "",
      qualityStatus: "待检",
      bondedStatus: "待确认",
      status: "启用",
      remark: "",
    },
  },
};

export function getMasterDataConfig(routeKey) {
  return MASTER_DATA_PAGE_CONFIGS[routeKey] || MASTER_DATA_PAGE_CONFIGS.suppliers;
}

export function getMasterDataEndpoint(routeKey) {
  return getMasterDataConfig(routeKey).endpoint;
}

export function getMasterDataPageTitle(routeKey) {
  return getMasterDataConfig(routeKey).title;
}

export function getMasterDataActionPermission(routeKey, action) {
  return getMasterDataConfig(routeKey).actions[action] || "";
}

export function createMasterDataForm(routeKey, item = null) {
  const config = getMasterDataConfig(routeKey);
  const form = { ...config.defaults };
  if (!item) return form;
  for (const key of Object.keys(form)) {
    if (key.endsWith("Date")) form[key] = dateInput(item[key]);
    else form[key] = item[key] ?? form[key];
  }
  return form;
}

export function validateMasterDataForm(routeKey, form) {
  const config = getMasterDataConfig(routeKey);
  const errors = [];
  for (const [field, label, type, required] of config.fields) {
    if (required && !cleanText(form[field])) {
      const prefix = type?.includes("select") || field.endsWith("Id") ? "请选择" : "请填写";
      errors.push(`${prefix}${label}`);
    }
  }
  return errors;
}

export function mapMasterDataFormToPayload(routeKey, form) {
  const config = getMasterDataConfig(routeKey);
  const payload = {};
  for (const [field, , type] of config.fields) {
    if (type === "checkbox") payload[field] = Boolean(form[field]);
    else if (type === "date") payload[field] = nullableText(form[field]);
    else payload[field] = nullableText(form[field]);
  }
  return payload;
}

export function formatMasterDataFieldValue(item, field) {
  if (!item) return "-";
  if (field === "bondedFlag" || field === "isBondedMaterialSupplier") return item[field] ? "是" : "否";
  if (field === "warehouse") return item.warehouse ? `${item.warehouse.warehouseCode} / ${item.warehouse.warehouseName}` : "-";
  if (field === "supplier") return item.supplier ? `${item.supplier.supplierCode} / ${item.supplier.supplierName}` : "-";
  if (field === "relatedItem") {
    if (item.material) return `${item.material.code} / ${item.material.name}`;
    if (item.productItem) return `${item.productItem.code} / ${item.productItem.name}`;
    return "-";
  }
  if (field.endsWith("Date") || field.endsWith("At")) return item[field] ? String(item[field]).slice(0, 10) : "-";
  return item[field] || "-";
}

export function filterStorageLocationsByWarehouse(locations = [], warehouseId = "") {
  if (!warehouseId) return [];
  return locations.filter((location) => location.warehouseId === warehouseId);
}

export function getMasterDataStatusClass(status) {
  return status === "停用" ? "status-badge danger" : "status-badge";
}
