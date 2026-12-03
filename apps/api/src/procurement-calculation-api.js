const { prisma } = require("./db");
const { ok } = require("./response");
const { requirePermission } = require("./access-control-service");
const { balanceAmount, decimalToNumber, requireLogin } = require("./p1-quantity-utils");

const DEFAULT_PROCUREMENT_CALCULATION_PAGE_PERMISSION = "page.procurement-calculations";
const PROCUREMENT_CALCULATION_PREVIEW_PERMISSION = "action.procurementCalculations.preview";
const PROCUREMENT_CALCULATION_BOUNDARY_NOTE =
  "本测算仅用于内部采购准备参考，不自动生成采购订单，不自动生成进口采购/在途，不自动生成进口批次，不冻结库存或手册余额，不生成库存流水，也不是正式 MRP、财务成本、供应商选择或海关结论。";

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function getProcurementCalculationPermission(action = "view") {
  if (action === "view") return DEFAULT_PROCUREMENT_CALCULATION_PAGE_PERMISSION;
  return `action.procurementCalculations.${action}`;
}

function parseOptionalNonNegative(value, label) {
  if (value === undefined || value === null || value === "") return 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) businessError(`${label}必须是大于或等于 0 的数字`);
  return number;
}

function parseRequiredPositive(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) businessError(`${label}必须大于 0`);
  return number;
}

function validateProcurementCalculationPayload(body = {}) {
  const mode = cleanText(body.mode) || "salesOrder";
  if (!["salesOrder", "manualProduct"].includes(mode)) businessError("测算方式必须是 salesOrder 或 manualProduct");

  const data = {
    mode,
    salesOrderId: cleanText(body.salesOrderId) || undefined,
    manualId: cleanText(body.manualId) || undefined,
    productItemId: cleanText(body.productItemId) || undefined,
    targetQuantity: 0,
    safetyBufferQuantity: parseOptionalNonNegative(body.safetyBufferQuantity, "安全余量"),
    confirmedConsumptionOnly: Boolean(body.confirmedConsumptionOnly),
    includeInTransit: body.includeInTransit === undefined ? true : Boolean(body.includeInTransit),
    includeDeclaredNotInbound: body.includeDeclaredNotInbound === undefined ? true : Boolean(body.includeDeclaredNotInbound),
  };

  if (mode === "salesOrder" && !data.salesOrderId) businessError("请选择销售订单");

  if (mode === "manualProduct") {
    if (!data.manualId) businessError("请选择手册");
    if (!data.productItemId) businessError("请选择成品 / 中间品");
    data.targetQuantity = parseRequiredPositive(body.targetQuantity, "目标成品数量");
  }

  return data;
}

function toNumber(value) {
  return decimalToNumber(value);
}

function roundQuantity(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000;
}

function isDeletedOrDisabled(record) {
  return Boolean(record?.deletedAt) || record?.status === "停用";
}

function isConfirmed(status) {
  return cleanText(status).includes("已确认");
}

function selectConsumptionForMaterial(consumptions = [], options = {}) {
  const candidates = consumptions
    .filter((item) => {
      if (!item || isDeletedOrDisabled(item)) return false;
      if (item.manualId !== options.manualId) return false;
      if (item.productItemId !== options.productItemId) return false;
      if (item.materialId !== options.materialId) return false;
      if (options.confirmedConsumptionOnly) {
        return isConfirmed(item.customsConfirmationStatus) || isConfirmed(item.processConfirmationStatus);
      }
      return true;
    })
    .sort((left, right) => {
      const leftScore = (isConfirmed(left.customsConfirmationStatus) ? 100 : 0) + (isConfirmed(left.processConfirmationStatus) ? 10 : 0);
      const rightScore = (isConfirmed(right.customsConfirmationStatus) ? 100 : 0) + (isConfirmed(right.processConfirmationStatus) ? 10 : 0);
      return rightScore - leftScore;
    });

  const consumption = candidates[0] || null;
  if (!consumption) {
    return {
      consumption: null,
      unitConsumption: 0,
      consumptionBasis: "缺少单耗",
      confirmationLevel: "缺少单耗",
    };
  }

  const declared = toNumber(consumption.declaredUnitConsumption);
  const net = toNumber(consumption.netConsumption);
  const unitConsumption = declared > 0 ? declared : net;

  let confirmationLevel = "未确认";
  if (isConfirmed(consumption.customsConfirmationStatus)) confirmationLevel = "关务已确认";
  else if (isConfirmed(consumption.processConfirmationStatus)) confirmationLevel = "工艺已确认";

  return {
    consumption,
    unitConsumption,
    consumptionBasis: declared > 0 ? "申报单耗" : "净耗",
    confirmationLevel,
  };
}

function addRisk(risks, level, message, item = {}) {
  if (risks.some((risk) => risk.level === level && risk.message === message && risk.materialId === item.materialId)) return;
  risks.push({
    level,
    message,
    sourceModule: item.sourceModule || "procurement-calculation",
    materialId: item.materialId || null,
    productItemId: item.productItemId || null,
    manualId: item.manualId || null,
  });
}

function daysUntil(dateValue, today) {
  if (!dateValue) return null;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - today.getTime()) / 86400000);
}

function getProductFromDemand(demand, context) {
  return demand.productItem || demand.product || context.products?.find((item) => item.id === demand.productItemId) || null;
}

function getMaterialById(context, materialId) {
  return context.materials?.find((item) => item.id === materialId) || null;
}

function getManualById(context, manualId) {
  return context.manuals?.find((item) => item.id === manualId) || null;
}

function getDemandLines(input, context) {
  if (input.mode === "manualProduct") {
    const product = context.products?.find((item) => item.id === input.productItemId) || null;
    const manual = context.manuals?.find((item) => item.id === input.manualId) || null;
    return [
      {
        id: "manual-product",
        salesOrderId: null,
        salesOrderNo: null,
        projectId: manual?.projectId || null,
        salesOrderItemId: null,
        manualId: input.manualId,
        productItemId: input.productItemId,
        productItem: product,
        demandQuantity: input.targetQuantity,
        unit: product?.unit || "千克",
        plannedDeliveryDate: null,
      },
    ];
  }

  const order = context.salesOrders?.find((item) => item.id === input.salesOrderId);
  if (!order) businessError("销售订单不存在或已停用", 404, "NOT_FOUND");
  const items = (order.items || []).filter((item) => !isDeletedOrDisabled(item) && item.itemStatus !== "已取消");
  return items.map((item) => ({
    id: item.id,
        salesOrderId: order.id,
        salesOrderNo: order.orderNo,
        projectId: order.projectId || null,
        salesOrderItemId: item.id,
    manualId: item.manualId || order.manualId || null,
    productItemId: item.productItemId,
    productItem: item.productItem || item.product || null,
    demandQuantity: toNumber(item.occupiedQuantity) || toNumber(item.orderQuantity),
    unit: item.unit || order.unit || "千克",
    plannedDeliveryDate: item.plannedDeliveryDate || order.plannedDeliveryDate || null,
    orderStatus: order.orderStatus,
    documentStatus: order.documentStatus,
  }));
}

function getCandidateMaterialIds(demand, context) {
  const ids = new Set();
  for (const item of context.consumptions || []) {
    if (isDeletedOrDisabled(item)) continue;
    if (item.manualId === demand.manualId && item.productItemId === demand.productItemId) ids.add(item.materialId);
  }
  for (const item of context.manualBalanceItems || []) {
    if (isDeletedOrDisabled(item)) continue;
    if (item.manualId === demand.manualId && item.itemKind === "material" && item.materialId) ids.add(item.materialId);
  }
  return Array.from(ids);
}

function getDomesticProjectMaterialCandidates(demand, context) {
  if (!demand.projectId) return [];
  return (context.projectMaterialItems || []).filter((item) => {
    if (!item || isDeletedOrDisabled(item)) return false;
    if (!item.participatesInProcurementCalculation) return false;
    if (item.projectId !== demand.projectId) return false;
    if (item.manualId && demand.manualId && item.manualId !== demand.manualId) return false;
    if (item.manualId && !demand.manualId) return false;
    if (item.productItemId && item.productItemId !== demand.productItemId) return false;
    if (item.bondedAttribute === "bonded") return false;
    if (item.affectsManualBalance || item.affectsBondedDeduction) return false;
    return true;
  });
}

async function loadProjectMaterialItemsForCalculation(projectIds) {
  const ids = uniqueIds(projectIds);
  if (!ids.length) return [];
  return prisma.projectMaterialItem.findMany({
    where: {
      projectId: { in: ids },
      deletedAt: null,
      status: { not: "停用" },
      participatesInProcurementCalculation: true,
    },
    include: {
      material: true,
      productItem: true,
      manual: true,
    },
  });
}

function getManualBalanceItem(context, manualId, materialId) {
  return (context.manualBalanceItems || []).find(
    (item) => !isDeletedOrDisabled(item) && item.manualId === manualId && item.itemKind === "material" && item.materialId === materialId,
  ) || null;
}

function getInTransitQuantity(context, manualId, materialId, unit) {
  return (context.importProcurements || []).reduce((total, procurement) => {
    if (!procurement || isDeletedOrDisabled(procurement)) return total;
    if (procurement.manualId !== manualId) return total;
    if (["已取消", "异常关闭"].includes(procurement.procurementStatus)) return total;
    const legacyLinked = procurement.linkedImportBatchId && procurement.procurementStatus === "已关联进口批次";

    return total + (procurement.items || []).reduce((itemTotal, item) => {
      if (!item || isDeletedOrDisabled(item)) return itemTotal;
      if (item.materialId !== materialId) return itemTotal;
      const assignments = item.allocations || [];
      if (!assignments.length && (legacyLinked || item.itemStatus === "已关联进口批次")) return itemTotal;
      const shipped = toNumber(item.shippedQuantity);
      const planned = toNumber(item.plannedQuantity);
      const rowUnit = item.unit ?? unit;
      let pending = balanceAmount(shipped > 0 ? shipped : planned, rowUnit, unit, "采购在途");
      // Declared allocations are covered by declared-not-received or stock.
      for (const row of assignments) {
        const batch = row.importBatch;
        if (row.materialId !== materialId || row.manualId !== manualId || !batch || isDeletedOrDisabled(batch) ||
            batch.manualId !== manualId || batch.materialId !== materialId ||
            balanceAmount(row.quantity, row.unit, batch.unit, "采购分摊").gt(batch.declaredQuantity)) {
          businessError("采购分摊的批次、手册、料件或数量待核，暂无法计算在途。", 409, "BALANCE_RECONCILIATION_REQUIRED");
        }
        pending = pending.minus(balanceAmount(row.quantity, row.unit, unit, "采购分摊"));
      }
      return itemTotal + Math.max(0, pending.toNumber());
    }, 0);
  }, 0);
}

function getDeclaredNotInboundQuantity(context, manualId, materialId, unit) {
  return (context.importBatches || []).reduce((total, batch) => {
    if (!batch || isDeletedOrDisabled(batch)) return total;
    if (batch.manualId !== manualId || batch.materialId !== materialId) return total;
    return total + balanceAmount(Math.max(toNumber(batch.declaredQuantity) - toNumber(batch.inboundQuantity), 0), batch.unit ?? unit, unit, "已报关未入库").toNumber();
  }, 0);
}

function getRiskRank(level) {
  return { 高: 3, 中: 2, 低: 1 }[level] || 0;
}

function buildProcurementCalculationPreview({ input, context }) {
  const today = context.today || new Date();
  const demands = getDemandLines(input, context);
  const risks = [];
  const items = [];
  const domesticProjectMaterials = [];

  for (const demand of demands) {
    const product = getProductFromDemand(demand, context);
    const manual = getManualById(context, demand.manualId);

    if (!demand.manualId) {
      addRisk(risks, "高", "销售订单或测算条件未绑定手册，无法判断手册料件占用。", demand);
    }
    if (product && product.includedInManual === false) {
      addRisk(risks, "高", `成品 ${product.name || product.code || demand.productItemId} 未纳入手册。`, demand);
    }
    if (demand.orderStatus === "已确认" && !demand.manualId) {
      addRisk(risks, "高", "销售订单已确认但未绑定手册。", demand);
    }
    if (demand.documentStatus === "待补充") {
      addRisk(risks, "低", "销售订单资料状态为待补充。", demand);
    }

    const deliveryDays = daysUntil(demand.plannedDeliveryDate, today);
    const candidateMaterialIds = getCandidateMaterialIds(demand, context);
    if (candidateMaterialIds.length === 0 && demand.manualId) {
      addRisk(risks, "高", `成品 ${product?.name || demand.productItemId} 缺少单耗，无法准确反推料件需求。`, demand);
    }

    for (const materialId of candidateMaterialIds) {
      const material = getMaterialById(context, materialId);
      const selected = selectConsumptionForMaterial(context.consumptions || [], {
        manualId: demand.manualId,
        productItemId: demand.productItemId,
        materialId,
        confirmedConsumptionOnly: input.confirmedConsumptionOnly,
      });
      const balanceItem = getManualBalanceItem(context, demand.manualId, materialId);
      const requiredQuantity = roundQuantity(toNumber(demand.demandQuantity) * toNumber(selected.unitConsumption));
      const materialUnit = material?.unit || demand.unit || "千克";
      const stock = toNumber(balanceItem?.currentStockQuantity);
      const currentStockQuantity = roundQuantity(Math.sign(stock) * balanceAmount(Math.abs(stock),
        balanceItem?.registeredUnit ?? materialUnit, materialUnit, "料件库存").toNumber());
      const inTransitQuantity = input.includeInTransit ? roundQuantity(getInTransitQuantity(context, demand.manualId, materialId, materialUnit)) : 0;
      const declaredNotInboundQuantity = input.includeDeclaredNotInbound
        ? roundQuantity(getDeclaredNotInboundQuantity(context, demand.manualId, materialId, materialUnit))
        : 0;
      const safetyBufferQuantity = roundQuantity(input.safetyBufferQuantity || 0);
      const suggestedPurchaseQuantity = roundQuantity(
        Math.max(requiredQuantity + safetyBufferQuantity - currentStockQuantity - inTransitQuantity - declaredNotInboundQuantity, 0),
      );
      let riskLevel = "低";
      const riskNotes = [];

      if (!selected.consumption) {
        riskLevel = "高";
        riskNotes.push("缺少单耗，无法准确测算。");
        addRisk(risks, "高", `料件 ${material?.name || materialId} 缺少单耗。`, { ...demand, materialId });
      } else if (selected.confirmationLevel === "未确认") {
        riskLevel = "中";
        riskNotes.push("单耗未确认，需工艺或关务复核。");
        addRisk(risks, "中", `料件 ${material?.name || materialId} 单耗未确认。`, { ...demand, materialId });
      }

      if (material && material.includedInManual === false) {
        riskLevel = "高";
        riskNotes.push("料件未纳入手册。");
        addRisk(risks, "高", `料件 ${material.name || material.code || materialId} 未纳入手册。`, { ...demand, materialId });
      }
      if (!balanceItem) {
        riskLevel = riskLevel === "高" ? riskLevel : "中";
        riskNotes.push("未找到对应手册余额项，需关务复核。");
        addRisk(risks, "中", `料件 ${material?.name || materialId} 未找到对应手册余额项。`, { ...demand, materialId });
      } else if (balanceItem.balanceStatus !== "正常" || toNumber(balanceItem.remainingQuantity) < 0) {
        riskLevel = "高";
        riskNotes.push("手册余额异常。");
        addRisk(risks, "高", `料件 ${material?.name || materialId} 手册余额异常。`, { ...demand, materialId });
      }
      if (suggestedPurchaseQuantity > 0) {
        const level = deliveryDays !== null && deliveryDays >= 0 && deliveryDays <= 14 ? "高" : "中";
        riskLevel = getRiskRank(level) > getRiskRank(riskLevel) ? level : riskLevel;
        riskNotes.push("当前库存、在途和已报关未入库仍不足。");
        addRisk(risks, level, `料件 ${material?.name || materialId} 存在采购缺口。`, { ...demand, materialId });
      }
      if (safetyBufferQuantity <= 0) {
        riskNotes.push("安全余量未填写。");
      }

      items.push({
        id: `${demand.id}-${materialId}`,
        salesOrderId: demand.salesOrderId,
        salesOrderNo: demand.salesOrderNo,
        salesOrderItemId: demand.salesOrderItemId,
        manualId: demand.manualId,
        manualNo: manual?.manualNo || null,
        productItemId: demand.productItemId,
        productCode: product?.code || null,
        productName: product?.name || null,
        materialId,
        materialCode: material?.code || null,
        materialName: material?.name || null,
        hsCode: material?.hsCode || null,
        unit: material?.unit || demand.unit || "千克",
        productDemandQuantity: roundQuantity(toNumber(demand.demandQuantity)),
        unitConsumption: roundQuantity(selected.unitConsumption),
        consumptionBasis: selected.consumptionBasis,
        confirmationLevel: selected.confirmationLevel,
        requiredQuantity,
        currentStockQuantity,
        inTransitQuantity,
        declaredNotInboundQuantity,
        safetyBufferQuantity,
        suggestedPurchaseQuantity,
        balanceStatus: balanceItem?.balanceStatus || "未找到",
        riskLevel,
        riskNote: riskNotes.join("；") || "暂无明显风险。",
      });
    }

    for (const projectMaterial of getDomesticProjectMaterialCandidates(demand, context)) {
      const material = projectMaterial.material || getMaterialById(context, projectMaterial.materialId);
      const unitConsumption = toNumber(projectMaterial.estimatedUnitConsumption);
      const lossRate = toNumber(projectMaterial.estimatedLossRate);
      const safetyBufferQuantity = roundQuantity(toNumber(projectMaterial.safetyBufferQuantity));
      const productDemandQuantity = roundQuantity(toNumber(demand.demandQuantity));
      const estimatedRequirementQuantity = unitConsumption > 0
        ? roundQuantity(productDemandQuantity * unitConsumption * (1 + Math.max(lossRate, 0)))
        : 0;
      const suggestedDomesticPurchaseQuantity = roundQuantity(estimatedRequirementQuantity + safetyBufferQuantity);
      const riskNotes = [];
      let riskLevel = "低";

      if (!(unitConsumption > 0)) {
        riskLevel = "中";
        riskNotes.push("未填写预计单位用量，需人工补充预计用量。");
        addRisk(risks, "中", `国产项目物料 ${material?.name || projectMaterial.materialId} 未填写预计单位用量。`, {
          ...demand,
          materialId: projectMaterial.materialId,
          sourceModule: "project-materials",
        });
      }
      if (projectMaterial.includedInManual || projectMaterial.affectsManualBalance || projectMaterial.affectsBondedDeduction) {
        riskLevel = "高";
        riskNotes.push("国产项目物料管控标记异常，请确认未纳入保税扣减。");
        addRisk(risks, "高", `国产项目物料 ${material?.name || projectMaterial.materialId} 管控标记异常。`, {
          ...demand,
          materialId: projectMaterial.materialId,
          sourceModule: "project-materials",
        });
      }

      domesticProjectMaterials.push({
        id: `${demand.id}-${projectMaterial.id}`,
        projectMaterialId: projectMaterial.id,
        salesOrderId: demand.salesOrderId,
        salesOrderNo: demand.salesOrderNo,
        salesOrderItemId: demand.salesOrderItemId,
        projectId: demand.projectId,
        manualId: demand.manualId,
        productItemId: demand.productItemId,
        productCode: product?.code || null,
        productName: product?.name || null,
        materialId: projectMaterial.materialId,
        materialCode: material?.code || null,
        materialName: material?.name || null,
        materialRole: projectMaterial.materialRole,
        materialControlType: projectMaterial.materialControlType,
        bondedAttribute: projectMaterial.bondedAttribute,
        sourceType: projectMaterial.sourceType,
        includedInManual: Boolean(projectMaterial.includedInManual),
        affectsManualBalance: Boolean(projectMaterial.affectsManualBalance),
        affectsBondedDeduction: Boolean(projectMaterial.affectsBondedDeduction),
        unit: projectMaterial.unit || material?.unit || demand.unit || "千克",
        productDemandQuantity,
        estimatedUnitConsumption: roundQuantity(unitConsumption),
        estimatedLossRate: roundQuantity(lossRate),
        estimatedRequirementQuantity,
        safetyBufferQuantity,
        suggestedDomesticPurchaseQuantity,
        riskLevel,
        riskNote: riskNotes.join("；") || "国产非保税项目物料，仅供项目采购准备参考。",
        boundaryNote: "国产项目物料单独展示，不参与保税扣减，不影响手册余额，不进入进口料件倒挂预警，不生成库存流水。",
      });
    }
  }

  const summary = {
    mode: input.mode,
    demandLineCount: demands.length,
    productDemandQuantity: roundQuantity(demands.reduce((total, item) => total + toNumber(item.demandQuantity), 0)),
    materialCount: new Set(items.map((item) => item.materialId)).size,
    requiredQuantityTotal: roundQuantity(items.reduce((total, item) => total + item.requiredQuantity, 0)),
    currentStockTotal: roundQuantity(items.reduce((total, item) => total + item.currentStockQuantity, 0)),
    inTransitTotal: roundQuantity(items.reduce((total, item) => total + item.inTransitQuantity, 0)),
    declaredNotInboundTotal: roundQuantity(items.reduce((total, item) => total + item.declaredNotInboundQuantity, 0)),
    suggestedPurchaseTotal: roundQuantity(items.reduce((total, item) => total + item.suggestedPurchaseQuantity, 0)),
    domesticProjectMaterialCount: domesticProjectMaterials.length,
    suggestedDomesticPurchaseTotal: roundQuantity(
      domesticProjectMaterials.reduce((total, item) => total + item.suggestedDomesticPurchaseQuantity, 0),
    ),
    highRiskCount: risks.filter((risk) => risk.level === "高").length,
    mediumRiskCount: risks.filter((risk) => risk.level === "中").length,
    lowRiskCount: risks.filter((risk) => risk.level === "低").length,
  };

  return {
    summary,
    items,
    domesticProjectMaterials,
    risks,
    sourceNotes: [
      "销售订单模式读取订单明细和明细/主表手册；手册成品模式读取指定手册、成品和目标数量。",
      "单耗优先使用关务已确认，其次工艺已确认，再其次未确认单耗并提示复核；单耗值优先申报单耗，否则净耗。",
      "当前库存优先读取手册余额项；在途数量来自进口采购与在途；已报关未入库来自进口批次差额。",
      "建议采购量小于 0 时按 0 展示，不自动生成任何采购、进口或库存动作。",
      "国产项目物料来自项目物料清单并单独分区展示，不混入保税料件建议采购量。",
    ],
    boundaryNote: PROCUREMENT_CALCULATION_BOUNDARY_NOTE,
    generatedAt: new Date().toISOString(),
  };
}

function uniqueIds(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

async function loadPreviewContext(input) {
  let salesOrders = [];
  let manualIds = [];
  let productIds = [];
  let projectIds = [];

  if (input.mode === "salesOrder") {
    salesOrders = await prisma.salesOrder.findMany({
      where: { id: input.salesOrderId, deletedAt: null, status: { not: "停用" } },
      include: {
        manual: true,
        items: {
          where: { deletedAt: null, status: { not: "停用" } },
          include: { productItem: true, manual: true },
        },
      },
    });
    if (!salesOrders.length) businessError("销售订单不存在或已停用", 404, "NOT_FOUND");
    manualIds = uniqueIds(salesOrders.flatMap((order) => [order.manualId, ...(order.items || []).map((item) => item.manualId)]));
    productIds = uniqueIds(salesOrders.flatMap((order) => (order.items || []).map((item) => item.productItemId)));
    projectIds = uniqueIds(salesOrders.map((order) => order.projectId));
  } else {
    manualIds = [input.manualId];
    productIds = [input.productItemId];
  }

  const [manuals, products, consumptions, manualBalanceItems] = await Promise.all([
    prisma.processingManual.findMany({ where: { id: { in: manualIds }, deletedAt: null } }),
    prisma.productItem.findMany({ where: { id: { in: productIds }, deletedAt: null } }),
    prisma.consumption.findMany({
      where: {
        manualId: { in: manualIds },
        productItemId: { in: productIds },
        deletedAt: null,
        status: { not: "停用" },
      },
      include: { material: true, productItem: true, manual: true },
    }),
    prisma.manualBalanceItem.findMany({
      where: {
        manualId: { in: manualIds },
        itemKind: "material",
        deletedAt: null,
      },
      include: { material: true },
    }),
  ]);
  const projectMaterialProjectIds = uniqueIds([...projectIds, ...manuals.map((item) => item.projectId)]);
  const projectMaterialItems = await loadProjectMaterialItemsForCalculation(projectMaterialProjectIds);

  const materialIds = uniqueIds([
    ...consumptions.map((item) => item.materialId),
    ...manualBalanceItems.map((item) => item.materialId),
    ...projectMaterialItems.map((item) => item.materialId),
  ]);

  const [materials, importProcurements, importBatches] = await Promise.all([
    prisma.material.findMany({ where: { id: { in: materialIds }, deletedAt: null } }),
    prisma.importProcurement.findMany({
      where: { manualId: { in: manualIds }, deletedAt: null, status: { not: "停用" } },
      include: {
        items: {
          where: { deletedAt: null, status: { not: "停用" } },
          include: { material: true, allocations: { include: { importBatch: true } } },
        },
      },
    }),
    prisma.importBatch.findMany({
      where: { manualId: { in: manualIds }, deletedAt: null },
      include: { material: true },
    }),
  ]);

  return {
    salesOrders,
    manuals,
    products,
    materials,
    consumptions,
    manualBalanceItems,
    projectMaterialItems,
    importProcurements,
    importBatches,
  };
}

async function handleProcurementCalculationApi(req, res, path, url, readJson, apiPrefix = "/api/v1") {
  if (req.method === "POST" && path === `${apiPrefix}/procurement-calculations/preview`) {
    const user = await requireLogin(req);
    await requirePermission(user, DEFAULT_PROCUREMENT_CALCULATION_PAGE_PERMISSION);
    await requirePermission(user, PROCUREMENT_CALCULATION_PREVIEW_PERMISSION);
    const input = validateProcurementCalculationPayload(await readJson(req));
    const context = await loadPreviewContext(input);
    return ok(res, buildProcurementCalculationPreview({ input, context }));
  }

  return false;
}

module.exports = {
  DEFAULT_PROCUREMENT_CALCULATION_PAGE_PERMISSION,
  PROCUREMENT_CALCULATION_BOUNDARY_NOTE,
  buildProcurementCalculationPreview,
  getProcurementCalculationPermission,
  handleProcurementCalculationApi,
  selectConsumptionForMaterial,
  validateProcurementCalculationPayload,
};
