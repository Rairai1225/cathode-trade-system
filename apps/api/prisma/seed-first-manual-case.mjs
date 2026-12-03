// Optional fictional case for an explicitly initialized, isolated rehearsal checkout.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import database from "../src/db.js";
import quantities from "../src/p1-quantity-utils.js";
import handoffs from "../src/factory-handoff-api.js";
import origin from "../src/outsourcing-import-origin.js";

const { prisma } = database;
const prefix = "CASE-F01";
const manualId = "case-f01-manual";
const code = (suffix) => prefix + "-" + suffix;
const date = (day) => new Date(Date.UTC(2026, 9, day, 8));
const synthetic =
  "首册方案结构演练。企业、数量、单证、日期及执行结果均为虚构。";
const owner = {
  sales: "demo-user-sales",
  customs: "demo-user-customs",
  warehouse: "demo-user-warehouse",
  quality: "demo-user-quality",
};

async function populate(db) {
  const marker = await db.attachment.findUnique({
    where: { id: "demo-seed-complete" },
  });
  assert.ok(marker, "先在独立演练目录初始化公开虚构基线");
  if (await db.processingManual.findUnique({ where: { id: manualId } })) {
    assert.ok(
      await db.attachment.findUnique({ where: { id: "case-f01-complete" } }),
      "案例编号已占用，不能覆盖",
    );
    return;
  }
  const customer = await db.customer.create({
    data: {
      code: code("BUY"),
      name: "案例境外采购方",
      countryOrRegion: "虚构境外市场",
      customerType: "海外客户",
      status: "合作中",
      ownerId: owner.sales,
    },
  });
  await db.customerSubjectRelation.create({
    data: {
      mainCustomerId: customer.id,
      subjectName: "案例境内收货工厂",
      subjectCountryOrRegion: "虚构境内地区",
      subjectType: "收货主体",
    },
  });
  const project = await db.project.create({
    data: {
      code: code("PROJECT"),
      name: "首册方案 · 三元正极两段加工演练",
      customerId: customer.id,
      ownerId: owner.sales,
      status: "执行中",
      involvedProductNote: synthetic,
    },
  });
  await db.processingManual.create({
    data: {
      id: manualId,
      manualNo: prefix,
      unifiedNo: code("SIM"),
      projectId: project.id,
      operatingEnterprise: "案例正极厂",
      operatingEnterpriseCustomsCode: code("OP"),
      processingEnterprise: "案例正极厂",
      processingEnterpriseCustomsCode: code("OP"),
      supervisingCustoms: "虚构监管点",
      validFrom: date(1),
      validTo: date(121),
      verificationDeadline: date(151),
      dataStatus: "已确认",
      involvesDomesticMaterials: true,
      involvesOutsourcedProcessing: true,
      outsourcedFilingStatus: "已备案",
      consumptionDeclarationStatus: "已申报",
      status: "执行中",
      remark: synthetic + "无真实首册实绩或核销回执。",
    },
  });
  const supplier = await db.supplier.create({
    data: { supplierCode: code("SUP"), supplierName: "案例供料方" },
  });
  const warehouse = await db.warehouse.findUniqueOrThrow({
    where: { warehouseCode: "DEMO-WH" },
  });
  const bin = await db.storageLocation.findFirstOrThrow({
    where: { warehouseId: warehouse.id },
    orderBy: { id: "asc" },
  });
  const product = await db.productItem.create({
    data: {
      code: code("CAM"),
      name: "案例三元正极成品",
      itemType: "最终成品",
      particleType: "演练规格",
      unit: "kg",
      includedInManual: true,
      isExportFinishedProduct: true,
    },
  });
  const pre = await db.productItem.create({
    data: {
      code: code("PRE"),
      name: "案例三元前驱体",
      itemType: "中间品",
      particleType: "演练规格",
      unit: "kg",
      includedInManual: true,
      isExportFinishedProduct: false,
    },
  });
  const order = await db.salesOrder.create({
    data: {
      orderNo: code("ORDER"),
      manualId,
      projectId: project.id,
      customerId: customer.id,
      buyerName: customer.name,
      finalCustomerName: "案例境内收货工厂",
      deliveryMode: "分批交付",
      orderStatus: "执行中",
      ownerId: owner.sales,
      unit: "t",
      plannedDeliveryDate: date(26),
      remark: synthetic,
    },
  });
  const line = await db.salesOrderItem.create({
    data: {
      salesOrderId: order.id,
      manualId,
      productItemId: product.id,
      orderQuantity: 0.24,
      occupiedQuantity: 0.24,
      unit: "t",
    },
  });
  const route = await db.routeTemplate.create({
    data: {
      name: code("PROCESS") + " 两段加工",
      applicableProductId: product.id,
    },
  });
  for (const [i, stage, work, input, output] of [
    [
      1,
      "委外前驱体加工",
      "案例承揽厂",
      "硫酸镍、硫酸钴；国产锰料项目跟踪",
      pre.name,
    ],
    [2, "返厂混锂烧结", "案例正极厂", pre.name + "、氢氧化锂", product.name],
  ]) {
    await db.routeTemplateStep.create({
      data: {
        routeTemplateId: route.id,
        sequence: i,
        processStage: stage,
        processingLocation: work,
        processingEnterprise: work,
        inputMaterialNote: input,
        outputMaterialNote: output,
        particleType: "演练规格",
        filingDescription: synthetic,
      },
    });
    await db.manualFlowRecord.create({
      data: {
        manualId,
        routeTemplateId: route.id,
        flowStage: stage,
        processingEnterprise: work,
        inputMaterialNote: input,
        outputMaterialNote: output,
        isOutsourcedProcessing: i === 1,
      },
    });
  }
  const delivery = await db.salesOrderExportRoute.create({
    data: {
      routeNo: code("TRANSFER"),
      salesOrderId: order.id,
      salesOrderItemId: line.id,
      projectId: project.id,
      manualId,
      productItemId: product.id,
      routeName: "演练选定分支 · 境内结转交付",
      routeType: "transfer_delivery",
      routeStatus: "执行中",
      plannedQuantity: 0.24,
      unit: "t",
      plannedExportDate: date(25),
      sellerEntity: "案例正极厂",
      buyerEntity: customer.name,
      payerEntity: "案例境外付款方",
      consigneeEntity: "案例境内收货工厂",
      domesticReceiver: "案例境内收货工厂",
      documentResponsibleParty: "案例关务岗",
      destinationCountry: "案例境内交接点",
      tradeTerm: "按案例交接约定",
      complianceNote: "本次执行境内交接分支。未假定客户后续已经出口。",
    },
  });
  const materials = {},
    consumes = {},
    lots = {},
    inputs = {};
  const sub = await db.outsourcingOrder.create({
    data: {
      outsourcingNo: code("OUT"),
      manualId,
      routeTemplateId: route.id,
      outsourcingCompanyName: "案例承揽厂",
      outsourcingFilingStatus: "已备案",
      // The fictional contract sets this target before any return is posted.
      returnPlans: {
        create: { productItemId: pre.id, expectedQuantity: 225, unit: "kg" },
      },
      issueDate: date(8),
      expectedReturnDate: date(15),
      status: "已返还",
      processConfirmStatus: "已确认",
      customsConfirmStatus: "已确认",
      remark: synthetic,
    },
  });
  let seq = 0;
  async function move(
    object,
    isRaw,
    sourceModule,
    source,
    sourceNo,
    type,
    direction,
    quantity,
    day,
  ) {
    return db.inventoryMovement.create({
      data: {
        movementNo: code("MOVE-" + String(++seq).padStart(2, "0")),
        manualId,
        itemKind: isRaw ? "material" : "product_item",
        ...(isRaw ? { materialId: object.id } : { productItemId: object.id }),
        sourceModule,
        sourceId: source.id,
        sourceNo,
        movementType: type,
        direction,
        quantity,
        unit: "kg",
        stockLocation: bin.locationCode,
        warehouseId: warehouse.id,
        storageLocationId: bin.id,
        movementAt: date(day),
        confirmedAt: date(day),
        confirmedById: owner.warehouse,
        status: "已确认",
        affectsManualBalance: true,
      },
    });
  }
  for (const [suffix, name, intake, quota, issued] of [
    ["NI", "硫酸镍", 720, 800, 640],
    ["CO", "硫酸钴", 84, 100, 72],
    ["LI", "氢氧化锂", 116, 140, 0],
    ["MN", "国产锰料", 0, 0, 0],
  ]) {
    const bonded = suffix !== "MN";
    const mat = await db.material.create({
      data: {
        code: code(suffix),
        name: "案例" + name,
        materialType: "原料",
        materialSource: bonded ? "进口" : "国产",
        hsCode: "SIM",
        unit: "kg",
        includedInManual: bonded,
      },
    });
    materials[suffix] = mat;
    await db.projectMaterialItem.create({
      data: {
        projectId: project.id,
        manualId,
        salesOrderId: order.id,
        materialId: mat.id,
        productItemId: product.id,
        materialRole: bonded ? "保税主料" : "国产非保税主料",
        materialControlType: bonded ? "保税料件" : "项目跟踪",
        bondedAttribute: bonded ? "保税" : "非保税",
        sourceType: bonded ? "进口" : "国产",
        includedInManual: bonded,
        affectsManualBalance: bonded,
        affectsBondedDeduction: bonded,
        participatesInProcurementCalculation: true,
        participatesInProductionInput: true,
        unit: "kg",
      },
    });
    if (!bonded) continue;
    await db.manualBalanceItem.create({
      data: {
        manualId,
        itemKind: "material",
        materialId: mat.id,
        balanceDirection: "进口",
        registeredUnit: "kg",
        registeredQuantity: quota,
        balanceStatus: "正常",
      },
    });
    const ratio = { NI: 2.72, CO: 0.31, LI: 0.41 }[suffix];
    consumes[suffix] = await db.consumption.create({
      data: {
        manualId,
        productItemId: product.id,
        materialId: mat.id,
        declaredUnitConsumption: ratio,
        netConsumption: ratio - 0.01,
        processLoss: 0.01,
        lossReason: "虚构基准；元素损耗需独立化验和复核",
        calculationAttachmentNote: "对应演练台账",
        processConfirmationStatus: "已确认",
        customsConfirmationStatus: "已确认",
        declarationVersion: "V1",
        submittedToCustoms: true,
        status: "已确认",
      },
    });
    await db.attachment.create({
      data: {
        fileName: code("BASIS-" + suffix),
        fileCategory: "单耗依据资料",
        relatedEntityType: "consumption",
        relatedEntityId: consumes[suffix].id,
        fileVersion: "V1",
        isOfficial: true,
        submittedToCustoms: true,
        remark: synthetic,
      },
    });
    lots[suffix] = await db.batchCode.create({
      data: {
        batchCode: code("LOT-" + suffix),
        manualId,
        materialId: mat.id,
        supplierId: supplier.id,
        sourceType: "进口",
        receivedDate: date(6),
        qualityStatus: "合格",
      },
    });
    const incoming = await db.importBatch.create({
      data: {
        importBatchNo: code("IN-" + suffix),
        manualId,
        projectId: project.id,
        materialId: mat.id,
        supplierId: supplier.id,
        supplierName: supplier.supplierName,
        plannedQuantity: intake,
        declaredQuantity: intake,
        inboundQuantity: intake,
        unit: "kg",
        status: "已入库",
        inboundStatus: "已入库",
        declaredAt: date(4),
        inboundAt: date(6),
        warehouseOwnerId: owner.warehouse,
        customsOwnerId: owner.customs,
      },
    });
    const procurement = await db.importProcurement.create({
      data: {
        planNo: code("BUY-" + suffix),
        manualId,
        salesOrderId: order.id,
        supplierId: supplier.id,
        linkedImportBatchId: incoming.id,
        actualFactoryArrivalDate: date(6),
        procurementStatus: "已完成",
      },
    });
    await db.importProcurementItem.create({
      data: {
        procurementId: procurement.id,
        materialId: mat.id,
        batchCodeId: lots[suffix].id,
        plannedQuantity: intake,
        allocations: {
          create: { importBatchId: incoming.id, manualId, materialId: mat.id, quantity: intake, unit: "kg" },
        },
        shippedQuantity: intake,
        arrivedQuantity: intake,
        linkedImportQuantity: intake,
        unit: "kg",
      },
    });
    const receipt = await move(
      mat,
      true,
      "import_batches",
      incoming,
      incoming.importBatchNo,
      "进口入库",
      "增加",
      intake,
      6,
    );
    inputs[suffix] = { incoming, procurement, receipt, intake };
    if (issued) {
      const movement = await move(
        mat,
        true,
        "outsourcing_orders",
        sub,
        sub.outsourcingNo,
        "外发出库",
        "减少",
        issued,
        8,
      );
      const item = await db.outsourcingIssueItem.create({
        data: {
          outsourcingOrderId: sub.id,
          materialId: mat.id,
          issueQuantity: issued,
          unit: "kg",
          stockLocation: bin.locationCode,
          inventoryMovementId: movement.id,
        },
      });
      await db.attachment.create({
        data: {
          fileName: code("PICK-" + suffix),
          fileCategory: origin.FILE_CATEGORY,
          relatedEntityType: origin.ENTITY_TYPE,
          relatedEntityId: item.id,
          fileVersion: "V1",
          isOfficial: true,
          remark: [
            "模拟单批整行领料凭据",
            "进口批次=" + incoming.importBatchNo,
            "采购单=" + procurement.planNo,
            "原料批号=" + lots[suffix].batchCode,
            "入库流水=" + receipt.movementNo,
            "发料流水=" + movement.movementNo,
            "入库数量=" + intake,
            "发料数量=" + issued,
            "单位=kg",
          ].join("\n"),
        },
      });
    }
  }
  const returned = await move(
    pre,
    false,
    "outsourcing_orders",
    sub,
    sub.outsourcingNo,
    "外发返还入库",
    "增加",
    225,
    15,
  );
  const returnItem = await db.outsourcingReturnItem.create({
    data: {
      outsourcingOrderId: sub.id,
      productItemId: pre.id,
      returnQuantity: 225,
      pendingDifferenceQuantity: 0,
      unit: "kg",
      returnDate: date(15),
      inboundLocation: bin.locationCode,
      inventoryMovementId: returned.id,
    },
  });
  const prod = await db.productionRecord.create({
    data: {
      productionNo: code("PROD"),
      manualId,
      routeTemplateId: route.id,
      productionStage: "返厂混锂烧结",
      productionDate: date(18),
      productionBatchNo: code("CAM-LOT"),
      status: "已完成",
      consumptionId: consumes.LI.id,
      processConfirmStatus: "已确认",
      customsConfirmStatus: "已确认",
      lossReason: "投入产出的实物差不能作为元素损耗。",
    },
  });
  let preInput, preMove;
  for (const [obj, isRaw, q] of [
    [pre, false, 210],
    [materials.LI, true, 96],
  ]) {
    const movement = await move(
      obj,
      isRaw,
      "production_records",
      prod,
      prod.productionNo,
      "生产领用出库",
      "减少",
      q,
      18,
    );
    const lineItem = await db.productionInputItem.create({
      data: {
        productionRecordId: prod.id,
        itemKind: isRaw ? "material" : "product_item",
        ...(isRaw ? { materialId: obj.id } : { productItemId: obj.id }),
        inputQuantity: q,
        unit: "kg",
        sourceStockLocation: bin.locationCode,
        inventoryMovementId: movement.id,
      },
    });
    if (!isRaw) {
      preInput = lineItem;
      preMove = movement;
    }
  }
  const lot = await db.batchCode.create({
    data: {
      batchCode: code("PRE-LOT"),
      manualId,
      productItemId: pre.id,
      sourceType: "委外返厂",
      receivedDate: date(15),
      qualityStatus: "合格",
    },
  });
  for (const [entity, record, mv] of [
    ["OutsourcingOrder", sub, returned],
    ["ProductionRecord", prod, preMove],
  ]) {
    await db.attachment.create({
      data: {
        fileName: code("HANDOFF-" + entity),
        fileCategory: "业务凭据",
        relatedEntityType: entity,
        relatedEntityId: record.id,
        isOfficial: true,
        fileVersion: "V1",
        remark:
          "批号=" +
          lot.batchCode +
          "\n流水号=" +
          mv.movementNo +
          "\n数量kg=210\n虚构交接双方确认同一实物。",
      },
    });
  }
  const context = await handoffs.handoffContext(db, prod.id);
  const proof = context.options.evidence.find(
    (e) =>
      e.lotId === lot.id &&
      e.returnItemId === returnItem.id &&
      e.inputItemId === preInput.id,
  );
  assert.ok(proof, "虚构交接两端应追到同一批");
  await handoffs.allocate(
    db,
    prod.id,
    {
      returnItemId: returnItem.id,
      inputItemId: preInput.id,
      lotId: lot.id,
      evidenceId: proof.id,
      quantityKg: 210,
      scopeConfirmed: true,
      note: "同一返厂批次已有双端签收凭据。",
    },
    { id: owner.warehouse, name: "仓储岗" },
    false,
  );
  const produced = await move(
    product,
    false,
    "production_records",
    prod,
    prod.productionNo,
    "生产产出入库",
    "增加",
    240,
    18,
  );
  await db.productionOutputItem.create({
    data: {
      productionRecordId: prod.id,
      productItemId: product.id,
      outputQuantity: 240,
      unit: "kg",
      inboundLocation: bin.locationCode,
      isFinalExportProduct: true,
      inventoryMovementId: produced.id,
    },
  });
  const finishedLot = await db.batchCode.create({
    data: {
      batchCode: prod.productionBatchNo,
      manualId,
      productItemId: product.id,
      sourceType: "生产",
      receivedDate: date(18),
      qualityStatus: "合格",
    },
  });
  const liQC = await db.qualityInspectionReport.create({
    data: {
      reportNo: code("QC-LI"),
      inspectionType: "来料检验",
      inspectionObjectType: "料件",
      manualId,
      materialId: materials.LI.id,
      batchCodeId: lots.LI.id,
      productionRecordId: prod.id,
      importBatchId: inputs.LI.incoming.id,
      inspectionDate: date(16),
      inspectionStatus: "已复核",
      qualityConclusion: "合格",
      inspectorId: owner.quality,
    },
  });
  for (const [name, val] of [
    ["锂元素含量（干基）", "9"],
    ["游离水分", "3"],
  ]) {
    await db.qualityInspectionItem.create({
      data: {
        reportId: liQC.id,
        itemName: name,
        unit: "%",
        measuredValue: val,
        result: "合格",
        method: "演练设定值",
      },
    });
  }
  const finishQC = await db.qualityInspectionReport.create({
    data: {
      reportNo: code("QC-CAM"),
      inspectionType: "成品检验",
      inspectionObjectType: "成品",
      manualId,
      productItemId: product.id,
      productionRecordId: prod.id,
      batchCodeId: finishedLot.id,
      inspectionDate: date(19),
      inspectionStatus: "已完成",
      qualityConclusion: "合格",
      releaseStatus: "已放行",
      inspectorId: owner.quality,
    },
  });
  for (const [suffix, q, day] of [
    ["A", 95, 20],
    ["B", 125, 24],
  ]) {
    const batch = await db.exportBatch.create({
      data: {
        exportBatchNo: code("DEL-" + suffix),
        manualId,
        projectId: project.id,
        customerId: customer.id,
        salesOrderId: order.id,
        salesOrderNoSnapshot: order.orderNo,
        salesOrderExportRouteId: delivery.id,
        salesOrderExportRouteNoSnapshot: delivery.routeNo,
        buyerName: customer.name,
        destinationCountryOrRegion: "案例境内收货工厂",
        exportStatus: "已出库",
        customsDeclarationStatus: "已报关",
        documentStatus: suffix === "A" ? "已提交" : "待准备",
        outboundDate: date(day),
        customsConfirmedAt: date(day),
        customsConfirmedById: owner.customs,
        remark: "模拟本环节交接，客户后续出口未验。",
      },
    });
    const movement = await move(
      product,
      false,
      "export_batches",
      batch,
      batch.exportBatchNo,
      "出口出库",
      "减少",
      q,
      day,
    );
    await db.exportBatchItem.create({
      data: {
        exportBatchId: batch.id,
        productItemId: product.id,
        salesOrderItemId: line.id,
        exportQuantity: q,
        unit: "kg",
        inventoryMovementId: movement.id,
      },
    });
    await db.qualityInspectionRelease.create({
      data: {
        releaseNo: code("RELEASE-" + suffix),
        releaseType: "成品放行",
        releaseStatus: "已决定",
        releaseDecision: "已放行",
        qualityInspectionReportId: finishQC.id,
        qualityInspectionReportNoSnapshot: finishQC.reportNo,
        inspectionStatusSnapshot: "已完成",
        qualityConclusionSnapshot: "合格",
        qualityResponsibleDepartment: "质检岗",
        responsibleUserId: owner.quality,
        exportBatchId: batch.id,
        batchCodeId: finishedLot.id,
        batchCodeSnapshot: finishedLot.batchCode,
        decidedAt: date(day - 1),
      },
    });
    if (suffix === "A") {
      await db.attachment.create({
        data: {
          fileName: code("DOC-A"),
          fileCategory: "报关单",
          relatedEntityType: "export_batch",
          relatedEntityId: batch.id,
          isOfficial: true,
          submittedToCustoms: true,
          fileVersion: "V1",
          remark: synthetic,
        },
      });
    } else {
      await db.exceptionHandlingCase.create({
        data: {
          caseNo: code("ISSUE-B"),
          caseTitle: "第二笔结转交接回执待核",
          manualId,
          salesOrderId: order.id,
          exportBatchId: batch.id,
          productItemId: product.id,
          discoveredAt: date(day),
          responsibleDepartment: "关务岗",
          responsibleUserId: owner.customs,
          description:
            "模拟仅收到第一笔的归档凭据。第二笔待取得对应回执后单独核对。",
          caseStatus: "处理中",
          remark: synthetic,
        },
      });
    }
  }
  for (const [p, quota, declared] of [
    [pre, 250, 0],
    [product, 280, 220],
  ]) {
    await db.manualBalanceItem.create({
      data: {
        manualId,
        itemKind: "product_item",
        productItemId: p.id,
        balanceDirection: "出口",
        registeredUnit: "kg",
        registeredQuantity: quota,
        declaredExportQuantity: declared,
        balanceStatus: "正常",
      },
    });
  }
  await db.manualDocumentChecklist.create({
    data: {
      manualId,
      documentName: "第二笔结转交接凭据",
      documentCategory: "出口资料",
      responsibleDepartment: "关务岗",
      responsibleUserId: owner.customs,
      deadline: date(29),
      preparationStatus: "待准备",
      isRequired: true,
      remark: "演练内部复核清单",
    },
  });
  await db.taskItem.create({
    data: {
      title: code("DOC-B") + " 核对第二笔交接回执",
      relatedEntityType: "manual",
      relatedEntityId: manualId,
      taskType: "资料准备",
      assigneeId: owner.customs,
      dueDate: date(29),
      priority: "中",
      status: "待处理",
    },
  });
  const calculated = await quantities.recalculateManualBalances(manualId, db);
  assert.equal(calculated.total, 5);
  for (const [obj, count] of [
    [materials.NI, 80],
    [materials.CO, 12],
    [materials.LI, 20],
    [pre, 15],
    [product, 20],
  ]) {
    const row = await db.manualBalanceItem.findFirstOrThrow({
      where: {
        manualId,
        OR: [{ materialId: obj.id }, { productItemId: obj.id }],
      },
    });
    assert.equal(Number(row.currentStockQuantity), count);
  }
  await db.attachment.create({
    data: {
      id: "case-f01-complete",
      fileName: code("CASE-NOTE"),
      fileCategory: "内部说明",
      relatedEntityType: "manual",
      relatedEntityId: manualId,
      fileVersion: "V1",
      isOfficial: false,
      remark: synthetic,
    },
  });
}

try {
  const flag = fileURLToPath(
    new URL("../../../.synthetic-manual-case", import.meta.url),
  );
  if (!existsSync(flag))
    throw new Error("仅可在由案例启动器创建的独立演练副本中执行");
  await prisma.$transaction(populate, { timeout: 60000 });
  console.log("CASE-F01 独立演练数据就绪");
} finally {
  await prisma.$disconnect();
}
