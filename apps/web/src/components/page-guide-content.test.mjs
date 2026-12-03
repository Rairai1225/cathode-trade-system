import assert from "node:assert/strict";
import test from "node:test";

import { pageGuideContent } from "./page-guide-content.mjs";

const requiredPages = [
  "dashboard",
  "customers",
  "projects",
  "salesOrders",
  "salesOrderExportRoutes",
  "shippingNodes",
  "insuranceRecords",
  "projectMaterials",
  "procurementCalculations",
  "importProcurements",
  "qualityInspections",
  "exceptionCases",
  "manuals",
  "manualOverview",
  "manualTimeline",
  "manualDocuments",
  "materials",
  "productItems",
  "processingRoutes",
  "consumptions",
  "attachments",
  "customsPackage",
  "bottlenecks",
  "tasks",
  "risks",
  "dictionaries",
  "qrObjectCodes",
  "packageRules",
  "objectStateRules",
  "rawMaterialRelabeling",
  "supplierLabelRecords",
  "internalQrCodes",
  "labelPrinting",
  "scanEvents",
  "scanConfirmations",
  "pdaWorkRequests",
  "inventoryReversals",
  "qrStatusChanges",
  "workshopSimple",
  "flowNavigation",
  "exportBatches",
  "alertsDashboard",
  "systemUsers",
  "systemRoles",
  "systemPermissions",
  "auditLoginLogs",
  "auditOperationLogs",
  "auditBusinessLogs",
];

test("page guide content covers opened business pages", () => {
  assert.deepEqual(Object.keys(pageGuideContent).sort(), requiredPages.sort());
});

test("each page guide includes page type, purpose, owner, impact and limitation", () => {
  for (const key of requiredPages) {
    const guide = pageGuideContent[key];
    assert.ok(guide.tag, `${key} missing tag`);
    assert.ok(guide.purpose, `${key} missing purpose`);
    assert.ok(guide.owner, `${key} missing owner`);
    assert.ok(guide.impact, `${key} missing impact`);
    assert.match(guide.limitations, /不|暂不|仅记录/, `${key} should explain P0 limitation`);
  }
});

test("system management guides describe role permission and audit boundaries", () => {
  assert.match(Object.values(pageGuideContent.systemUsers).join(" "), /用户/);
  assert.match(Object.values(pageGuideContent.systemRoles).join(" "), /角色/);
  assert.match(Object.values(pageGuideContent.systemPermissions).join(" "), /权限/);
  assert.match(Object.values(pageGuideContent.auditLoginLogs).join(" "), /登录日志/);
  assert.match(Object.values(pageGuideContent.auditOperationLogs).join(" "), /操作日志/);
  assert.match(Object.values(pageGuideContent.auditBusinessLogs).join(" "), /业务日志/);
  assert.match(Object.values(pageGuideContent.auditBusinessLogs).join(" "), /不自动冲正库存流水/);
});

test("product item guide explains P0 material type wording", () => {
  const guideText = Object.values(pageGuideContent.productItems).join(" ");
  assert.match(guideText, /前驱体/);
  assert.match(guideText, /大颗粒烧结成品/);
  assert.match(guideText, /小颗粒烧结成品/);
  assert.match(guideText, /最终出口成品/);
  assert.match(guideText, /其他中间物/);
});

test("material, dashboard and bonded-loop boundary wording is explicit", () => {
  assert.match(Object.values(pageGuideContent.materials).join(" "), /不记录实际库存数量/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /P1 保税闭环入口与提醒/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /主闭环已开放/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /本周总结和领导驾驶舱第一版均为规则型汇总/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /不接 AI/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /不代表正式报告/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /领导驾驶舱/);
  assert.match(Object.values(pageGuideContent.dashboard).join(" "), /不代表海关、财务或税务结论/);
});

test("attachment guide explains ledger and traceability boundaries", () => {
  const guideText = Object.values(pageGuideContent.attachments).join(" ");
  assert.match(guideText, /资料台账/);
  assert.match(guideText, /资料版本/);
  assert.match(guideText, /正式版/);
  assert.match(guideText, /提交海关/);
  assert.match(guideText, /外发加工/);
  assert.match(guideText, /生产投入产出/);
  assert.match(guideText, /出口报关/);
  assert.match(guideText, /不代表真实文件上传/);
  assert.match(guideText, /OCR/);
  assert.match(guideText, /AI/);
  assert.match(guideText, /不自动生成海关资料/);
});

test("customs package guide explains internal summary boundaries", () => {
  const guideText = Object.values(pageGuideContent.customsPackage).join(" ");
  assert.match(guideText, /海关视角资料索引/);
  assert.match(guideText, /手册备案/);
  assert.match(guideText, /单耗依据/);
  assert.match(guideText, /外发加工/);
  assert.match(guideText, /生产投入产出/);
  assert.match(guideText, /出口报关/);
  assert.match(guideText, /不自动生成正式海关资料/);
  assert.match(guideText, /不自动提交海关/);
  assert.match(guideText, /不代表海关正式认定/);
  assert.match(guideText, /不代表资料已被海关认可/);
});


test("procurement calculation guide explains read-only measuring boundaries", () => {
  const guideText = Object.values(pageGuideContent.procurementCalculations).join(" ");
  assert.match(guideText, /采购量测算/);
  assert.match(guideText, /销售订单/);
  assert.match(guideText, /单耗/);
  assert.match(guideText, /手册余额/);
  assert.match(guideText, /进口采购与在途/);
  assert.match(guideText, /不自动生成采购订单/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不冻结库存或手册余额/);
  assert.match(guideText, /正式 MRP/);
});

test("project material guide explains domestic manganese boundaries", () => {
  const guideText = Object.values(pageGuideContent.projectMaterials).join(" ");
  assert.match(guideText, /项目物料清单/);
  assert.match(guideText, /国产锰料/);
  assert.match(guideText, /国产非保税主料/);
  assert.match(guideText, /不参与保税扣减/);
  assert.match(guideText, /不影响手册余额/);
  assert.match(guideText, /不影响进口料件倒挂预警/);
  assert.match(guideText, /PDA/);
  assert.match(guideText, /标签/);
});

test("sales order export route guide explains path ledger boundaries", () => {
  const guideText = Object.values(pageGuideContent.salesOrderExportRoutes).join(" ");
  assert.match(guideText, /销售订单到出口批次/);
  assert.match(guideText, /主体关系/);
  assert.match(guideText, /内部路径台账/);
  assert.match(guideText, /不自动生成出口批次/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不修改手册余额/);
  assert.match(guideText, /不影响保税扣减/);
  assert.match(guideText, /不影响倒挂预警/);
  assert.match(guideText, /不代表合同、收汇、税务或海关最终结论/);
});

test("shipping node guide explains internal ledger boundaries", () => {
  const guideText = Object.values(pageGuideContent.shippingNodes).join(" ");
  assert.match(guideText, /订舱/);
  assert.match(guideText, /截关/);
  assert.match(guideText, /开船/);
  assert.match(guideText, /不自动报关/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不修改手册余额/);
});

test("insurance record guide explains insurance, finance, and operational boundaries", () => {
  const guideText = Object.values(pageGuideContent.insuranceRecords).join(" ");
  assert.match(guideText, /出口路径、出口批次和船务归组/);
  assert.match(guideText, /不自动投保/);
  assert.match(guideText, /不连接保险公司/);
  assert.match(guideText, /不生成正式保单/);
  assert.match(guideText, /不自动付款/);
  assert.match(guideText, /不做财务结算或正式理赔/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不修改手册余额/);
  assert.match(guideText, /不改变出口路径、出口批次或船务节点状态/);
  assert.match(guideText, /保险公司确认为准/);
});

test("import procurement guide explains in-transit tracking boundaries", () => {
  const guideText = Object.values(pageGuideContent.importProcurements).join(" ");
  assert.match(guideText, /进口采购与在途/);
  assert.match(guideText, /供应商/);
  assert.match(guideText, /承运商/);
  assert.match(guideText, /已有进口批次/);
  assert.match(guideText, /不做.*自动报关/);
  assert.match(guideText, /不生成进口批次草稿/);
  assert.match(guideText, /不改变进口确认报关/);
  assert.match(guideText, /库存流水/);
  assert.match(guideText, /手册余额/);
});

test("quality inspection guide explains IQC ledger boundaries", () => {
  const guideText = Object.values(pageGuideContent.qualityInspections).join(" ");
  assert.match(guideText, /质检报告/);
  assert.match(guideText, /IQC/);
  assert.match(guideText, /检验项目明细/);
  assert.match(guideText, /批次号/);
  assert.match(guideText, /进口批次/);
  assert.match(guideText, /出口批次/);
  assert.match(guideText, /不自动冻结库存/);
  assert.match(guideText, /不自动阻断出入库/);
  assert.match(guideText, /不自动生成 COA/);
  assert.match(guideText, /不接实验室仪器/);
  assert.match(guideText, /不做复杂不合格处理流程/);
});

test("exception case guide explains manual handling boundaries", () => {
  const guideText = Object.values(pageGuideContent.exceptionCases).join(" ");
  assert.match(guideText, /异常处置/);
  assert.match(guideText, /不合格处理/);
  assert.match(guideText, /人工登记/);
  assert.match(guideText, /分派/);
  assert.match(guideText, /处理动作记录/);
  assert.match(guideText, /不自动冻结库存/);
  assert.match(guideText, /不自动阻断出入库/);
  assert.match(guideText, /不做库存冲正/);
  assert.match(guideText, /正式 8D/);
  assert.match(guideText, /不自动生成 COA/);
  assert.match(guideText, /客户投诉/);
  assert.match(guideText, /供应商索赔/);
});

test("manual overview guide explains read-only supervision boundaries", () => {
  const guideText = Object.values(pageGuideContent.manualOverview).join(" ");
  assert.match(guideText, /手册一页式监管视图/);
  assert.match(guideText, /手册基础信息/);
  assert.match(guideText, /资料准备/);
  assert.match(guideText, /单耗依据/);
  assert.match(guideText, /进口/);
  assert.match(guideText, /外发加工/);
  assert.match(guideText, /生产投入产出/);
  assert.match(guideText, /出口批次/);
  assert.match(guideText, /倒挂预警/);
  assert.match(guideText, /卡点/);
  assert.match(guideText, /只读汇总和跳转/);
  assert.match(guideText, /不自动生成正式资料/);
  assert.match(guideText, /不自动提交海关/);
  assert.match(guideText, /不代表海关正式认定/);
});

test("manual timeline guide explains read-only process replay boundaries", () => {
  const guideText = Object.values(pageGuideContent.manualTimeline).join(" ");
  assert.match(guideText, /手册全链路时间线/);
  assert.match(guideText, /内部过程复盘/);
  assert.match(guideText, /资料准备/);
  assert.match(guideText, /单耗确认/);
  assert.match(guideText, /库存流水/);
  assert.match(guideText, /倒挂预警/);
  assert.match(guideText, /卡点/);
  assert.match(guideText, /只读汇总和来源跳转/);
  assert.match(guideText, /不自动重算手册余额/);
  assert.match(guideText, /不自动生成任务或风险/);
  assert.match(guideText, /不代表海关正式认定/);
  assert.match(guideText, /当前规则型计算结果/);
});

test("export batch guide explains outbound, declaration and document boundaries", () => {
  const guideText = Object.values(pageGuideContent.exportBatches).join(" ");
  assert.match(guideText, /出口批次/);
  assert.match(guideText, /出口出库/);
  assert.match(guideText, /重算手册余额/);
  assert.match(guideText, /确认报关/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不生成正式商业发票/);
  assert.match(guideText, /箱单/);
  assert.match(guideText, /提单/);
  assert.match(guideText, /报关单/);
  assert.match(guideText, /收汇核销/);
  assert.match(guideText, /财税自动测算/);
  assert.match(guideText, /海关单一窗口/);
  assert.match(guideText, /倒挂预警由独立看板实时计算/);
});

test("consumption guide explains filing, write-off and finance tax boundaries", () => {
  const guideText = Object.values(pageGuideContent.consumptions).join(" ");
  assert.match(guideText, /加工贸易备案/);
  assert.match(guideText, /核销管理/);
  assert.match(guideText, /不自动生成核销结果/);
  assert.match(guideText, /不自动判断财务入账/);
  assert.match(guideText, /税务申报/);
  assert.match(guideText, /内销补税/);
  assert.match(guideText, /合理性分析/);
});

test("alerts dashboard guide explains rule-based alert boundaries", () => {
  const guideText = Object.values(pageGuideContent.alertsDashboard).join(" ");
  assert.match(guideText, /预警看板/);
  assert.match(guideText, /基础倒挂/);
  assert.match(guideText, /不自动修改业务数据/);
  assert.match(guideText, /不做 AI 判断/);
  assert.match(guideText, /不自动生成正式风险事项/);
  assert.match(guideText, /不代表海关正式认定/);
});

test("qr object code guide explains code library boundaries", () => {
  const guideText = Object.values(pageGuideContent.qrObjectCodes).join(" ");
  assert.match(guideText, /标签扫码编码库/);
  assert.match(guideText, /对象类型编码/);
  assert.match(guideText, /原料/);
  assert.match(guideText, /前驱体/);
  assert.match(guideText, /成品/);
  assert.match(guideText, /外发单/);
  assert.match(guideText, /出口单/);
  assert.match(guideText, /托盘\/吨袋/);
  assert.match(guideText, /不生成二维码/);
  assert.match(guideText, /不打印标签/);
  assert.match(guideText, /不执行扫码/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成台账/);
  assert.match(guideText, /后续二维码生成、标签打印、PDA 扫码/);
});

test("package rule guide explains packaging boundary and pending weight usage", () => {
  const guideText = Object.values(pageGuideContent.packageRules).join(" ");
  assert.match(guideText, /物料包装规则/);
  assert.match(guideText, /一托一码/);
  assert.match(guideText, /一吨袋一码/);
  assert.match(guideText, /包装类型/);
  assert.match(guideText, /默认重量/);
  assert.match(guideText, /实际称重或单据/);
  assert.match(guideText, /不生成二维码/);
  assert.match(guideText, /不打印标签/);
  assert.match(guideText, /不执行扫码/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不做库存台账/);
});

test("object state rule guide explains state rule boundary and non-execution scope", () => {
  const guideText = Object.values(pageGuideContent.objectStateRules).join(" ");
  assert.match(guideText, /状态流转规则/);
  assert.match(guideText, /什么状态下可以做什么动作/);
  assert.match(guideText, /后续二维码生成、PDA 扫码、扫码流水和库存台账模块会读取/);
  assert.match(guideText, /不执行扫码/);
  assert.match(guideText, /不生成二维码/);
  assert.match(guideText, /不打印标签/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不自动生成风险/);
  assert.match(guideText, /不自动判断海关合规/);
});

test("raw material relabeling guide explains read-only relabeling boundaries", () => {
  const guideText = Object.values(pageGuideContent.rawMaterialRelabeling).join(" ");
  assert.match(guideText, /原料到货换标指引/);
  assert.match(guideText, /供应商原标签/);
  assert.match(guideText, /运营工厂内部标签/);
  assert.match(guideText, /不生成二维码/);
  assert.match(guideText, /不打印标签/);
  assert.match(guideText, /不执行扫码/);
  assert.match(guideText, /不上传照片/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不自动生成风险/);
});

test("supplier label record guide explains ledger-only boundaries", () => {
  const guideText = Object.values(pageGuideContent.supplierLabelRecords).join(" ");
  assert.match(guideText, /供应商原标签留存/);
  assert.match(guideText, /原二维码 \/ 条码/);
  assert.match(guideText, /供应商批号/);
  assert.match(guideText, /包装号/);
  assert.match(guideText, /运营工厂内部二维码预留/);
  assert.match(guideText, /台账留存/);
  assert.match(guideText, /不生成二维码/);
  assert.match(guideText, /不打印标签/);
  assert.match(guideText, /不执行 PDA 扫码/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不真实上传照片/);
  assert.match(guideText, /不做 OCR/);
  assert.match(guideText, /不接 AI/);
  assert.match(guideText, /不自动创建风险事项/);
  assert.match(guideText, /不自动判断海关合规/);
});

test("internal QR code guide explains ledger-only generation boundaries", () => {
  const guideText = Object.values(pageGuideContent.internalQrCodes).join(" ");
  assert.match(guideText, /二维码台账/);
  assert.match(guideText, /内部二维码编号/);
  assert.match(guideText, /单个生成/);
  assert.match(guideText, /批量生成/);
  assert.match(guideText, /供应商原标签/);
  assert.match(guideText, /不生成二维码图片/);
  assert.match(guideText, /不打印标签/);
  assert.match(guideText, /不执行 PDA 扫码/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不代表货物已入库/);
});

test("label printing guide explains browser print and runtime boundaries", () => {
  const guideText = Object.values(pageGuideContent.labelPrinting).join(" ");
  assert.match(guideText, /标签预览与打印/);
  assert.match(guideText, /80mm × 50mm/);
  assert.match(guideText, /浏览器\/PDF打印/);
  assert.match(guideText, /二维码内容只包含内部二维码编号/);
  assert.match(guideText, /不连接蓝牙打印机/);
  assert.match(guideText, /不对接优博讯 K319 SDK/);
  assert.match(guideText, /不执行 PDA 扫码/);
  assert.match(guideText, /不写扫码流水/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不代表货物已入库/);
  assert.match(guideText, /不回写打印次数/);
});

test("scan event guide explains fact ledger boundaries", () => {
  const guideText = Object.values(pageGuideContent.scanEvents).join(" ");
  assert.match(guideText, /扫码流水/);
  assert.match(guideText, /事实记录/);
  assert.match(guideText, /规则是否匹配/);
  assert.match(guideText, /后续确认/);
  assert.match(guideText, /不做 PDA 原生 APP/);
  assert.match(guideText, /不做扫码枪实时输入/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不改变库存/);
  assert.match(guideText, /不改变二维码状态/);
  assert.match(guideText, /不执行入库、外发、返还、投料、出口或报关动作/);
  assert.match(guideText, /不自动创建风险事项/);
  assert.match(guideText, /不自动判断海关合规/);
});

test("scan confirmation guide explains manual review and limited inventory link boundaries", () => {
  const guideText = Object.values(pageGuideContent.scanConfirmations).join(" ");
  assert.match(guideText, /扫码确认/);
  assert.match(guideText, /人工复核/);
  assert.match(guideText, /确认通过只表示扫码确认记录已复核/);
  assert.match(guideText, /已确认 YL 原料扫码/);
  assert.match(guideText, /原料入库联动/);
  assert.match(guideText, /外发出库联动/);
  assert.match(guideText, /QQT 前驱体\/中间品扫码/);
  assert.match(guideText, /返还入库联动/);
  assert.match(guideText, /生产领用联动/);
  assert.match(guideText, /YL 已入库/);
  assert.match(guideText, /QQT 已返还/);
  assert.match(guideText, /生产产出联动/);
  assert.match(guideText, /CP 已生成/);
  assert.match(guideText, /已成品入库/);
  assert.match(guideText, /出口出库联动/);
  assert.match(guideText, /CP 已成品入库/);
  assert.match(guideText, /已出口/);
  assert.match(guideText, /库存减少动作/);
  assert.match(guideText, /库存增加动作/);
  assert.match(guideText, /第一版不使用外发 YL 原料码/);
  assert.match(guideText, /不自动确认报关/);
  assert.match(guideText, /出口完成/);
  assert.match(guideText, /单证状态/);
  assert.match(guideText, /不支持 TP/);
  assert.match(guideText, /不支持.*YL.*QQT.*TP/);
  assert.match(guideText, /不执行 PDA 扫码/);
  assert.match(guideText, /不自动判断海关合规/);
});

test("PDA work request guide explains review and execution boundaries", () => {
  const guideText = Object.values(pageGuideContent.pdaWorkRequests).join(" ");
  assert.match(guideText, /PDA 作业申请/);
  assert.match(guideText, /待审核/);
  assert.match(guideText, /要求补充/);
  assert.match(guideText, /驳回/);
  assert.match(guideText, /作废/);
  assert.match(guideText, /审核通过后执行库存联动/);
  assert.match(guideText, /生成库存流水/);
  assert.match(guideText, /重算手册余额/);
  assert.match(guideText, /更新二维码状态/);
  assert.match(guideText, /要求补充、驳回和作废不会影响库存/);
  assert.match(guideText, /validation_failed/);
  assert.match(guideText, /failed 默认只读/);
  assert.match(guideText, /PDA 端不能直接执行库存动作/);
  assert.match(guideText, /重复待审核/);
  assert.match(guideText, /横向滚动/);
  assert.match(guideText, /居中弹窗/);
  assert.match(guideText, /提交中、成功、失败/);
  assert.match(guideText, /下一步建议/);
});

test("inventory reversal guide explains reversal and audit boundaries", () => {
  const guideText = Object.values(pageGuideContent.inventoryReversals).join(" ");
  assert.match(guideText, /库存冲正/);
  assert.match(guideText, /反向流水/);
  assert.match(guideText, /手册余额/);
  assert.match(guideText, /原库存流水不会被删除/);
  assert.match(guideText, /不自动修改二维码状态/);
  assert.match(guideText, /不自动创建风险事项/);
  assert.match(guideText, /不自动判断海关合规/);
  assert.match(guideText, /不代表海关正式认定/);
});

test("QR status change guide explains status correction and inventory boundaries", () => {
  const guideText = Object.values(pageGuideContent.qrStatusChanges).join(" ");
  assert.match(guideText, /二维码状态纠正/);
  assert.match(guideText, /冻结/);
  assert.match(guideText, /解冻/);
  assert.match(guideText, /异常标记/);
  assert.match(guideText, /确认后会修改二维码状态/);
  assert.match(guideText, /创建申请不会立即修改二维码状态/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不重算手册余额/);
  assert.match(guideText, /库存冲正/);
  assert.match(guideText, /不自动创建风险事项/);
  assert.match(guideText, /不自动判断海关合规/);
});

test("workshop simplified guide explains site operation boundaries", () => {
  const guideText = Object.values(pageGuideContent.workshopSimple).join(" ");
  assert.match(guideText, /现场简化操作入口/);
  assert.match(guideText, /进口入库/);
  assert.match(guideText, /外发出库/);
  assert.match(guideText, /返还入库/);
  assert.match(guideText, /出口出库/);
  assert.match(guideText, /待办汇总/);
  assert.match(guideText, /入口跳转/);
  assert.match(guideText, /完整页面复核/);
  assert.match(guideText, /不直接提交业务确认/);
  assert.match(guideText, /不直接生成库存流水/);
  assert.match(guideText, /不重算手册余额/);
  assert.match(guideText, /不接扫码枪 \/ PDA/);
  assert.match(guideText, /不做二维码识别/);
  assert.match(guideText, /不做微信小程序/);
});

test("flow navigation guide explains read-only internal navigation boundaries", () => {
  const guideText = Object.values(pageGuideContent.flowNavigation).join(" ");
  assert.match(guideText, /流程导航/);
  assert.match(guideText, /内部管理辅助/);
  assert.match(guideText, /基础档案/);
  assert.match(guideText, /手册备案/);
  assert.match(guideText, /保税进口/);
  assert.match(guideText, /外发加工/);
  assert.match(guideText, /生产投入产出/);
  assert.match(guideText, /出口批次/);
  assert.match(guideText, /倒挂预警/);
  assert.match(guideText, /只读说明/);
  assert.match(guideText, /入口跳转/);
  assert.match(guideText, /不生成库存流水/);
  assert.match(guideText, /不重算手册余额/);
  assert.match(guideText, /不确认生产、出口或报关/);
  assert.match(guideText, /不做 PDA 扫码/);
  assert.match(guideText, /不生成二维码或标签/);
  assert.match(guideText, /不代表海关正式认定/);
});

test("bottleneck guide explains internal coordination boundaries", () => {
  const guideText = Object.values(pageGuideContent.bottlenecks).join(" ");
  assert.match(guideText, /卡点汇总/);
  assert.match(guideText, /责任部门/);
  assert.match(guideText, /截止时间/);
  assert.match(guideText, /逾期/);
  assert.match(guideText, /高风险/);
  assert.match(guideText, /不自动派发任务/);
  assert.match(guideText, /不自动生成风险/);
  assert.match(guideText, /不自动发送消息/);
  assert.match(guideText, /不代表绩效考核结论/);
  assert.match(guideText, /不代表海关正式认定/);
});
