// Fictional demonstration data. The transaction only initializes an empty portfolio database.
import database from "../src/db.js";
import { seedFieldExample } from "./seed-field.mjs";
import { seedElementBatches } from "./seed-element-batches.mjs";
import { repairSeededReleaseState } from "./seed-release-state.mjs";
import { seedIssueOrigin } from "./seed-issue-origin.mjs";
import { seedFactoryHandoffs } from "./seed-factory-handoffs.mjs";
import { seedMaterialReview } from "./seed-material-review.mjs";
import accessCatalog from "../src/access-control-data.js";
import qrCatalog from "../src/qr-object-code-data.js";
import stateCatalog from "../src/object-state-rule-data.js";
import { businessEnums, ledgerDictionaryDefaults } from "../../../packages/shared/src/business-enums.js";

const { prisma } = database;
const { ROLE_DEFINITIONS, PERMISSION_CATALOG, DEFAULT_ROLE_PERMISSIONS } = accessCatalog;
const baseDate = process.env.PORTFOLIO_DEMO_DATE || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) throw new Error("PORTFOLIO_DEMO_DATE 应为 YYYY-MM-DD");
function day(offset) {
  const date = new Date(`${baseDate}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

const dictionaryGroups = [
  ...Object.entries(ledgerDictionaryDefaults),
  ["客户类型", businessEnums.customerTypes],
  ["客户状态", businessEnums.customerStatuses],
  ["项目状态", businessEnums.projectStatuses],
  ["用户角色", businessEnums.userRoles],
  ["手册状态", businessEnums.manualStatuses],
  ["手册数据状态", businessEnums.manualDataStatuses],
  ["外发加工备案状态", businessEnums.outsourcedFilingStatuses],
  ["单耗状态", businessEnums.consumptionStatuses],
  ["资料准备状态", businessEnums.documentPreparationStatuses],
  ["资料类别", businessEnums.documentCategories],
  ["料件类型", businessEnums.materialTypes],
  ["料件来源", businessEnums.materialSources],
  ["物料类型", businessEnums.itemTypes],
  ["大小颗粒类型", businessEnums.particleTypes],
  ["工艺阶段", businessEnums.processStages],
  ["任务类型", businessEnums.taskTypes],
  ["任务状态", businessEnums.taskStatuses],
  ["任务优先级", businessEnums.taskPriorities],
  ["风险类型", businessEnums.riskTypes],
  ["风险等级", businessEnums.riskLevels],
  ["风险状态", businessEnums.riskStatuses],
  ["文件类别", businessEnums.fileCategories],
];

async function seedCatalogs(db) {
  const roles = {};
  for (const role of ROLE_DEFINITIONS) roles[role.code] = await db.role.create({ data: role });
  const permissions = {};
  for (const p of PERMISSION_CATALOG) permissions[p.code] = await db.permission.create({ data: p });
  for (const [code, values] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    for (const permissionCode of new Set(values)) {
      if (permissions[permissionCode])
        await db.rolePermission.create({
          data: { roleId: roles[code].id, permissionId: permissions[permissionCode].id },
        });
    }
  }
  for (const [category, values] of dictionaryGroups) {
    for (const [i, value] of [...new Set(values)].entries())
      await db.dictionaryItem.create({ data: { category, value, label: value, sortOrder: i + 1 } });
  }
  const qrTypes = {};
  for (const row of qrCatalog.QR_OBJECT_CODE_SEED_ITEMS)
    qrTypes[row.code] = await db.qrObjectCode.create({ data: row });
  for (const row of stateCatalog.OBJECT_STATE_RULE_SEED_ITEMS) {
    const qr = qrTypes[row.objectTypeCode];
    await db.objectStateRule.create({
      data: { ...row, qrObjectCodeId: qr.id, objectTypeName: qr.name, objectCategory: qr.category },
    });
  }
  return { roles, qrTypes };
}

async function seedDemo(db) {
  const previous = await db.processingManual.findUnique({ where: { manualNo: "DEMO-MAN-01" } });
  if (previous && (await db.attachment.findUnique({ where: { id: "demo-seed-complete" } }))) {
    await repairSeededReleaseState(db);
    const role = await db.role.findUniqueOrThrow({ where: { code: "readonly" } });
    const permission = await db.permission.findUniqueOrThrow({
      where: { code: "action.procurementCalculations.preview" },
    });
    await db.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
      create: { roleId: role.id, permissionId: permission.id },
      update: {},
    });
    console.log("虚构案例已经就绪，保留已有演示操作。");
    return;
  }
  if ((await db.user.count()) || (await db.processingManual.count()) || (await db.role.count())) {
    throw new Error("演示初始化仅可用于空库；此数据库中已有其他数据。");
  }
  const { roles, qrTypes } = await seedCatalogs(db);
  const users = {};
  for (const [key, roleCode, name] of [
    ["viewer", "readonly", "演示观察员"],
    ["editor", "admin", "本地演示维护员"],
    ["quality", "quality", "质检岗"],
    ["customs", "customs", "关务岗"],
    ["warehouse", "warehouse", "仓储岗"],
    ["sales", "sales", "销售岗"],
  ]) {
    const role = roles[roleCode];
    users[key] = await db.user.create({
      data: {
        id: `demo-user-${key}`,
        name,
        email: `${key}@example.test`,
        department: role.name,
        role: role.name,
        roleCode,
        roleId: role.id,
        status: "启用",
      },
    });
  }
  const buyer = await db.customer.create({
    data: {
      code: "DEMO-BUYER-01",
      name: "示例电芯采购方",
      countryOrRegion: "演示市场甲",
      customerType: "海外客户",
      status: "合作中",
      ownerId: users.sales.id,
    },
  });
  await db.customerSubjectRelation.create({
    data: {
      mainCustomerId: buyer.id,
      subjectName: "演示收货中心",
      subjectCountryOrRegion: "演示市场甲",
      subjectType: "收货主体",
    },
  });
  await db.contact.create({
    data: { customerId: buyer.id, name: "演示采购岗", role: "采购", email: "buying@example.test" },
  });
  const project = await db.project.create({
    data: {
      code: "DEMO-PROJECT-01",
      name: "正极材料试制与交付演示",
      customerId: buyer.id,
      ownerId: users.sales.id,
      status: "执行中",
      involvedProductNote: "NCM-D01、NCM-D02。产品和数量均为虚构。",
    },
  });
  const manual = await db.processingManual.create({
    data: {
      id: "demo-manual-01",
      manualNo: "DEMO-MAN-01",
      unifiedNo: "SIM-MANUAL-01",
      projectId: project.id,
      dataStatus: "已确认",
      supervisingCustoms: "虚构监管点",
      operatingEnterprise: "运营工厂",
      processingEnterprise: "委外工厂",
      operatingEnterpriseCustomsCode: "SIM-OP",
      processingEnterpriseCustomsCode: "SIM-SUB",
      validFrom: day(-35),
      validTo: day(75),
      verificationDeadline: day(95),
      involvesOutsourcedProcessing: true,
      outsourcedFilingStatus: "已备案",
      consumptionDeclarationStatus: "已申报",
      status: "执行中",
      remark: "虚构教学案例，所有编号和系数仅用于本地演示。",
    },
  });
  const warehouse = await db.warehouse.create({
    data: {
      warehouseCode: "DEMO-WH",
      warehouseName: "演示保税仓",
      bondedFlag: true,
      ownerCompany: "运营工厂",
    },
  });
  const location = await db.storageLocation.create({
    data: {
      warehouseId: warehouse.id,
      locationCode: "DEMO-BIN-01",
      locationName: "演示库位甲",
      bondedFlag: true,
    },
  });
  const supplier = await db.supplier.create({
    data: {
      supplierCode: "DEMO-SUP",
      supplierName: "虚构原料供应商",
      contactEmail: "supply@example.test",
    },
  });
  const carrier = await db.carrier.create({
    data: { carrierCode: "DEMO-CARRIER", carrierName: "虚构运输服务商" },
  });
  const materials = [];
  for (const [suffix, name] of [
    ["01", "演示前驱原料甲"],
    ["02", "演示混配料乙"],
  ]) {
    materials.push(
      await db.material.create({
        data: {
          code: `DEMO-RAW-${suffix}`,
          name,
          materialType: "原料",
          materialSource: "进口",
          hsCode: "SIM-RAW",
          unit: "kg",
          includedInManual: true,
        },
      }),
    );
  }
  const [raw, additive] = materials;
  const products = [];
  for (const [code, name, isFinalExportProduct] of [
    ["NCM-D01", "演示正极甲", true],
    ["NCM-D02", "演示正极乙", true],
    ["DEMO-WIP-01", "演示中间料", false],
  ]) {
    products.push(
      await db.productItem.create({
        data: {
          code,
          name,
          itemType: isFinalExportProduct ? "最终成品" : "中间品",
          particleType: "模拟规格",
          unit: "kg",
          includedInManual: true,
          isExportFinishedProduct: isFinalExportProduct,
        },
      }),
    );
  }
  const [product, alternate, intermediate] = products;
  const sales = await db.salesOrder.create({
    data: {
      orderNo: "DEMO-ORDER-01",
      customerId: buyer.id,
      projectId: project.id,
      manualId: manual.id,
      buyerName: buyer.name,
      finalCustomerName: "演示收货中心",
      destinationCountryOrRegion: "演示市场甲",
      deliveryMode: "分批交付",
      tradeTerm: "FCA",
      plannedDeliveryDate: day(5),
      orderStatus: "执行中",
      priority: "中",
      ownerId: users.sales.id,
      unit: "kg",
    },
  });
  const line = await db.salesOrderItem.create({
    data: {
      salesOrderId: sales.id,
      productItemId: product.id,
      manualId: manual.id,
      orderQuantity: 84,
      occupiedQuantity: 84,
      unit: "kg",
    },
  });
  const route = await db.routeTemplate.create({
    data: { name: "虚构加工路线甲", applicableProductId: product.id },
  });
  for (const [i, stage, factory, input, output] of [
    [1, "委外制备", "委外工厂", raw.name, intermediate.name],
    [2, "混配成品", "运营工厂", intermediate.name + "、" + additive.name, product.name],
  ]) {
    await db.routeTemplateStep.create({
      data: {
        routeTemplateId: route.id,
        sequence: i,
        processStage: stage,
        processingLocation: factory,
        processingEnterprise: factory,
        inputMaterialNote: input,
        outputMaterialNote: output,
        particleType: "模拟规格",
        filingDescription: "虚构教学步骤",
      },
    });
    await db.manualFlowRecord.create({
      data: {
        manualId: manual.id,
        routeTemplateId: route.id,
        flowStage: stage,
        processingEnterprise: factory,
        inputMaterialNote: input,
        outputMaterialNote: output,
        isOutsourcedProcessing: i === 1,
      },
    });
  }
  const consumptions = [];
  for (const [m, version, gross, net] of [
    [raw, "V1", 0.72, 0.69],
    [raw, "V2", 0.74, 0.71],
    [additive, "V1", 0.28, 0.25],
    [additive, "V2", 0.25, 0.24],
  ]) {
    consumptions.push(
      await db.consumption.create({
        data: {
          manualId: manual.id,
          productItemId: product.id,
          materialId: m.id,
          declaredUnitConsumption: gross,
          netConsumption: net,
          processLoss: Number((gross - net).toFixed(2)),
          visibleLossRate: 0.007,
          invisibleLossRate: 0.004,
          lossReason: "用于展示版本变化的独立虚构系数",
          calculationAttachmentNote: "虚构口径说明 SIM-BASIS",
          processConfirmationStatus: "已确认",
          processConfirmedBy: users.customs.id,
          customsConfirmationStatus: version === "V1" ? "待确认" : "已确认",
          customsConfirmedBy: version === "V2" ? users.customs.id : null,
          declarationVersion: version,
          submittedToCustoms: version === "V2",
          status: "启用",
        },
      }),
    );
  }
  for (const [m, factor] of [
    [raw, 0.74],
    [additive, 0.25],
  ])
    await db.projectMaterialItem.create({
      data: {
        projectId: project.id,
        manualId: manual.id,
        salesOrderId: sales.id,
        productItemId: product.id,
        materialId: m.id,
        materialRole: "演示投料",
        materialControlType: "保税料件",
        bondedAttribute: "保税",
        sourceType: "进口",
        unit: "kg",
        includedInManual: true,
        participatesInProcurementCalculation: true,
        estimatedUnitConsumption: factor,
      },
    });
  const batches = [];
  const imports = [];
  const plans = [];
  for (const [i, m, qty] of [
    [1, raw, 100],
    [2, additive, 50],
  ]) {
    const batch = await db.batchCode.create({
      data: {
        batchCode: `DEMO-RAW-BATCH-0${i}`,
        manualId: manual.id,
        materialId: m.id,
        supplierId: supplier.id,
        sourceType: "进口",
        receivedDate: day(-10),
        qualityStatus: "合格",
      },
    });
    const incoming = await db.importBatch.create({
      data: {
        importBatchNo: `DEMO-IMPORT-0${i}`,
        manualId: manual.id,
        projectId: project.id,
        materialId: m.id,
        supplierId: supplier.id,
        supplierName: supplier.supplierName,
        plannedQuantity: qty,
        declaredQuantity: qty,
        inboundQuantity: qty,
        unit: "kg",
        declaredAt: day(-12),
        inboundAt: day(-10),
        status: "已入库",
        inboundStatus: "已入库",
      },
    });
    const plan = await db.importProcurement.create({
      data: {
        planNo: `DEMO-PURCHASE-0${i}`,
        manualId: manual.id,
        salesOrderId: sales.id,
        supplierId: supplier.id,
        carrierId: carrier.id,
        linkedImportBatchId: incoming.id,
        procurementStatus: "已完成",
        expectedFactoryArrivalDate: day(-10),
        actualFactoryArrivalDate: day(-10),
      },
    });
    await db.importProcurementItem.create({
      data: {
        procurementId: plan.id,
        materialId: m.id,
        salesOrderItemId: line.id,
        batchCodeId: batch.id,
        plannedQuantity: qty,
        shippedQuantity: qty,
        arrivedQuantity: qty,
        linkedImportQuantity: qty,
        unit: "kg",
      },
    });
    batches.push(batch);
    imports.push(incoming);
    plans.push(plan);
  }
  const sub = await db.outsourcingOrder.create({
    data: {
      outsourcingNo: "DEMO-OUT-01",
      manualId: manual.id,
      routeTemplateId: route.id,
      outsourcingCompanyName: "委外工厂",
      outsourcingFilingStatus: "已备案",
      issueDate: day(-8),
      expectedReturnDate: day(-6),
      status: "已完成",
      processConfirmStatus: "已确认",
      customsConfirmStatus: "已确认",
    },
  });
  const prod = await db.productionRecord.create({
    data: {
      productionNo: "DEMO-PROD-01",
      manualId: manual.id,
      routeTemplateId: route.id,
      productionStage: "演示混配",
      productionDate: day(-4),
      productionBatchNo: "DEMO-FIN-BATCH",
      status: "已完成",
      consumptionId: consumptions[3].id,
      processConfirmStatus: "已确认",
      customsConfirmStatus: "已确认",
      lossReason: "跨物料的投入和产出单独复核，不作工艺损耗结论。",
    },
  });
  const delivery = await db.salesOrderExportRoute.create({
    data: {
      routeNo: "DEMO-ROUTE-01",
      salesOrderId: sales.id,
      salesOrderItemId: line.id,
      projectId: project.id,
      manualId: manual.id,
      productItemId: product.id,
      routeName: "直接出口",
      routeType: "direct_export",
      routeStatus: "执行中",
      plannedQuantity: 84,
      executedQuantity: 40,
      remainingQuantitySnapshot: 44,
      unit: "kg",
      plannedExportDate: day(-1),
      sellerEntity: "运营工厂",
      buyerEntity: buyer.name,
      documentResponsibleParty: "演示单证岗",
      destinationCountry: "演示市场甲",
      tradeTerm: "FCA",
      complianceNote: "虚构演示资料",
    },
  });
  const outbound = await db.exportBatch.create({
    data: {
      exportBatchNo: "DEMO-EXPORT-01",
      manualId: manual.id,
      projectId: project.id,
      customerId: buyer.id,
      salesOrderId: sales.id,
      salesOrderNoSnapshot: sales.orderNo,
      salesOrderExportRouteId: delivery.id,
      salesOrderExportRouteNoSnapshot: delivery.routeNo,
      buyerName: buyer.name,
      destinationCountryOrRegion: "演示市场甲",
      exportStatus: "已出口",
      customsDeclarationStatus: "已报关",
      documentStatus: "已齐全",
      actualExportDate: day(-1),
    },
  });
  let movementSequence = 0;
  async function movement(
    object,
    material,
    source,
    sourceId,
    sourceNo,
    type,
    direction,
    qty,
    offset,
  ) {
    movementSequence++;
    return db.inventoryMovement.create({
      data: {
        movementNo: `DEMO-MOVE-${String(movementSequence).padStart(2, "0")}`,
        manualId: manual.id,
        itemKind: material ? "material" : "product_item",
        materialId: material ? object.id : null,
        productItemId: material ? null : object.id,
        movementType: type,
        direction,
        quantity: qty,
        unit: "kg",
        stockLocation: location.locationCode,
        warehouseId: warehouse.id,
        storageLocationId: location.id,
        warehouseNameSnapshot: warehouse.warehouseName,
        storageLocationNameSnapshot: location.locationName,
        sourceModule: source,
        sourceId,
        sourceNo,
        movementAt: day(offset),
        confirmedAt: day(offset),
        confirmedById: users.warehouse.id,
        status: "已确认",
        affectsManualBalance: true,
      },
    });
  }
  for (const [i, m] of materials.entries())
    await movement(
      m,
      true,
      "import_batches",
      imports[i].id,
      imports[i].importBatchNo,
      "进口入库",
      "增加",
      i ? 50 : 100,
      -10,
    );
  const issue = await movement(
    raw,
    true,
    "outsourcing_orders",
    sub.id,
    sub.outsourcingNo,
    "外发出库",
    "减少",
    65,
    -8,
  );
  await db.outsourcingIssueItem.create({
    data: {
      outsourcingOrderId: sub.id,
      materialId: raw.id,
      issueQuantity: 65,
      unit: "kg",
      stockLocation: location.locationCode,
      inventoryMovementId: issue.id,
    },
  });
  const ret = await movement(
    intermediate,
    false,
    "outsourcing_orders",
    sub.id,
    sub.outsourcingNo,
    "外发返还入库",
    "增加",
    60,
    -6,
  );
  await db.outsourcingReturnItem.create({
    data: {
      outsourcingOrderId: sub.id,
      productItemId: intermediate.id,
      returnQuantity: 60,
      unit: "kg",
      returnDate: day(-6),
      inboundLocation: location.locationCode,
      inventoryMovementId: ret.id,
    },
  });
  for (const [object, isMaterial, qty] of [
    [intermediate, false, 60],
    [additive, true, 24],
  ]) {
    const mv = await movement(
      object,
      isMaterial,
      "production_records",
      prod.id,
      prod.productionNo,
      "生产领用出库",
      "减少",
      qty,
      -4,
    );
    await db.productionInputItem.create({
      data: {
        productionRecordId: prod.id,
        itemKind: isMaterial ? "material" : "product_item",
        materialId: isMaterial ? object.id : null,
        productItemId: isMaterial ? null : object.id,
        inputQuantity: qty,
        unit: "kg",
        sourceStockLocation: location.locationCode,
        inventoryMovementId: mv.id,
      },
    });
  }
  const finished = await movement(
    product,
    false,
    "production_records",
    prod.id,
    prod.productionNo,
    "生产产出入库",
    "增加",
    80,
    -4,
  );
  await db.productionOutputItem.create({
    data: {
      productionRecordId: prod.id,
      productItemId: product.id,
      outputQuantity: 80,
      unit: "kg",
      inboundLocation: location.locationCode,
      isFinalExportProduct: true,
      inventoryMovementId: finished.id,
    },
  });
  const shipped = await movement(
    product,
    false,
    "export_batches",
    outbound.id,
    outbound.exportBatchNo,
    "出口出库",
    "减少",
    40,
    -1,
  );
  await db.exportBatchItem.create({
    data: {
      exportBatchId: outbound.id,
      productItemId: product.id,
      salesOrderItemId: line.id,
      exportQuantity: 40,
      unit: "kg",
      stockLocation: location.locationCode,
      inventoryMovementId: shipped.id,
    },
  });
  for (const [
    o,
    isMaterial,
    imported,
    subOut,
    productionIn,
    productionOut,
    exported,
    stock,
    registered,
  ] of [
    [raw, true, 100, 65, 0, 0, 0, 35, 155],
    [additive, true, 50, 0, 24, 0, 0, 26, 81],
    [intermediate, false, 0, 0, 60, 0, 0, 0, 125],
    [product, false, 0, 0, 0, 80, 40, 40, 84],
  ]) {
    await db.manualBalanceItem.create({
      data: {
        manualId: manual.id,
        itemKind: isMaterial ? "material" : "product_item",
        materialId: isMaterial ? o.id : null,
        productItemId: isMaterial ? null : o.id,
        balanceDirection: isMaterial ? "进口" : "出口",
        registeredUnit: o.unit,
        registeredQuantity: registered,
        importedQuantity: imported,
        inboundQuantity: o === intermediate ? 60 : imported,
        outsourcedQuantity: subOut,
        productionInputQuantity: productionIn,
        productionOutputQuantity: productionOut,
        outboundQuantity: exported,
        declaredExportQuantity: exported,
        currentStockQuantity: stock,
        remainingQuantity: registered - (isMaterial ? imported : exported),
        balanceStatus: "正常",
        lastCalculatedAt: day(-1),
      },
    });
  }
  const secondOrder = await db.salesOrder.create({
    data: {
      orderNo: "DEMO-ORDER-02",
      customerId: buyer.id,
      projectId: project.id,
      manualId: manual.id,
      buyerName: buyer.name,
      destinationCountryOrRegion: "演示市场乙",
      plannedDeliveryDate: day(20),
      orderStatus: "待审核",
      unit: "kg",
    },
  });
  const secondLine = await db.salesOrderItem.create({
    data: {
      salesOrderId: secondOrder.id,
      productItemId: alternate.id,
      manualId: manual.id,
      orderQuantity: 23,
      unit: "kg",
    },
  });
  await db.salesOrderExportRoute.create({
    data: {
      routeNo: "DEMO-ROUTE-02",
      salesOrderId: secondOrder.id,
      salesOrderItemId: secondLine.id,
      projectId: project.id,
      manualId: manual.id,
      productItemId: alternate.id,
      routeName: "结转交付",
      routeType: "transfer_delivery",
      plannedQuantity: 23,
      remainingQuantitySnapshot: 23,
      plannedExportDate: day(20),
      unit: "kg",
      sellerEntity: "运营工厂",
      buyerEntity: buyer.name,
      domesticReceiver: "虚构接收工厂",
      documentResponsibleParty: "演示单证岗",
      destinationCountry: "演示市场乙",
      tradeTerm: "FCA",
      complianceNote: "预留交付案例，尚未发货。",
    },
  });
  const dispatch = await db.shippingNode.create({
    data: {
      nodeNo: "DEMO-NODE-01",
      shipmentRefNo: "DEMO-SHIP-01",
      salesOrderExportRouteId: delivery.id,
      salesOrderExportRouteNoSnapshot: delivery.routeNo,
      exportBatchId: outbound.id,
      carrierId: carrier.id,
      nodeType: "发运",
      nodeName: "演示交接点",
      sequence: 1,
      nodeStatus: "已完成",
      plannedAt: day(-1),
      actualAt: day(-1),
      responsibleDepartment: "运输岗",
    },
  });
  await db.insuranceRecord.create({
    data: {
      insuranceRecordNo: "DEMO-INS-01",
      insuranceType: "货运保险",
      salesOrderExportRouteId: delivery.id,
      salesOrderExportRouteNoSnapshot: delivery.routeNo,
      exportBatchId: outbound.id,
      shippingNodeId: dispatch.id,
      responsibleDepartment: "运输岗",
      policyNo: "SIM-POLICY",
      remark: "虚构单证元数据",
    },
  });
  const finalBatch = await db.batchCode.create({
    data: {
      batchCode: prod.productionBatchNo,
      manualId: manual.id,
      productItemId: product.id,
      sourceType: "生产",
      productionDate: day(-4),
      qualityStatus: "合格",
    },
  });
  const qualityReports = [];
  for (const [i, batch, material, procurement, incoming] of [
    [1, batches[0], raw, plans[0], imports[0]],
    [2, batches[1], additive, plans[1], imports[1]],
    [3, finalBatch, null, null, null],
  ]) {
    const report = await db.qualityInspectionReport.create({
      data: {
        reportNo: `DEMO-QC-0${i}`,
        inspectionType: material ? "来料检验" : "成品检验",
        inspectionObjectType: material ? "料件" : "成品",
        manualId: manual.id,
        batchCodeId: batch.id,
        materialId: material?.id,
        productItemId: material ? undefined : product.id,
        importProcurementId: procurement?.id,
        importBatchId: incoming?.id,
        productionRecordId: i === 1 ? undefined : prod.id,
        exportBatchId: material ? undefined : outbound.id,
        sampleDate: day(material ? -10 : -3),
        inspectionDate: day(material ? -10 : -3),
        inspectorId: users.quality.id,
        inspectionStatus: "已完成",
        qualityConclusion: "合格",
        releaseStatus: "已放行",
        remark: "演示读数，非真实牌号或实测报告。",
      },
    });
    const tests = material
      ? [
          ["游离水分", i === 1 ? "0.18" : "0.14", "%"],
          [i === 2 ? "镍元素含量（原样基）" : "演示组分含量", i === 1 ? "37.0" : "14.0", "%"],
        ]
      : [["外观", "符合虚构样件", "定性"]];
    for (const [name, value, unit] of tests)
      await db.qualityInspectionItem.create({
        data: {
          reportId: report.id,
          itemName: name,
          measuredValue: value,
          unit,
          result: "合格",
          method: "模拟读数",
        },
      });
    qualityReports.push(report);
  }
  const finishReport = qualityReports[2];
  await db.qualityInspectionRelease.create({
    data: {
      releaseNo: "DEMO-REL-01",
      releaseType: "成品放行",
      releaseStatus: "已决定",
      releaseDecision: "已放行",
      qualityInspectionReportId: finishReport.id,
      qualityInspectionReportNoSnapshot: finishReport.reportNo,
      exportBatchId: outbound.id,
      batchCodeId: finalBatch.id,
      batchCodeSnapshot: finalBatch.batchCode,
      productNameSnapshot: product.name,
      inspectionStatusSnapshot: finishReport.inspectionStatus,
      qualityConclusionSnapshot: finishReport.qualityConclusion,
      qualityResponsibleDepartment: "质检岗",
      responsibleUserId: users.quality.id,
      releaseBasis: "虚构质检演示报告",
      decidedAt: day(-2),
    },
  });
  await db.manualDocumentChecklist.create({
    data: {
      manualId: manual.id,
      documentName: "虚构单耗说明",
      documentCategory: "单耗依据",
      responsibleDepartment: "关务岗",
      responsibleUserId: users.customs.id,
      deadline: day(4),
      preparationStatus: "已完成",
    },
  });
  await db.taskItem.create({
    data: {
      title: "核对第二笔交付的演示附件",
      relatedEntityType: "manual",
      relatedEntityId: manual.id,
      taskType: "资料准备",
      assigneeId: users.viewer.id,
      dueDate: day(4),
      priority: "中",
      status: "待处理",
    },
  });
  await db.riskItem.create({
    data: {
      title: "演示交付资料待核对",
      relatedEntityType: "manual",
      relatedEntityId: manual.id,
      riskType: "资料风险",
      riskLevel: "中",
      description: "次笔订单单证尚未齐全。",
      discoveredAt: day(-1),
      requiredResolutionDate: day(4),
      status: "待处理",
    },
  });
  const qualityCase = await db.exceptionHandlingCase.create({
    data: {
      caseNo: "DEMO-CASE-01",
      caseTitle: "虚构批次附件核对",
      discoveredAt: day(-2),
      responsibleDepartment: "质检岗",
      responsibleUserId: users.quality.id,
      manualId: manual.id,
      qualityInspectionId: finishReport.id,
      batchCodeId: finalBatch.id,
      productionRecordId: prod.id,
      caseStatus: "处理中",
    },
  });
  await db.exceptionHandlingAction.create({
    data: {
      caseId: qualityCase.id,
      actionDate: day(-1),
      actionContent: "已核对模拟检验报告，等待补录附件索引。",
    },
  });
  const type = qrTypes.CP;
  const packing = await db.packageRule.create({
    data: {
      ruleCode: "DEMO-PACK-01",
      qrObjectCodeId: type.id,
      objectTypeCode: type.code,
      objectTypeName: type.name,
      productItemId: product.id,
      itemNameSnapshot: product.name,
      packageType: "演示包装",
      packageUnit: "件",
      defaultNetWeight: 10,
      defaultGrossWeight: 11,
      weightUnit: "kg",
    },
  });
  const qr = await db.internalQrCode.create({
    data: {
      qrCode: `SIM-CP-${baseDate.replaceAll("-", "")}-000001`,
      qrPrefix: "SIM",
      qrObjectCodeId: type.id,
      objectTypeCode: type.code,
      objectTypeName: type.name,
      objectCategory: type.category,
      sequenceDate: day(0),
      sequenceNo: 1,
      status: "已入库",
      packageRuleId: packing.id,
      productItemId: product.id,
      manualId: manual.id,
      itemNameSnapshot: product.name,
      batchNoSnapshot: finalBatch.batchCode,
      netWeight: 10,
      grossWeight: 11,
      weightUnit: "kg",
      currentLocation: location.locationCode,
      printStatus: "已打印",
      printCount: 1,
    },
  });
  await db.labelPrintRecord.create({
    data: {
      recordNo: "DEMO-PRINT-01",
      internalQrCodeId: qr.id,
      qrCode: qr.qrCode,
      objectTypeCode: type.code,
      objectTypeName: type.name,
      itemNameSnapshot: product.name,
      batchNoSnapshot: finalBatch.batchCode,
      manualNoSnapshot: manual.manualNo,
      locationSnapshot: location.locationCode,
      netWeightSnapshot: 10,
      unitSnapshot: "kg",
      templateCode: "DEMO-LABEL",
      templateVersion: "1",
      printMode: "模拟打印",
      printerType: "虚拟设备",
      clientRequestId: "demo-print-once",
      printedById: users.warehouse.id,
      printResult: "成功",
    },
  });
  await db.scanEvent.create({
    data: {
      eventCode: "DEMO-SCAN-01",
      qrCodeId: qr.id,
      qrCode: qr.qrCode,
      objectTypeCode: type.code,
      objectTypeName: type.name,
      actionCode: "query",
      actionName: "查询",
      resultStatus: "success",
      resultMessage: "虚构成品标签查询",
      manualId: manual.id,
      productItemId: product.id,
      productionRecordId: prod.id,
      operatorId: users.warehouse.id,
      location: location.locationCode,
      scannedAt: day(-2),
    },
  });
  await db.pdaWorkRequest.create({
    data: {
      requestCode: "DEMO-PDA-01",
      workType: "export_outbound",
      status: "draft",
      title: "起草剩余演示成品的出库申请",
      manualId: manual.id,
      productItemId: product.id,
      internalQrCodeId: qr.id,
      internalQrCode: qr.qrCode,
      batchNo: finalBatch.batchCode,
      quantity: 10,
      unit: "kg",
      submittedByUserId: users.warehouse.id,
    },
  });
  await db.attachment.create({
    data: {
      id: "demo-seed-complete",
      fileName: "虚构单耗依据.txt",
      fileCategory: "单耗依据",
      fileVersion: "V2",
      relatedEntityType: "manual",
      relatedEntityId: manual.id,
      remark: "模拟附件索引，无外部文件。",
    },
  });
}

try {
  await prisma.$transaction(
    async (db) => {
      await seedDemo(db);
      await seedFieldExample(db);
      await seedMaterialReview(db);
      await seedFactoryHandoffs(db);
      await seedIssueOrigin(db);
      await seedElementBatches(db);
    },
    { timeout: 120000 },
  );
  console.log("作品集演示数据已就绪。");
} finally {
  await prisma.$disconnect();
}
