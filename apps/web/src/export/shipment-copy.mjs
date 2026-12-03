const shipmentCopy = {
  domestic: {
    label: "境内交付",
    link: "查看该境内交付单",
    title: "境内交付单详情",
    note: "这张单记录本企业向境内收货方交付的情况。客户后续是否出口，需要另查客户的出口凭证。",
    destination: "境内收货方或地点",
    routeDestination: "路线交接地点",
    documents: "交接资料状态",
    logistics: "运输单号",
    documentHelp: "请按本次境内交货核对出库单、运输记录和交接凭据。",
  },
  direct: {
    label: "直接出口",
    link: "查看该出口单",
    title: "直接出口单详情",
    note: "这张单记录本企业直接出口的情况，请分别核对出库、报关和出口完成状态。",
    destination: "目的国家/地区",
    routeDestination: "目的国",
    documents: "单证状态",
    logistics: "物流/提单/运单号",
    documentHelp: "这里登记出货和单证进度。商业发票、装箱单、提单和报关单需在相应业务渠道办理。",
  },
  unknown: {
    label: "交付方式待核实",
    link: "查看该出货单",
    title: "出货单详情",
    note: "现有交付路线不足以判断这批货是境内交付还是本企业直接出口，请核对订单和原始单据。",
    destination: "交付目的地",
    routeDestination: "交付目的地",
    documents: "出货资料状态",
    logistics: "运输单号",
    documentHelp: "请根据订单和原始单据核对交付方式，再确认需要哪些资料。",
  },
};

export function getShipmentCopy(kind) {
  return Object.hasOwn(shipmentCopy, kind) ? shipmentCopy[kind] : shipmentCopy.unknown;
}

export function recordedExportDateLabel(batch) {
  if (batch.shipmentKind === "direct") return "台账登记的出口日期";
  return batch.actualExportDate ? "原单登记的出口日期" : null;
}
