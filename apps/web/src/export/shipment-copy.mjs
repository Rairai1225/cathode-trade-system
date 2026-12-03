const shipmentCopy = {
  domestic: {
    label: "境内交付",
    link: "查看该境内交付单",
    title: "境内交付单详情",
    note: "这张单记录本企业向境内收货方交付的情况。客户后续是否出口，需要另查客户的出口凭证。",
  },
  direct: {
    label: "直接出口",
    link: "查看该出口单",
    title: "直接出口单详情",
    note: "这张单记录本企业直接出口的情况，请分别核对出库、报关和出口完成状态。",
  },
  unknown: {
    label: "交付方式待核实",
    link: "查看该出货单",
    title: "出货单详情",
    note: "现有交付路线不足以判断这批货是境内交付还是本企业直接出口，请核对订单和原始单据。",
  },
};

export function getShipmentCopy(kind) {
  return shipmentCopy[kind] ?? shipmentCopy.unknown;
}
