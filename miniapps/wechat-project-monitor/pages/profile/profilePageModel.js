function sortRoles(roles) {
  return roles.slice().sort((a, b) => (a.sortOrder || 999) - (b.sortOrder || 999));
}

function findSelectedRole(profile, selectedRoleCode) {
  const roles = sortRoles(profile.roles || []);
  const fallbackCode = profile.currentRole && profile.currentRole.roleCode;
  const targetCode = selectedRoleCode || fallbackCode;

  return roles.find((role) => role.roleCode === targetCode) || roles[0] || {};
}

function normalizeRole(role, currentRoleCode) {
  return {
    ...role,
    isCurrent: role.roleCode === currentRoleCode,
    roleSummary: role.roleSummary || role.summary || '',
    focusAreas: role.focusAreas || [],
    visibleHighlights: role.visibleHighlights || [],
    hiddenOrSensitiveInfo: role.hiddenOrSensitiveInfo || [],
    permissionNotice: role.permissionNotice || '当前为演示角色，不代表真实权限。'
  };
}

function buildAboutPrototype(about) {
  if (!about) {
    return null;
  }

  const notes = about.notes || [];
  const cards = notes.slice(0, 5).map((note, index) => ({
    id: `about-${index + 1}`,
    title: ['用途', '数据', '状态', '正式使用', '设计'][index] || '说明',
    summary: note
  }));

  return {
    ...about,
    notes,
    summary: about.summary || 'Personal Demo 只展示移动端管理思路，数据均为模拟数据。',
    cards
  };
}

function buildProfileSummaryCards(isPersonalDemo) {
  if (!isPersonalDemo) {
    return [
      { id: 'mode', title: '原型演示', summary: '用于查看移动端页面结构。' },
      { id: 'data', title: '只读摘要', summary: '不提供业务写入。' }
    ];
  }

  return [
    { id: 'demo', title: '演示版', summary: '只展示原型效果。' },
    { id: 'mock', title: '模拟数据', summary: '页面固定使用模拟数据。' },
    { id: 'readonly', title: '只读查看', summary: '不提供业务写入。' },
    { id: 'non-formal', title: '非正式系统', summary: '不代表公司正式上线。' },
    { id: 'owner', title: '原型设计', summary: '演示设计者' }
  ];
}

function buildFullBoundary(isPersonalDemo, aboutPrototype) {
  const aboutNotes = (aboutPrototype && aboutPrototype.notes) || [];
  const items = isPersonalDemo
    ? [
        'Personal Demo 使用模拟数据。',
        '当前为非正式系统，不代表公司正式上线。',
        '小程序当前使用统一演示数据，并保持只读。',
        '四端正式关联仍需确认共享 ID、状态字典和聚合接口。',
        '正式使用需由公司统一评估数据安全、权限、部署和归属。',
        '本样例使用虚构项目和只读数据。'
      ]
    : [
        '当前为原型演示，不代表正式微信登录。',
        '演示角色不代表真实权限。',
        '正式使用需完成登录、权限、部署和安全评估。'
      ];

  aboutNotes.forEach((note) => {
    if (!items.includes(note)) {
      items.push(note);
    }
  });

  return {
    title: '查看完整边界说明',
    items
  };
}

function buildProfilePageModel(profileData, selectedRoleCode) {
  const profile = profileData || {};
  const isPersonalDemo = Boolean(profile.personalDemo && profile.personalDemo.enabled);
  const dataMode = profile.dataMode === 'api' ? 'api' : 'mock';
  const selectedRole = normalizeRole(findSelectedRole(profile, selectedRoleCode), selectedRoleCode || '');
  const currentRoleCode = selectedRole.roleCode;
  const roles = sortRoles(profile.roles || []).map((role) => normalizeRole(role, currentRoleCode));
  const currentRole = roles.find((role) => role.roleCode === currentRoleCode) || selectedRole;
  const dataModeOptions = isPersonalDemo
    ? [
        {
          mode: 'mock',
          title: '演示版',
          summary: '已锁定为模拟数据。',
          isCurrent: true
        }
      ]
    : [
        {
          mode: 'mock',
          title: 'Mock / 演示数据',
          summary: '使用本地 Mock 数据，适合演示、培训和断网排查。',
          isCurrent: dataMode === 'mock'
        },
        {
          mode: 'api',
          title: 'API / 主系统数据',
          summary: '仅用于内部联调 7 个移动端只读接口；失败时会显示 Mock 兜底提示。',
          isCurrent: dataMode === 'api'
        }
      ];
  const dataModeUsageNotes = isPersonalDemo
    ? [
        '演示版只使用模拟数据。',
        '不接微信登录，不绑定系统用户。',
        '演示角色只用于查看页面差异，不代表真实权限。',
        '正式使用需由公司统一评估数据安全、权限、部署和归属。'
      ]
    : [
        'API 模式不接微信登录，不绑定系统用户。',
        '真实微信登录未接入，演示角色不代表真实权限。',
        '本地调试凭证仅允许通过本地 storage 临时读取。',
        '真机预览和正式上线前必须配置 HTTPS 和微信合法请求域名。'
      ];

  const aboutPrototype = buildAboutPrototype(profile.personalDemo && profile.personalDemo.about);

  return {
    header: {
      title: isPersonalDemo ? '说明' : '演示状态',
      appName: profile.appName || '进料加工项目移动监控端',
      stageLabel: isPersonalDemo ? '演示版' : profile.stageLabel || '原型 / 内部演示',
      summary:
        isPersonalDemo
          ? '用于展示移动查看和四端协同目标流程。'
          : profile.prototypeNotice ||
            '当前为小程序原型演示环境，所有数据来自 Mock，仅用于验证移动端页面结构和信息展示方式。',
      updatedAt: profile.updatedAt,
      version: profile.version
    },
    currentRole,
    roles,
    dataMode: {
      mode: dataMode,
      modeLabel: isPersonalDemo ? '演示版' : profile.dataModeLabel || (dataMode === 'api' ? 'API' : 'Mock'),
      source: isPersonalDemo ? '模拟数据' : profile.dataSource || (dataMode === 'api' ? 'API / 主系统数据' : 'Mock / 演示数据'),
      notice:
        isPersonalDemo
          ? '演示版固定使用模拟数据。'
          : profile.dataModeNotice ||
        (dataMode === 'api'
          ? '当前 API 模式可读取 7 个移动端只读接口；我的页仍为本地演示状态，不代表正式微信登录。'
          : '当前不请求真实接口，后续可通过 mobileDataService 切换到 API 模式。'),
      options: dataModeOptions,
      usageNotes: dataModeUsageNotes
    },
    profileSummaryCards: buildProfileSummaryCards(isPersonalDemo),
    aboutPrototype,
    fullBoundary: buildFullBoundary(isPersonalDemo, aboutPrototype),
    showcaseEntry: isPersonalDemo
      ? {
          title: '查看四端联合演示',
          summary: '按业务顺序查看各端现有能力和联调边界。',
          route: '/pages/showcase/index',
          actionLabel: '查看'
        }
      : null,
    permissionItems: profile.permissionItems || [],
    boundaryItems: profile.boundaryItems || [],
    nextSteps: profile.nextSteps || [],
    permissionNotice: profile.permissionNotice,
    prototypeNotice: profile.prototypeNotice,
    version: profile.version,
    updatedAt: profile.updatedAt
  };
}

module.exports = {
  buildProfilePageModel,
  findSelectedRole,
  sortRoles
};
