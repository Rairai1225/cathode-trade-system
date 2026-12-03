const DEFAULT_PROFILE = {
  dataMode: 'mock',
  dataModeLabel: '演示版',
  dataSource: '演示版',
  updatedAt: ''
};

function buildDataState(profile) {
  const currentProfile = {
    ...DEFAULT_PROFILE,
    ...(profile || {})
  };

  return {
    sourceLabel: currentProfile.dataSource || '演示版',
    modeLabel: currentProfile.dataModeLabel || '演示版',
    updatedAt: currentProfile.updatedAt
  };
}

function buildDemoSteps() {
  return [
    {
      id: 'web-overview',
      stepNo: 1,
      platformLabel: '网页端',
      title: '项目与业务总览',
      summary: '查看 NCM-D01 项目、订单、手册和业务记录。',
      leaderFocus: '先了解业务对象和当前进展。',
      implementationStatus: '已实现并可演示',
      truthBoundary: '网页和小程序各用自己的示例订单，同一笔订单暂时不能在两处对照查看。',
      route: '',
      navigationType: null,
      actionLabel: '',
      tone: 'normal'
    },
    {
      id: 'label-record',
      stepNo: 2,
      platformLabel: '标签端',
      title: '原料标签和打印记录',
      summary: '展示 YL 原料标签示例和打印记录。',
      leaderFocus: '说明现场物料身份和打印留痕能力。',
      implementationStatus: '已实现并可演示',
      truthBoundary: '此处展示 YL 原料标签。NCM-D01 成品标签尚未与该演示连接。',
      route: '',
      navigationType: null,
      actionLabel: '',
      tone: 'warning'
    },
    {
      id: 'pda-record',
      stepNo: 3,
      platformLabel: 'PDA',
      title: '现场查询与记录',
      summary: '查看手持机上的扫码记录和作业申请。',
      leaderFocus: '说明现场记录如何回到系统中留痕。',
      implementationStatus: '已实现并可演示',
      truthBoundary: '有登记权限时，可在手持机上保存扫码记录和提交作业申请。扫码记录本身不会增减库存。',
      route: '',
      navigationType: null,
      actionLabel: '',
      tone: 'normal'
    },
    {
      id: 'web-trace',
      stepNo: 4,
      platformLabel: '网页端',
      title: '标签与现场记录追溯',
      summary: '在网页上查看标签、扫码记录和手持机作业申请。',
      leaderFocus: '确认现场事实已有网页端查看入口。',
      implementationStatus: '已实现并可演示',
      truthBoundary: '网页上可以分别查看标签和扫码记录。小程序目前还不能按同一批材料把这些记录放在一起查看。',
      route: '',
      navigationType: null,
      actionLabel: '',
      tone: 'warning'
    },
    {
      id: 'mobile-paths',
      stepNo: 5,
      platformLabel: '小程序',
      title: 'NCM-D01 交付进度',
      summary: '分别查看直接出口和交给境内工厂继续加工的进度。',
      leaderFocus: '先看走到哪、下一步和出口影响。',
      implementationStatus: '已实现但仅独立端模拟',
      truthBoundary: '路径数据来自小程序统一演示场景，尚未对接网页端实时数据。',
      route: '/pages/progress/index',
      navigationType: 'switchTab',
      actionLabel: '查看',
      tone: 'warning'
    },
    {
      id: 'mobile-alerts',
      stepNo: 6,
      platformLabel: '小程序',
      title: '重点提醒',
      summary: '查看当天必须关注的超期、资料和路径卡点。',
      leaderFocus: '只看最需要关注的事项和责任方向。',
      implementationStatus: '已实现但仅独立端模拟',
      truthBoundary: '提醒由统一演示场景派生，不代表主系统已向小程序实时推送。',
      route: '/pages/risks/index',
      navigationType: 'switchTab',
      actionLabel: '查看',
      tone: 'warning'
    },
    {
      id: 'mobile-documents',
      stepNo: 7,
      platformLabel: '小程序',
      title: '出口前资料状态',
      summary: '查看出口、手册、质检和归档资料。',
      leaderFocus: '判断哪类资料待补和谁需要关注。',
      implementationStatus: '已实现但仅独立端模拟',
      truthBoundary: '资料卡展示模拟状态和缺口，不展示真实附件或合同内容。',
      route: '/pages/todos/index',
      navigationType: 'switchTab',
      actionLabel: '查看',
      tone: 'normal'
    },
    {
      id: 'mobile-summary',
      stepNo: 8,
      platformLabel: '小程序',
      title: '领导摘要',
      summary: '回到首页看项目状态、两条路径和今日重点。',
      leaderFocus: '用手机端快速形成当前项目判断。',
      implementationStatus: '已实现但仅独立端模拟',
      truthBoundary: '小程序仅供查看，当前结论来自演示数据，不是实时生产结论。',
      route: '/pages/home/index',
      navigationType: 'switchTab',
      actionLabel: '查看',
      tone: 'normal'
    }
  ];
}

function buildValueCards() {
  return [
    {
      id: 'web',
      title: '网页端',
      summary: '管理项目、订单、手册和业务记录。'
    },
    {
      id: 'label',
      title: '标签端',
      summary: '生成物料身份，并保留打印记录。'
    },
    {
      id: 'pda',
      title: 'PDA',
      summary: '查询物料、保存扫码记录和提交作业申请。'
    },
    {
      id: 'mobile',
      title: '小程序',
      summary: '为领导提供两路径、提醒和资料的只读摘要。'
    }
  ];
}

function buildShowcasePageModel({ profile } = {}) {
  const dataState = buildDataState(profile);

  return {
    header: {
      title: '四端联合演示',
      statusLabel: '演示版',
      summary: '按业务顺序了解网页、标签、手持机和小程序分别能做什么。',
      updatedAt: dataState.updatedAt
    },
    modeNotice: {
      title: '各端怎样配合',
      summary: '小程序可以查看示例。网页和手持机上的操作不会实时出现在这个示例中。',
      tags: ['只读查看', '各端分别演示']
    },
    dataState,
    demoSteps: buildDemoSteps(),
    valueCards: buildValueCards(),
    boundaryNotes: [
      '小程序当前使用统一演示数据，不代表同一对象已实时联动。',
      '目前还不能在四个端按同一个批号查到完整记录。',
      '当前小程序只读，不提供现场或业务状态变更。'
    ]
  };
}

module.exports = {
  buildShowcasePageModel,
  buildDemoSteps,
  buildValueCards
};
