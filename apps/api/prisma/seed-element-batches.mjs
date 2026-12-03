import reviewService from "../src/production-material-review-api.js";

const cases = [
  {
    element: "Co",
    code: "CO",
    name: "钴",
    base: "原样基",
    standard: 1.18,
    net: 1.13,
    batches: [
      {
        number: "01",
        period: 0,
        input: 21,
        output: 18,
        assay: 17,
        amounts: {
          openingKg: 0.08,
          closingKg: 0.11,
          productKg: 3.39,
          recoveredKg: 0.09,
          confirmedLossKg: 0.04,
        },
      },
      {
        number: "02",
        period: 1,
        input: 16,
        output: 14,
        assay: 18.5,
        amounts: {
          openingKg: 0.11,
          closingKg: 0.09,
          productKg: 2.84,
          recoveredKg: 0.08,
          confirmedLossKg: 0.03,
        },
      },
    ],
  },
  {
    element: "Li",
    code: "LI",
    name: "锂",
    base: "干基",
    standard: 1.28,
    net: 1.2,
    batches: [
      {
        number: "01",
        period: 0,
        input: 12.5,
        output: 10,
        assay: 8,
        water: 2,
        amounts: {
          openingKg: 0.03,
          closingKg: 0.06,
          productKg: 0.85,
          recoveredKg: 0.045,
          confirmedLossKg: 0.025,
        },
      },
    ],
  },
];

function dayFrom(start, offset) {
  const date = new Date(start);
  date.setUTCDate(date.getUTCDate() + offset);
  date.setUTCHours(12, 0, 0, 0);
  return date;
}

async function createBatch(db, ctx, spec, lot, dates) {
  const { manual, material, product, standard, supplier, location, warehouse, author } = ctx;
  const suffix = `${spec.code}-${lot.number}`;
  const record = await db.productionRecord.create({
    data: {
      productionNo: `DEMO-PROD-${suffix}`,
      routeTemplateId: ctx.route.id,
      manualId: manual.id,
      consumptionId: standard.id,
      productionBatchNo: `DEMO-WIP-BATCH-${suffix}`,
      productionStage: "虚构中间料制备",
      productionDate: dates.run,
      status: "已确认",
      processConfirmStatus: "已确认",
      customsConfirmStatus: "已确认",
      customsConfirmedById: author.id,
      customsConfirmedAt: dates.run,
      lossReason: "分元素、分批和分期间复核，待核差额单列。",
    },
  });
  const imported = await db.importBatch.create({
    data: {
      importBatchNo: `DEMO-IN-${suffix}`,
      manualId: manual.id,
      projectId: manual.projectId,
      materialId: material.id,
      supplierId: supplier.id,
      supplierName: supplier.supplierName,
      plannedQuantity: lot.input,
      declaredQuantity: lot.input,
      inboundQuantity: lot.input,
      unit: "kg",
      declaredAt: dates.receipt,
      inboundAt: dates.receipt,
      status: "已入库",
      inboundStatus: "已入库",
    },
  });
  const rawBatch = await db.batchCode.create({
    data: {
      batchCode: `DEMO-RAW-BATCH-${suffix}`,
      manualId: manual.id,
      supplierId: supplier.id,
      materialId: material.id,
      receivedDate: dates.receipt,
      sourceType: "进口",
      qualityStatus: "合格",
    },
  });
  await db.batchCode.create({
    data: {
      batchCode: record.productionBatchNo,
      manualId: manual.id,
      productItemId: product.id,
      productionDate: dates.run,
      sourceType: "生产",
      qualityStatus: "演示已检",
    },
  });
  const inputInfo = { itemKind: "material", materialId: material.id };
  const outputInfo = { itemKind: "product_item", productItemId: product.id };
  async function move(tag, identity, quantity, date, source, target, type, direction) {
    return db.inventoryMovement.create({
      data: {
        movementNo: `DEMO-MOVE-${suffix}-${tag}`,
        manualId: manual.id,
        ...identity,
        movementType: type,
        direction,
        quantity,
        unit: "kg",
        stockLocation: location.locationCode,
        warehouseId: warehouse.id,
        storageLocationId: location.id,
        warehouseNameSnapshot: warehouse.warehouseName,
        storageLocationNameSnapshot: location.locationName,
        sourceModule: source,
        sourceId: target.id,
        sourceNo: target.productionNo || target.importBatchNo,
        movementAt: date,
        confirmedAt: date,
        confirmedById: author.id,
        affectsManualBalance: true,
        status: "已确认",
      },
    });
  }
  await move(
    "IN",
    inputInfo,
    lot.input,
    dates.receipt,
    "import_batches",
    imported,
    "进口入库",
    "增加",
  );
  const inputMovement = await move(
    "ISSUE",
    inputInfo,
    lot.input,
    dates.run,
    "production_records",
    record,
    "生产领用出库",
    "减少",
  );
  const outputMovement = await move(
    "RECEIVE",
    outputInfo,
    lot.output,
    dates.run,
    "production_records",
    record,
    "生产产出入库",
    "增加",
  );
  await db.productionInputItem.create({
    data: {
      productionRecordId: record.id,
      ...inputInfo,
      inputQuantity: lot.input,
      unit: "kg",
      sourceStockLocation: location.locationCode,
      inventoryMovementId: inputMovement.id,
    },
  });
  await db.productionOutputItem.create({
    data: {
      productionRecordId: record.id,
      productItemId: product.id,
      outputQuantity: lot.output,
      unit: "kg",
      inboundLocation: location.locationCode,
      inventoryMovementId: outputMovement.id,
    },
  });
  const report = await db.qualityInspectionReport.create({
    data: {
      reportNo: `DEMO-QC-${suffix}`,
      inspectionType: "来料检验",
      inspectionObjectType: "料件",
      manualId: manual.id,
      batchCodeId: rawBatch.id,
      materialId: material.id,
      supplierId: supplier.id,
      importBatchId: imported.id,
      productionRecordId: record.id,
      sampleDate: dates.receipt,
      inspectionDate: dates.receipt,
      inspectorId: author.id,
      inspectionStatus: "已完成",
      qualityConclusion: "合格",
      remark: "此份虚构报告仅覆盖本生产单选用的独立来料批。整批用于该生产单。",
    },
  });
  await db.qualityInspectionItem.create({
    data: {
      reportId: report.id,
      itemName: `${spec.name}元素含量（${spec.base}）`,
      measuredValue: String(lot.assay),
      unit: "%",
      method: "独立演示化验",
      result: "合格",
    },
  });
  if (lot.water !== undefined)
    await db.qualityInspectionItem.create({
      data: {
        reportId: report.id,
        itemName: "游离水分",
        measuredValue: String(lot.water),
        unit: "%",
        method: "同一来料样品的虚构水分读数",
        result: "合格",
      },
    });
  return record;
}

async function reviewBatch(db, ctx, spec, lot, record, dates, previous) {
  const where = { productionRecordId: record.id, materialId: ctx.material.id };
  const existing = await db.productionMaterialReview.findFirst({
    where,
    orderBy: { revision: "desc" },
  });
  if (existing) return existing;
  const suffix = `${spec.code}-${lot.number}`;
  const report = await db.qualityInspectionReport.findUniqueOrThrow({
    where: { reportNo: `DEMO-QC-${suffix}` },
    include: { items: true },
  });
  const assay = report.items.find(
    (item) => item.itemName === `${spec.name}元素含量（${spec.base}）`,
  );
  if (!assay || report.productionRecordId !== record.id || report.materialId !== ctx.material.id)
    throw new Error("合成化验批次或元素与复核生产单不一致");
  const v = lot.amounts;
  const evidence = {};
  const basis = `同一演示料件来源、相同工序边界与会计期间；质量单位 kg ${spec.element}。`;
  for (const [key, name, note] of [
    [
      "stock",
      "期初与期末盘点",
      `期初 ${v.openingKg}、期末 ${v.closingKg}。 ${previous ? "期初承接对应上期复核。" : "期初有独立盘点凭据。"}`,
    ],
    ["allocation", "中间品来源分摊", `分摊至本批产出的元素量 ${v.productKg}。`],
    ["recovery", "回收物计量", `回收物中归属于本批的元素量 ${v.recoveredKg}。`],
    ["loss", "工艺损耗内部认定", `已确认的工艺损耗 ${v.confirmedLossKg}；待核差额另列。`],
  ]) {
    const id = `DEMO-DOC-${suffix}-${key}`;
    const doc = await db.attachment.upsert({
      where: { id },
      update: {},
      create: {
        id,
        fileName: `${suffix} ${name}`,
        relatedEntityType: "ProductionRecord",
        relatedEntityId: record.id,
        fileCategory: "单耗依据",
        fileVersion: "V1",
        isOfficial: true,
        submittedToCustoms: false,
        remark: basis + note,
      },
    });
    evidence[key] = doc.id;
  }
  return reviewService.appendReview(
    db,
    record.id,
    {
      expectedRevision: 0,
      status: "reviewed",
      element: spec.element,
      startDate: dates.start.toISOString().slice(0, 10),
      endDate: dates.end.toISOString().slice(0, 10),
      ...(previous ? { carryForwardReviewId: previous.id } : {}),
      assayId: assay.id,
      scopeConfirmed: true,
      values: lot.amounts,
      evidence,
      note: "虚构的批次元素对账教学样本。",
    },
    ctx.author,
  );
}

export async function seedElementBatches(db) {
  const manual = await db.processingManual.findUniqueOrThrow({
    where: { manualNo: "DEMO-MAN-01" },
  });
  const warehouse = await db.warehouse.findUniqueOrThrow({ where: { warehouseCode: "DEMO-WH" } });
  const location = await db.storageLocation.findFirstOrThrow({
    where: { warehouseId: warehouse.id, locationCode: "DEMO-BIN-01" },
  });
  const supplier = await db.supplier.findUniqueOrThrow({ where: { supplierCode: "DEMO-SUP" } });
  const author = await db.user.findUniqueOrThrow({ where: { email: "quality@example.test" } });
  for (const spec of cases) {
    const code = `DEMO-RAW-${spec.code}`;
    const material = await db.material.upsert({
      where: { code },
      update: {},
      create: {
        code,
        name: `${spec.name}系演示复核料`,
        materialType: "原料",
        materialSource: "进口",
        hsCode: "SIM-RAW",
        unit: "kg",
        includedInManual: true,
      },
    });
    const productCode = `DEMO-WIP-${spec.code}`;
    const product = await db.productItem.upsert({
      where: { code: productCode },
      update: {},
      create: {
        code: productCode,
        name: `${spec.name}系演示中间料`,
        itemType: "中间品",
        particleType: "虚构规格",
        unit: "kg",
        includedInManual: true,
        isExportFinishedProduct: false,
      },
    });
    const routeId = `demo-route-${spec.code.toLowerCase()}`;
    const route = await db.routeTemplate.upsert({
      where: { id: routeId },
      update: {},
      create: {
        id: routeId,
        name: `虚构${spec.name}系中间料制备路线`,
        applicableProductId: product.id,
        steps: { create: {
          sequence: 1,
          processStage: "虚构中间料制备",
          processingLocation: "运营工厂",
          processingEnterprise: "运营工厂",
          inputMaterialNote: material.name,
          outputMaterialNote: product.name,
          particleType: "虚构规格",
          filingDescription: "分批接收、计量与元素复核教学步骤",
        } },
      },
    });
    const id = `demo-${spec.code.toLowerCase()}-consumption`;
    const standard = await db.consumption.upsert({
      where: { id },
      update: {},
      create: {
        id,
        manualId: manual.id,
        materialId: material.id,
        productItemId: product.id,
        declaredUnitConsumption: spec.standard,
        netConsumption: spec.net,
        processLoss: Number((spec.standard - spec.net).toFixed(3)),
        lossReason: "虚构的期间与元素复核用基准",
        calculationAttachmentNote: "各生产单独立留存内部演示依据",
        processConfirmationStatus: "已确认",
        processConfirmedBy: author.id,
        customsConfirmationStatus: "已确认",
        customsConfirmedBy: author.id,
        declarationVersion: `${spec.code}-V1`,
        status: "启用",
      },
    });
    const ctx = { manual, material, product, route, standard, supplier, warehouse, location, author };
    let previous;
    for (const lot of spec.batches) {
      const start = dayFrom(manual.validFrom, 1 + 10 * lot.period);
      const dates = {
        start,
        receipt: dayFrom(start, 1),
        run: dayFrom(start, 6),
        end: dayFrom(start, 9),
      };
      const productionNo = `DEMO-PROD-${spec.code}-${lot.number}`;
      const record =
        (await db.productionRecord.findUnique({ where: { productionNo } })) ||
        (await createBatch(db, ctx, spec, lot, dates));
      previous = await reviewBatch(db, ctx, spec, lot, record, dates, previous);
    }
    const input = spec.batches.reduce((n, b) => n + b.input, 0);
    const output = spec.batches.reduce((n, b) => n + b.output, 0);
    for (const [tag, facts] of [
      [
        "raw",
        {
          itemKind: "material",
          materialId: material.id,
          balanceDirection: "进口",
          registeredQuantity: input,
          importedQuantity: input,
          inboundQuantity: input,
          productionInputQuantity: input,
          currentStockQuantity: 0,
          remainingQuantity: 0,
        },
      ],
      [
        "wip",
        {
          itemKind: "product_item",
          productItemId: product.id,
          balanceDirection: "出口",
          registeredQuantity: output,
          productionOutputQuantity: output,
          currentStockQuantity: output,
          remainingQuantity: output,
        },
      ],
    ]) {
      const key = `demo-balance-${spec.code.toLowerCase()}-${tag}`;
      await db.manualBalanceItem.upsert({
        where: { id: key },
        update: {},
        create: {
          id: key,
          manualId: manual.id,
          registeredUnit: "kg",
          balanceStatus: "正常",
          reconciliationNote: "各批次独立入库与生产流水汇总。",
          ...facts,
        },
      });
    }
  }
}
