// The linked order route describes this company's part in the shipment.
function getShipmentKind(routeType) {
  switch (routeType) {
    case "transfer_delivery":
    case "domestic_transfer_then_export":
      return "domestic";
    case "direct_export":
      return "direct";
    default:
      return "unknown";
  }
}

function isCompanyExportComplete(batch) {
  return getShipmentKind(batch.salesOrderExportRoute?.routeType) === "direct" &&
    Boolean(batch.actualExportDate || batch.exportStatus === "已出口");
}

module.exports = { getShipmentKind, isCompanyExportComplete };
