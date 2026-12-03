const mass = { kg: 1, 千克: 1, 公斤: 1, g: 0.001, 克: 0.001, t: 1000, 吨: 1000 };

function number(value) {
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) value = Number(value);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function unit(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function convert(quantity, fromUnit, toUnit) {
  const value = number(quantity);
  const from = unit(fromUnit);
  const to = unit(toUnit);
  if (value === null || !from || !to) return null;
  if (from === to) return value;
  if (!Object.hasOwn(mass, from) || !Object.hasOwn(mass, to)) return null;
  return value * mass[from] / mass[to];
}

function sumRows(rows, field, targetUnit) {
  if (!rows.length || !rows.every((row) => row.inventoryMovementId)) return null;
  const values = rows.map((row) => convert(row[field], row.unit, targetUnit));
  return values.some((value) => value === null || value <= 0) ? null : values.reduce((total, value) => total + value, 0);
}

export function productionReview(standard, record, product, material) {
  const issues = [];
  const input = (record?.inputItems || []).filter((row) => row.itemKind === "material" && row.materialId === standard.materialId);
  const outputs = record?.outputItems || [];
  const output = outputs.filter((row) => row.productItemId === standard.productItemId);
  const inputUnit = material?.unit || standard.material?.unit || input[0]?.material?.unit;
  const outputUnit = product?.unit || standard.productItem?.unit || output[0]?.productItem?.unit;
  const inputQuantity = sumRows(input, "inputQuantity", inputUnit);
  const outputQuantity = sumRows(output, "outputQuantity", outputUnit);
  const sameVersion = record?.manualId === standard.manualId && record?.consumptionId === standard.id;
  const posted = record?.customsConfirmStatus === "已确认" && !["异常", "作废", "停用"].includes(record?.status);
  if (!sameVersion) issues.push("生产记录未关联本手册和本条单耗版本。");
  if (!posted) {
    issues.push("本批尚未完成关务确认，或已异常关闭。");
  }
  if (outputs.length !== output.length) issues.push("同批存在其他产物，需先取得投入分摊依据。");
  if (!input.length) issues.push("此工序没有本料件的直接投入，请追溯上游的外发及前驱体返还记录。");
  else if (inputQuantity === null) issues.push("投入数量、单位或已过账的库存流水不完整。");
  if (outputQuantity === null || outputQuantity <= 0) issues.push("缺少同一成品的有效产出、单位或入库流水。");
  const actual = issues.length ? null : inputQuantity / outputQuantity;
  const baseline = number(standard.declaredUnitConsumption);
  const unitLabel = inputUnit && outputUnit ? `${inputUnit} / ${outputUnit} 产出` : "单位待核";
  return { issues, input, output, inputQuantity, outputQuantity, inputUnit, outputUnit, unitLabel,
    inputVerified: sameVersion && posted && inputQuantity !== null,
    baseline, actual, difference: actual !== null && baseline !== null ? actual - baseline : null };
}

export function elementTrial(review, assay, basis, moisture) {
  const kg = convert(review.inputQuantity, review.inputUnit, "kg");
  const pct = number(assay?.measuredValue);
  if (kg === null || !review.inputVerified || pct === null || pct > 100 || !["%", "％"].includes(assay?.unit?.trim())) return null;
  const label = assay.itemName || "";
  if ((basis === "dry" && /原样基|湿基/.test(label)) || (basis === "wet" && /干基/.test(label))) return null;
  if (basis === "wet") return kg * pct / 100;
  const water = number(moisture?.measuredValue);
  if (basis !== "dry" || water === null || water >= 100 || !["%", "％"].includes(moisture?.unit?.trim())) return null;
  return kg * (1 - water / 100) * pct / 100;
}

export const nickelTrial = elementTrial;
