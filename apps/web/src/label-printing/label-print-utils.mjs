import QRCode from "qrcode";
import { translateUI } from "../i18n/locale.mjs";

export const LABEL_SIZE_MM = { width: 80, height: 50 };

export const LABEL_BOUNDARY_TIPS = [
  "只做网页标签预览和浏览器/PDF打印",
  "不连接蓝牙打印机",
  "不对接优博讯 K319 SDK",
  "不执行 PDA 扫码",
  "不写扫码流水",
  "不改变库存",
  "不生成库存流水",
  "不代表货物已入库",
];

const OBJECT_TYPE_LABELS = {
  YL: "保税原料",
  QQT: "前驱体 / 中间品",
  CP: "成品",
  BHG: "不合格品",
  FCP: "副产品",
  WFD: "外发单",
  FHD: "返还单",
  RKD: "入库单",
  CKD: "出口单",
  PC: "批次",
  TP: "托盘/吨袋",
};

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function display(value, fallback = "-") {
  const text = cleanText(value);
  return text || fallback;
}

function displayLinkedName(item) {
  if (!item) return "";
  return cleanText(item.name) || cleanText(item.code);
}

function displayWeight(value, unit) {
  if (value === undefined || value === null || value === "") return "待确认";
  return `${Number(value)} ${unit || "kg"}`;
}

export function getLabelQrPayload(item = {}) {
  return cleanText(item.qrCode);
}

export function getObjectTypeLabel(item = {}) {
  const code = cleanText(item.objectTypeCode).toUpperCase();
  return OBJECT_TYPE_LABELS[code] || cleanText(item.objectTypeName) || "业务对象";
}

// Keep the shipment identifiers verbatim. Short captions fit the physical 80 × 50 mm label.
const paperCaptions = {
  "zh-CN": { brand: "三元正极进料加工系统", subtitle: "进料加工内部标签", batch: "批号：", supplier: "供应商批号：", packNo: "包装号：", net: "净重：", gross: "毛重：", packaging: "包装：", imported: "进口批次：", handbook: "手册：", status: "状态：", date: "生成日期：" },
  en: { brand: "Ternary Cathode Materials", subtitle: "Processing trade · Internal label", batch: "Lot: ", supplier: "Supplier lot: ", packNo: "Pack ID: ", net: "Net: ", gross: "Gross: ", packaging: "Pack: ", imported: "Import lot: ", handbook: "Handbook: ", status: "Status: ", date: "Issued: " },
  ja: { brand: "三元系正極材・加工貿易", subtitle: "社内管理ラベル", batch: "ロット：", supplier: "仕入先ロット：", packNo: "包装番号：", net: "正味：", gross: "総重量：", packaging: "包装：", imported: "輸入ロット：", handbook: "手冊：", status: "状態：", date: "発行日：" },
};

export function buildLabelModel(item = {}, locale = "zh-CN") {
  const captions = paperCaptions[locale] || paperCaptions["zh-CN"];
  const local = value => translateUI(value, locale);
  const primaryName = cleanText(item.itemNameSnapshot) || displayLinkedName(item.material) || displayLinkedName(item.productItem) || cleanText(item.objectTypeName) || "-";
  const joined = (entries, fallback) => {
    const available = entries.filter(([, value]) => cleanText(value));
    const visible = available.length ? available : fallback;
    return visible.map(([caption, value]) => caption + value).join(" / ");
  };
  const supplier = [[captions.supplier, item.supplierBatchNoSnapshot], [captions.packNo, item.supplierPackageNoSnapshot]];
  const source = [[captions.imported, item.importBatch?.importBatchNo], [captions.handbook, item.manual?.manualNo]];
  const packageParts = [cleanText(item.packageType), local(cleanText(item.packageUnit))].filter(Boolean);
  const sequenceDate = display(item.sequenceDate);

  return {
    brand: captions.brand,
    subtitle: captions.subtitle,
    typeLabel: local(getObjectTypeLabel(item)),
    qrPayload: getLabelQrPayload(item),
    qrCode: display(item.qrCode),
    primaryName,
    batchLine: captions.batch + display(item.batchNoSnapshot),
    supplierLine: joined(supplier, [[captions.supplier, "-"], [captions.packNo, "-"]]),
    weightLine: captions.net + local(displayWeight(item.netWeight, item.weightUnit)) + " / " + captions.gross + local(displayWeight(item.grossWeight, item.weightUnit)),
    packageLine: captions.packaging + (packageParts.join(" / ") || "-"),
    sourceLine: joined(source, [[captions.imported, "-"], [captions.handbook, "-"]]),
    statusLine: captions.status + local(display(item.status)) + " / " + local(item.bondedFlag ? "保税" : "非保税"),
    sequenceDate,
    dateLine: captions.date + sequenceDate,
    printStatus: local(display(item.printStatus)),
  };
}

export function buildPrintableLabels(items = [], selectedIds = new Set(), currentDetail = null) {
  if (selectedIds?.size) {
    return items.filter((item) => selectedIds.has(item.id));
  }
  return currentDetail ? [currentDetail] : [];
}

export function buildLabelPrintTitle(items = []) {
  return `标签预览与打印（${items.length} 张）`;
}

export async function createQrSvgDataUrl(payload) {
  const text = cleanText(payload);
  if (!text) return "";
  const svg = await QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 180,
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
