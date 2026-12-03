import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyFlowRecordForm,
  createEmptyRouteStepForm,
  createEmptyRouteTemplateForm,
  flowRecordToForm,
  formatManualOption,
  formatProductOption,
  formatRouteTemplateOption,
  mapFlowRecordFormToPayload,
  mapRouteStepFormToPayload,
  mapRouteTemplateFormToPayload,
  routeStepToForm,
  routeTemplateToForm,
  validateFlowRecordForm,
  validateRouteStepForm,
  validateRouteTemplateForm,
  yesNo,
} from "./processing-route-utils.mjs";

test("route template validation requires core fields", () => {
  assert.deepEqual(validateRouteTemplateForm(createEmptyRouteTemplateForm()), [
    "请填写模板名称",
    "请选择适用产品",
    "请选择状态",
  ]);
});

test("route template payload trims text and keeps product relation", () => {
  const payload = mapRouteTemplateFormToPayload({
    ...createEmptyRouteTemplateForm(),
    name: " NCM-D02 大小颗粒混合路线 ",
    applicableProductId: "product-1",
    status: "启用",
    remark: " 备案路线 ",
  });

  assert.equal(payload.name, "NCM-D02 大小颗粒混合路线");
  assert.equal(payload.applicableProductId, "product-1");
  assert.equal(payload.remark, "备案路线");
});

test("route step validation requires core fields and physical mixing ratio", () => {
  assert.deepEqual(validateRouteStepForm(createEmptyRouteStepForm()), [
    "请选择所属路径模板",
    "请填写工艺阶段",
    "请填写加工顺序",
    "请填写加工地点",
    "请填写加工企业",
    "请填写投入物料",
    "请填写产出物料",
    "请选择大小颗粒类型",
    "请填写备案说明",
    "请选择状态",
  ]);

  assert.deepEqual(
    validateRouteStepForm({
      ...createEmptyRouteStepForm(),
      routeTemplateId: "route-1",
      processStage: "物理混合",
      sequence: "6",
      processingLocation: "运营工厂",
      processingEnterprise: "运营工厂",
      inputMaterialNote: "大颗粒烧结成品 + 小颗粒烧结成品",
      outputMaterialNote: "最终出口成品",
      particleType: "混合",
      isPhysicalMixing: true,
      particleRatio: "",
      filingDescription: "通过物理混合形成最终出口成品。",
      status: "启用",
    }),
    ["物理混合节点请填写大小颗粒配比"],
  );
});

test("route step payload converts sequence and boolean fields", () => {
  const payload = mapRouteStepFormToPayload({
    ...createEmptyRouteStepForm(),
    routeTemplateId: "route-1",
    processStage: " 烧结 ",
    sequence: "4",
    processingLocation: " 运营工厂 ",
    processingEnterprise: " 运营工厂 ",
    isOutsourcedNode: false,
    inputMaterialNote: " 大颗粒前驱体 + 氢氧化锂 ",
    outputMaterialNote: " 大颗粒烧结成品 ",
    intermediateItemType: " 大颗粒烧结成品 ",
    particleType: "大颗粒",
    isPhysicalMixing: false,
    involvesBondedSupervision: true,
    filingDescription: " 备案说明 ",
    status: "启用",
  });

  assert.equal(payload.processStage, "烧结");
  assert.equal(payload.sequence, 4);
  assert.equal(payload.isOutsourcedNode, false);
  assert.equal(payload.involvesBondedSupervision, true);
});

test("flow record validation requires P0 core fields", () => {
  assert.deepEqual(validateFlowRecordForm(createEmptyFlowRecordForm()), [
    "请选择所属手册",
    "请选择关联路径模板",
    "请填写流向阶段",
    "请填写加工企业",
    "请填写投入物料说明",
    "请填写产出物料说明",
  ]);
});

test("flow record payload trims notes and maps supervision flags", () => {
  const payload = mapFlowRecordFormToPayload({
    ...createEmptyFlowRecordForm(),
    manualId: "manual-1",
    routeTemplateId: "route-1",
    flowStage: " 烧结与物理混合 ",
    processingEnterprise: " 运营工厂 ",
    inputMaterialNote: " 大小颗粒前驱体 + 氢氧化锂 ",
    outputMaterialNote: " 最终出口成品 ",
    isOutsourcedProcessing: false,
    involvesBondedSupervision: true,
    consumptionVersion: " V1.0 ",
    simplifiedQuantityNote: " P0 简化说明 ",
  });

  assert.equal(payload.flowStage, "烧结与物理混合");
  assert.equal(payload.consumptionVersion, "V1.0");
  assert.equal(payload.involvesBondedSupervision, true);
});

test("backend records map into editable forms and readable option labels", () => {
  const routeForm = routeTemplateToForm({
    name: "路线",
    applicableProductId: "product-1",
    status: "启用",
  });
  const stepForm = routeStepToForm({
    routeTemplateId: "route-1",
    sequence: 6,
    isPhysicalMixing: true,
    involvesBondedSupervision: true,
  });
  const flowForm = flowRecordToForm({
    manualId: "manual-1",
    routeTemplateId: "route-1",
    isOutsourcedProcessing: true,
  });

  assert.equal(routeForm.applicableProductId, "product-1");
  assert.equal(stepForm.sequence, "6");
  assert.equal(flowForm.isOutsourcedProcessing, true);
  assert.equal(formatProductOption({ code: "FG-001", name: "最终出口成品" }), "FG-001 - 最终出口成品");
  assert.equal(formatManualOption({ manualNo: "E123", unifiedNo: "U123" }), "E123 / U123");
  assert.equal(formatRouteTemplateOption({ name: "NCM-D02 路线" }), "NCM-D02 路线");
  assert.equal(yesNo(true), "是");
});
