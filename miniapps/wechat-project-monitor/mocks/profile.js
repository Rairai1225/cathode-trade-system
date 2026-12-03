module.exports = {
  success: true,
  data: {
    appName: '进料加工项目移动监控端',
    stage: 'prototype',
    stageLabel: '原型 / 内部演示',
    currentRole: {
      roleCode: 'executive',
      roleName: '公司领导',
      departments: ['executive', 'project'],
      roleSummary: '关注整体状态、重大风险、跨部门卡点和需要协调的事项。',
      summary: '关注整体状态、重大风险、跨部门卡点和需要协调的事项。',
      focusAreas: ['项目总览', '重大风险', '跨部门卡点', '需协调事项'],
      visibleHighlights: ['首页驾驶舱', 'P0/P1 风险', '超期待办', '手册余额摘要'],
      hiddenOrSensitiveInfo: ['底层库存流水', '过多批次明细', '财务敏感信息'],
      permissionNotice: '移动端只读，不执行审批和库存动作。',
      sortOrder: 1,
      updatedAt: '2034-04-26 09:30'
    },
    roles: [
      {
        roleCode: 'executive',
        roleName: '公司领导',
        departments: ['executive', 'project'],
        roleSummary: '关注整体状态、重大风险、跨部门卡点和需要协调的事项。',
        summary: '关注整体状态、重大风险、跨部门卡点和需要协调的事项。',
        focusAreas: ['整体状态', '重大风险', '跨部门卡点', '领导协调事项'],
        visibleHighlights: ['首页驾驶舱', '风险总览', '超期待办', '手册余额摘要'],
        hiddenOrSensitiveInfo: ['底层库存流水', '批次明细过载信息', '财务敏感信息'],
        permissionNotice: '移动端只读，不执行审批和库存动作。',
        sortOrder: 1,
        updatedAt: '2034-04-26 09:30'
      },
      {
        roleCode: 'coordinator',
        roleName: '项目负责人',
        departments: ['project', 'sales', 'purchase', 'warehouse', 'production', 'customs', 'finance', 'quality'],
        roleSummary: '关注全链路进度、全部风险、部门待办和资料完整性。',
        summary: '关注全链路进度、全部风险、部门待办和资料完整性。',
        focusAreas: ['主链路进度', '部门待办', '资料完整性', '异常预警'],
        visibleHighlights: ['进度链路', '重点风险', '部门分布', '本周总结'],
        hiddenOrSensitiveInfo: ['不展示财务敏感金额', '不替代正式权限审批'],
        permissionNotice: '移动端只读，用于协调和监控，不修改业务状态。',
        sortOrder: 2,
        updatedAt: '2034-04-26 09:30'
      },
      {
        roleCode: 'sales',
        roleName: '销售',
        departments: ['sales'],
        roleSummary: '关注客户交付、出口发运、销售订单资料和交付风险。',
        summary: '关注客户交付、出口发运、销售订单资料和交付风险。',
        focusAreas: ['客户交付', '出口发运', '销售资料', '交付风险'],
        visibleHighlights: ['出口发运', '资料待补', '销售部门待办', '交付影响事项'],
        hiddenOrSensitiveInfo: ['采购价格', '供应商敏感条款', '财务敏感信息'],
        permissionNotice: '移动端只读，不编辑订单，不确认发运。',
        sortOrder: 3,
        updatedAt: '2034-04-26 09:30'
      },
      {
        roleCode: 'purchase',
        roleName: '采购',
        departments: ['purchase'],
        roleSummary: '关注进口料件、供应商资料、到货状态和入库异常。',
        summary: '关注进口料件、供应商资料、到货状态和入库异常。',
        focusAreas: ['进口料件', '供应商资料', '到货状态', '入库异常'],
        visibleHighlights: ['进口到货', '采购相关待办', '供应资料缺口'],
        hiddenOrSensitiveInfo: ['客户交付敏感信息', '财务敏感信息'],
        permissionNotice: '移动端只读，不修改采购单或供应商资料。',
        sortOrder: 4,
        updatedAt: '2034-04-26 09:30'
      },
      {
        roleCode: 'warehouse_production',
        roleName: '仓储/生产',
        departments: ['warehouse', 'production'],
        roleSummary: '关注入库、外发、返还、生产和成品入库节点。',
        summary: '关注入库、外发、返还、生产和成品入库节点。',
        focusAreas: ['入库', '外发返还', '生产排产', '成品入库'],
        visibleHighlights: ['主链路节点', '生产待办', '外发返还风险', '成品入库准备'],
        hiddenOrSensitiveInfo: ['财务敏感信息', '客户商业条款'],
        permissionNotice: '移动端只读，不执行入库、出库、扫码或库存动作。',
        sortOrder: 5,
        updatedAt: '2034-04-26 09:30'
      },
      {
        roleCode: 'customs_finance',
        roleName: '关务/财务',
        departments: ['customs', 'finance'],
        roleSummary: '关注手册余额、单耗状态、资料完整性和核销风险。',
        summary: '关注手册余额、单耗状态、资料完整性和核销风险。',
        focusAreas: ['手册余额', '单耗状态', '资料完整性', '核销风险'],
        visibleHighlights: ['手册摘要', '资料风险', '关务待办', '出口资料复核'],
        hiddenOrSensitiveInfo: ['非授权部门明细', '不在移动端展示完整财务凭证'],
        permissionNotice: '移动端只读，不修改手册、单耗、报关或财务数据。',
        sortOrder: 6,
        updatedAt: '2034-04-26 09:30'
      },
      {
        roleCode: 'quality',
        roleName: '品质',
        departments: ['quality'],
        roleSummary: '关注批次质量、复核说明、返工状态和质量异常影响。',
        summary: '关注批次质量、复核说明、返工状态和质量异常影响。',
        focusAreas: ['批次质量', '复核说明', '返工状态', '质量异常影响'],
        visibleHighlights: ['品质待办', '品质风险', '成品入库资料缺口'],
        hiddenOrSensitiveInfo: ['采购价格', '财务敏感信息', '非质量相关审批信息'],
        permissionNotice: '移动端只读，不上传文件，不关闭质量风险。',
        sortOrder: 7,
        updatedAt: '2034-04-26 09:30'
      }
    ],
    dataMode: 'mock',
    dataModeLabel: 'Mock',
    dataSource: '本地 Mock 数据',
    prototypeNotice: '当前为小程序原型演示环境，所有数据来自 Mock，仅用于验证移动端页面结构和信息展示方式。',
    permissionNotice: '当前为演示角色，不是真实用户；真实权限将在后续微信登录与系统用户绑定后实现。',
    dataModeNotice: '页面通过 mobileDataService 读取数据，当前不请求真实接口；后续可切换到 API 模式，Mock 模式会保留用于演示、培训和排查。',
    boundaryItems: [
      '不执行库存入库/出库。',
      '不执行扫码。',
      '不审批。',
      '不上传文件。',
      '不关闭风险。',
      '不完成待办。',
      '不修改手册、单耗或报关数据。',
      '不替代网页端、PDA 端和正式业务流程。'
    ],
    permissionItems: [
      '当前为演示角色，不是真实用户。',
      '当前所有页面只读。',
      '当前不接微信登录。',
      '当前未绑定系统用户。',
      '当前不做真实权限控制。',
      '后续真实接入时会按系统角色和字段脱敏控制数据范围。'
    ],
    nextSteps: [
      '微信登录',
      '系统用户绑定',
      '角色权限',
      '字段脱敏',
      'HTTPS 域名',
      '合法请求域名',
      '只读 API 接入',
      '订阅消息或提醒中心'
    ],
    version: '0.8.0-w8-profile-prototype',
    updatedAt: '2034-04-26 09:30'
  },
  meta: {
    dataMode: 'mock',
    source: 'wechat-project-monitor',
    generatedAt: '2034-04-26T10:00:00+09:00',
    timezone: 'Asia/Tokyo',
    version: 'w3-contract-draft'
  }
};
