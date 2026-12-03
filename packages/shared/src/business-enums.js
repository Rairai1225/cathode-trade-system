export const customerTypes = [
  "海外最终客户",
  "模拟地区 B/境外采购主体",
  "国内关联加工厂",
  "国内受托加工厂",
  "海外实际使用工厂",
  "贸易商/代理商",
  "其他",
];

export const customerStatuses = [
  "潜在",
  "跟进中",
  "合作中",
  "暂停",
  "终止",
];

export const projectStatuses = [
  "准备中",
  "进行中",
  "暂停",
  "完成",
  "终止",
];

export const userRoles = [
  "系统管理员",
  "管理层",
  "试用协调人",
  "业务",
  "采购",
  "关务",
  "仓库",
  "生产/工艺",
  "质量",
  "财务",
  "只读审计",
];

export const manualStatuses = [
  "资料准备中",
  "备案中",
  "有效",
  "变更中",
  "待核销",
  "已结案",
  "异常",
];

export const manualDataStatuses = [
  "草稿",
  "正常",
  "待补正",
  "异常",
];

export const outsourcedFilingStatuses = [
  "不涉及",
  "未备案",
  "备案中",
  "已备案",
  "需补正",
];

export const consumptionStatuses = [
  "草稿",
  "待工艺确认",
  "待关务确认",
  "待申报",
  "已申报",
  "已变更",
  "作废",
];

export const documentPreparationStatuses = [
  "未开始",
  "准备中",
  "已提交",
  "需补正",
  "已确认",
];

export const documentCategories = [
  "手册资料",
  "单耗",
  "工艺说明",
  "补正材料",
  "外发加工",
  "客户资料",
  "项目资料",
  "其他",
];

export const materialTypes = [
  "进口料件",
  "国产料件",
  "保税料件",
  "非保税料件",
  "其他",
];

export const materialSources = [
  "进口",
  "国内采购",
  "客供",
  "自产",
  "外发加工返回",
  "其他",
];

export const itemTypes = [
  "前驱体",
  "大颗粒烧结成品",
  "小颗粒烧结成品",
  "最终出口成品",
  "其他中间物",
];

export const legacyItemTypes = [
  "成品",
  "中间品",
  "烧结成品",
  "最终混合成品",
  "其他",
];

export const particleTypes = [
  "大颗粒",
  "小颗粒",
  "混合",
  "不适用",
];

export const processStages = [
  "原料进入",
  "前驱体加工",
  "烧结",
  "物理混合",
  "烧结与物理混合",
  "其他",
];

export const taskStatuses = [
  "未开始",
  "进行中",
  "待确认",
  "已完成",
  "已逾期",
  "取消",
];

export const taskTypes = [
  "资料准备",
  "单耗",
  "补正",
  "外发加工",
  "手册备案",
  "风险处理",
  "附件确认",
  "其他",
];

export const taskPriorities = [
  "低",
  "中",
  "高",
];

export const riskLevels = [
  "低",
  "中",
  "高",
];

export const riskTypes = [
  "手册风险",
  "单耗风险",
  "外发加工风险",
  "资料缺失风险",
  "到期风险",
  "海关补正风险",
  "其他",
];

export const riskStatuses = [
  "新建",
  "处理中",
  "已缓解",
  "已关闭",
  "升级",
];

export const fileCategories = [
  "手册备案资料",
  "手册资料",
  "单耗依据资料",
  "单耗依据",
  "加工路径 / 工艺说明",
  "工艺说明",
  "补正材料",
  "外发加工资料",
  "生产投入产出资料",
  "出口报关资料",
  "客户合同 / 订单资料",
  "海关沟通 / 补正资料",
  "危化 / 资质资料",
  "会议纪要 / 内部确认资料",
  "风险处理资料",
  "客户资料",
  "项目资料",
  "其他资料",
  "其他",
];

export const ledgerDictionaryDefaults = {
  "手册余额状态": ["草稿", "正常", "接近用完", "超量", "待核对", "核销准备中", "已关闭"],
  "进口批次状态": ["计划中", "已报关", "待入库", "部分入库", "已入库", "异常", "作废"],
  "入库状态": ["待入库", "部分入库", "已入库", "异常"],
  "库存动作类型": ["进口入库", "外发出库", "外发返还入库", "生产领用出库", "生产产出入库", "出口出库", "成品出口出库", "调整", "库存冲正"],
  "库存方向": ["增加", "减少"],
  "外发加工单状态": ["草稿", "待外发", "已外发", "部分返还", "已返还", "异常关闭", "作废", "已完成"],
  "外发备案状态": ["未备案", "备案中", "已备案", "需补正", "不适用"],
  "工艺确认状态": ["待确认", "已确认", "需补充", "不适用"],
  "关务确认状态": ["待确认", "已确认", "需补充", "不适用"],
  "生产记录状态": ["草稿", "待生产", "生产中", "已完成", "待工艺确认", "待关务确认", "已确认", "异常", "作废"],
  "生产阶段": ["前驱体加工", "运营工厂烧结", "大小颗粒混合", "最终成品包装", "其他", "演示混配", "虚构中间料制备"],
  "投入物料类型": ["material", "product_item"],
  "出口批次状态": ["待出库", "已出库", "待报关", "已报关", "已出口", "单证待补", "异常", "作废"],
  "报关状态": ["待报关", "报关中", "已报关", "退单/改单", "不适用"],
  "单证状态": ["待准备", "准备中", "已齐全", "待补正", "已提交", "不适用"],
  "运输方式": ["海运", "空运", "陆运", "快递", "铁路", "其他"],
  "贸易术语": ["EXW", "FCA", "FOB", "CIF", "DAP", "DDP", "其他"],
};

export const businessEnums = {
  customerTypes,
  customerStatuses,
  projectStatuses,
  userRoles,
  manualStatuses,
  manualDataStatuses,
  outsourcedFilingStatuses,
  consumptionStatuses,
  documentPreparationStatuses,
  documentCategories,
  materialTypes,
  materialSources,
  itemTypes,
  legacyItemTypes,
  particleTypes,
  processStages,
  taskTypes,
  taskStatuses,
  taskPriorities,
  riskTypes,
  riskLevels,
  riskStatuses,
  fileCategories,
};
