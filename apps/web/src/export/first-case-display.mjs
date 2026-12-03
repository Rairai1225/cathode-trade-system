// Only the labels shipped with the fictional CASE-F01 records have aliases.
// A renamed record or an identically named record with another code keeps its own text.
const masterNames = new Map([
  ["CASE-F01-PROJECT", ["首册方案 · 三元正极两段加工演练", "Two-stage ternary cathode processing demo", "三元系正極材の二段階加工事例"]],
  ["CASE-F01-BUY", ["案例境外采购方", "Demo overseas buyer", "架空の海外購入者"]],
  ["CASE-F01-CAM", ["案例三元正极成品", "Demo finished ternary cathode material", "架空の三元系正極材（完成品）"]],
]);

const deliveryLabels = {
  destination: ["案例境内收货工厂", "Demo receiving plant in China", "架空の中国国内の納入先工場"],
  note: ["模拟本环节交接，客户后续出口未验。", "This demo records the handover. The customer's subsequent export has not been verified.", "この事例は国内での引渡しまでを記録しています。顧客によるその後の輸出は未確認です。"],
  customs: ["关务岗", "Customs officer", "通関担当者"],
  route: ["演练选定分支 · 境内结转交付", "Domestic delivery for further processing", "中国国内の工場への引渡し（追加加工）"],
  handover: ["案例境内交接点", "Demo handover point in China", "架空の中国国内の引渡場所"],
  terms: ["按案例交接约定", "As agreed for the demo handover", "事例の引渡条件による"],
};

function exactAlias(value, entry, locale) {
  if (!entry || value !== entry[0]) return value;
  if (locale === "en") return entry[1];
  if (locale === "ja") return entry[2];
  return value;
}

export function firstCaseName(code, name, locale) {
  return exactAlias(name, masterNames.get(code), locale);
}

export function firstCaseDeliveryView(batch, locale) {
  if (!batch || locale === "zh-CN" || batch.manualId !== "case-f01-manual" ||
      !["CASE-F01-DEL-A", "CASE-F01-DEL-B"].includes(batch.exportBatchNo)) return batch;
  const route = batch.salesOrderExportRoute;
  const officer = batch.customsConfirmedBy;
  return {
    ...batch,
    buyerName: firstCaseName(batch.customer?.code, batch.buyerName, locale),
    destinationCountryOrRegion: exactAlias(batch.destinationCountryOrRegion, deliveryLabels.destination, locale),
    remark: exactAlias(batch.remark, deliveryLabels.note, locale),
    customsConfirmedBy: officer?.id === "demo-user-customs"
      ? { ...officer, name: exactAlias(officer.name, deliveryLabels.customs, locale) }
      : officer,
    salesOrderExportRoute: route?.routeNo === "CASE-F01-TRANSFER" ? {
      ...route,
      routeName: exactAlias(route.routeName, deliveryLabels.route, locale),
      destinationCountry: exactAlias(route.destinationCountry, deliveryLabels.handover, locale),
      tradeTerm: exactAlias(route.tradeTerm, deliveryLabels.terms, locale),
    } : route,
  };
}
