const http = require("node:http");
const { URL } = require("node:url");
const { prisma } = require("./db");
const { ok, fail, sendJson } = require("./response");
const { handleCustomerApi } = require("./customer-api");
const { handleProjectApi } = require("./project-api");
const { handleManualApi } = require("./manual-api");
const { handleManualDocumentApi } = require("./manual-document-api");
const { handleItemApi } = require("./item-api");
const { handleRouteApi } = require("./route-api");
const { handleConsumptionApi } = require("./consumption-api");
const { handleAttachmentApi } = require("./attachment-api");
const { handleTaskRiskApi } = require("./task-risk-api");
const { handleDictionaryApi } = require("./dictionary-api");
const { handleQrObjectCodeApi } = require("./qr-object-code-api");
const { handlePackageRuleApi } = require("./package-rule-api");
const { handleObjectStateRuleApi } = require("./object-state-rule-api");
const { handleMasterDataApi } = require("./master-data-api");
const { handleSalesOrderApi } = require("./sales-order-api");
const { handleSalesOrderExportRouteApi } = require("./sales-order-export-route-api");
const { handleShippingNodeApi } = require("./shipping-node-api");
const { handleInsuranceRecordApi } = require("./insurance-record-api");
const { handleProjectMaterialApi } = require("./project-material-api");
const { handleProcurementCalculationApi } = require("./procurement-calculation-api");
const { handleImportProcurementApi } = require("./import-procurement-api");
const { handleQualityInspectionApi } = require("./quality-inspection-api");
const { handleQualityInspectionReleaseApi } = require("./quality-inspection-release-api");
const { handleExceptionCaseApi } = require("./exception-case-api");
const { handleSupplierLabelRecordApi } = require("./supplier-label-record-api");
const { handleInternalQrCodeApi } = require("./internal-qr-code-api");
const { handleLabelPrintRecordApi } = require("./label-print-record-api");
const { handleScanEventApi } = require("./scan-event-api");
const { handleScanEventConfirmationApi } = require("./scan-event-confirmation-api");
const { handlePdaWorkRequestApi } = require("./pda-work-request-api");
const { handleInventoryReversalApi } = require("./inventory-reversal-api");
const { handleQrStatusChangeApi } = require("./qr-status-change-api");
const { handleDashboardApi } = require("./dashboard-api");
const { handleDashboardWeeklySummaryApi } = require("./dashboard-weekly-summary-api");
const { handleDashboardExecutiveApi } = require("./dashboard-executive-api");
const { handleBottleneckApi } = require("./bottleneck-api");
const { handleManualOverviewApi } = require("./manual-overview-api");
const { handleManualTimelineApi } = require("./manual-timeline-api");
const { handleMobileApi } = require("./mobile-api");
const { handleMobileAuthApi } = require("./mobile-auth-api");
const { handleAccessControlApi } = require("./access-control-api");
const { handleP1BalanceApi } = require("./p1-balance-api");
const { handleP1ImportApi } = require("./p1-import-api");
const { handleP1InventoryApi } = require("./p1-inventory-api");
const { handleP1OutsourcingApi } = require("./p1-outsourcing-api");
const { handleFactoryHandoffApi } = require("./factory-handoff-api");
const { handleMaterialReviewApi } = require("./production-material-review-api");
const { handleP1ProductionApi } = require("./p1-production-api");
const { handleP1ExportApi } = require("./p1-export-api");
const { handleP1AlertsApi } = require("./p1-alerts-api");
const { handleCustomsPackageApi } = require("./customs-package-api");
const { handleWorkshopApi } = require("./workshop-api");
const { buildHealthData } = require("./health-api");
const { getUserAccessPayload } = require("./access-control-service");
const { safeRecordLoginLog } = require("./audit-log-service");
const {
  USER_ROLES,
  TOKEN_TTL_SECONDS,
  createToken,
  sanitizeUser,
  getAuthenticatedUser,
  ensureRole,
  canLoginToPortfolio,
  canWriteBusiness,
} = require("./auth");

const API_PREFIX = "/api/v1";
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "127.0.0.1";
if (!["127.0.0.1", "localhost", "::1"].includes(HOST)) {
  throw new Error("作品集演示 API 仅允许监听本机回环地址。");
}
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function parsePagination(url) {
  const page = Math.max(Number(url.searchParams.get("page") || 1), 1);
  const rawPageSize = Number(url.searchParams.get("pageSize") || url.searchParams.get("page_size") || DEFAULT_PAGE_SIZE);
  const pageSize = Math.min(Math.max(rawPageSize || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error("请求体不是有效 JSON");
    error.statusCode = 400;
    error.code = "INVALID_JSON";
    throw error;
  }
}

async function handleHealth(res) {
  await prisma.$queryRawUnsafe("SELECT 1 AS ok");
  ok(res, buildHealthData({ database: "ok" }));
}

async function handleLogin(req, res) {
  const body = await readJson(req);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!email || !password) {
    if (email) {
      await safeRecordLoginLog({
        req,
        email,
        result: "失败",
        failureReason: "缺少邮箱或密码",
      });
    }
    return fail(res, 400, "VALIDATION_ERROR", "请填写邮箱和密码");
  }

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user || user.status === "停用") {
    await safeRecordLoginLog({
      req,
      user,
      email,
      result: "失败",
      failureReason: "邮箱不存在或用户已停用",
    });
    return fail(res, 401, "LOGIN_FAILED", "邮箱或密码不正确");
  }

  if (!canLoginToPortfolio(user, password)) {
    await safeRecordLoginLog({
      req,
      user,
      email,
      result: "失败",
      failureReason: "密码不正确",
    });
    return fail(res, 401, "LOGIN_FAILED", "邮箱或密码不正确");
  }

  const token = createToken(user);
  await safeRecordLoginLog({
    req,
    user,
    email,
    result: "成功",
  });
  const access = await getUserAccessPayload(user);
  ok(res, {
    token,
    tokenType: "Bearer",
    expiresInSeconds: TOKEN_TTL_SECONDS,
    user: access.user,
    role: access.role,
    permissions: access.permissions,
    menuKeys: access.menuKeys,
    actionPermissions: access.actionPermissions,
    canWriteBusiness: canWriteBusiness(user),
  }, "登录成功");
}

async function handleMe(req, res) {
  const user = await getAuthenticatedUser(req);
  const access = await getUserAccessPayload(user);
  ok(res, {
    ...access,
    canWriteBusiness: canWriteBusiness(user),
    roles: USER_ROLES,
  });
}

async function handleUsers(req, res, url) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  const { page, pageSize, skip, take } = parsePagination(url);

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      skip,
      take,
    }),
    prisma.user.count(),
  ]);

  ok(res, {
    items: users.map(sanitizeUser),
    page,
    pageSize,
    total,
  });
}

async function handleUserDetail(req, res, id) {
  const currentUser = await getAuthenticatedUser(req);
  ensureRole(currentUser, USER_ROLES);

  const user = await prisma.user.findUnique({
    where: { id },
  });

  if (!user) {
    return fail(res, 404, "NOT_FOUND", "用户不存在");
  }

  ok(res, sanitizeUser(user));
}

async function handleRequest(req, res) {
  if (req.method === "OPTIONS") {
    return sendJson(res, 204, {});
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const path = url.pathname;

  try {
    if (req.method === "GET" && (path === `${API_PREFIX}/health` || path === "/api/health")) {
      return await handleHealth(res);
    }

    if (req.method === "POST" && path === `${API_PREFIX}/auth/login`) {
      return await handleLogin(req, res);
    }

    if (req.method === "GET" && path === `${API_PREFIX}/auth/me`) {
      return await handleMe(req, res);
    }

    const isCalculationPreview = req.method === "POST" && path === `${API_PREFIX}/procurement-calculations/preview`;
    if (req.method !== "GET" && req.method !== "HEAD" && !isCalculationPreview) {
      const user = await getAuthenticatedUser(req);
      if (!canWriteBusiness(user)) {
        return fail(res, 403, "PORTFOLIO_READ_ONLY", "此作品集使用只读演示账号。");
      }
    }

    const handoff = await handleFactoryHandoffApi(req, res, path, url, readJson, API_PREFIX);
    if (handoff !== false) return handoff;
    const materialReview = await handleMaterialReviewApi(req, res, path, url, readJson, API_PREFIX);
    if (materialReview !== false) return materialReview;

    const handledAccessControlApi = await handleAccessControlApi(req, res, path, url, readJson, API_PREFIX);
    if (handledAccessControlApi !== false) {
      return handledAccessControlApi;
    }

    const handledMobileAuthApi = await handleMobileAuthApi(req, res, path, url, readJson, API_PREFIX);
    if (handledMobileAuthApi !== false) {
      return handledMobileAuthApi;
    }

    const handledMobileApi = await handleMobileApi(req, res, path, url, readJson, API_PREFIX);
    if (handledMobileApi !== false) {
      return handledMobileApi;
    }

    if (req.method === "GET" && path === `${API_PREFIX}/users`) {
      return await handleUsers(req, res, url);
    }

    const userDetailMatch = path.match(new RegExp(`^${API_PREFIX}/users/([^/]+)$`));
    if (req.method === "GET" && userDetailMatch) {
      return await handleUserDetail(req, res, userDetailMatch[1]);
    }

    const handledCustomerApi = await handleCustomerApi(req, res, path, url, readJson, API_PREFIX);
    if (handledCustomerApi !== false) {
      return handledCustomerApi;
    }

    const handledProjectApi = await handleProjectApi(req, res, path, url, readJson, API_PREFIX);
    if (handledProjectApi !== false) {
      return handledProjectApi;
    }

    const handledSalesOrderApi = await handleSalesOrderApi(req, res, path, url, readJson, API_PREFIX);
    if (handledSalesOrderApi !== false) {
      return handledSalesOrderApi;
    }

    const handledSalesOrderExportRouteApi = await handleSalesOrderExportRouteApi(req, res, path, url, readJson, API_PREFIX);
    if (handledSalesOrderExportRouteApi !== false) {
      return handledSalesOrderExportRouteApi;
    }

    const handledShippingNodeApi = await handleShippingNodeApi(req, res, path, url, readJson, API_PREFIX);
    if (handledShippingNodeApi !== false) {
      return handledShippingNodeApi;
    }

    const handledInsuranceRecordApi = await handleInsuranceRecordApi(req, res, path, url, readJson, API_PREFIX);
    if (handledInsuranceRecordApi !== false) {
      return handledInsuranceRecordApi;
    }

    const handledProjectMaterialApi = await handleProjectMaterialApi(req, res, path, url, readJson, API_PREFIX);
    if (handledProjectMaterialApi !== false) {
      return handledProjectMaterialApi;
    }

    const handledProcurementCalculationApi = await handleProcurementCalculationApi(req, res, path, url, readJson, API_PREFIX);
    if (handledProcurementCalculationApi !== false) {
      return handledProcurementCalculationApi;
    }

    const handledImportProcurementApi = await handleImportProcurementApi(req, res, path, url, readJson, API_PREFIX);
    if (handledImportProcurementApi !== false) {
      return handledImportProcurementApi;
    }

    const handledQualityInspectionReleaseApi = await handleQualityInspectionReleaseApi(req, res, path, url, readJson, API_PREFIX);
    if (handledQualityInspectionReleaseApi !== false) {
      return handledQualityInspectionReleaseApi;
    }

    const handledQualityInspectionApi = await handleQualityInspectionApi(req, res, path, url, readJson, API_PREFIX);
    if (handledQualityInspectionApi !== false) {
      return handledQualityInspectionApi;
    }

    const handledExceptionCaseApi = await handleExceptionCaseApi(req, res, path, url, readJson, API_PREFIX);
    if (handledExceptionCaseApi !== false) {
      return handledExceptionCaseApi;
    }

    const handledManualApi = await handleManualApi(req, res, path, url, readJson, API_PREFIX);
    if (handledManualApi !== false) {
      return handledManualApi;
    }

    const handledManualDocumentApi = await handleManualDocumentApi(req, res, path, url, readJson, API_PREFIX);
    if (handledManualDocumentApi !== false) {
      return handledManualDocumentApi;
    }

    const handledItemApi = await handleItemApi(req, res, path, url, readJson, API_PREFIX);
    if (handledItemApi !== false) {
      return handledItemApi;
    }

    const handledRouteApi = await handleRouteApi(req, res, path, url, readJson, API_PREFIX);
    if (handledRouteApi !== false) {
      return handledRouteApi;
    }

    const handledConsumptionApi = await handleConsumptionApi(req, res, path, url, readJson, API_PREFIX);
    if (handledConsumptionApi !== false) {
      return handledConsumptionApi;
    }

    const handledAttachmentApi = await handleAttachmentApi(req, res, path, url, readJson, API_PREFIX);
    if (handledAttachmentApi !== false) {
      return handledAttachmentApi;
    }

    const handledTaskRiskApi = await handleTaskRiskApi(req, res, path, url, readJson, API_PREFIX);
    if (handledTaskRiskApi !== false) {
      return handledTaskRiskApi;
    }

    const handledDictionaryApi = await handleDictionaryApi(req, res, path, url, readJson, API_PREFIX);
    if (handledDictionaryApi !== false) {
      return handledDictionaryApi;
    }

    const handledQrObjectCodeApi = await handleQrObjectCodeApi(req, res, path, url, readJson, API_PREFIX);
    if (handledQrObjectCodeApi !== false) {
      return handledQrObjectCodeApi;
    }

    const handledPackageRuleApi = await handlePackageRuleApi(req, res, path, url, readJson, API_PREFIX);
    if (handledPackageRuleApi !== false) {
      return handledPackageRuleApi;
    }

    const handledObjectStateRuleApi = await handleObjectStateRuleApi(req, res, path, url, readJson, API_PREFIX);
    if (handledObjectStateRuleApi !== false) {
      return handledObjectStateRuleApi;
    }

    const handledMasterDataApi = await handleMasterDataApi(req, res, path, url, readJson, API_PREFIX);
    if (handledMasterDataApi !== false) {
      return handledMasterDataApi;
    }

    const handledSupplierLabelRecordApi = await handleSupplierLabelRecordApi(req, res, path, url, readJson, API_PREFIX);
    if (handledSupplierLabelRecordApi !== false) {
      return handledSupplierLabelRecordApi;
    }

    const handledInternalQrCodeApi = await handleInternalQrCodeApi(req, res, path, url, readJson, API_PREFIX);
    if (handledInternalQrCodeApi !== false) {
      return handledInternalQrCodeApi;
    }

    const handledLabelPrintRecordApi = await handleLabelPrintRecordApi(req, res, path, url, readJson, API_PREFIX);
    if (handledLabelPrintRecordApi !== false) {
      return handledLabelPrintRecordApi;
    }

    const handledScanEventApi = await handleScanEventApi(req, res, path, url, readJson, API_PREFIX);
    if (handledScanEventApi !== false) {
      return handledScanEventApi;
    }

    const handledScanEventConfirmationApi = await handleScanEventConfirmationApi(req, res, path, url, readJson, API_PREFIX);
    if (handledScanEventConfirmationApi !== false) {
      return handledScanEventConfirmationApi;
    }

    const handledPdaWorkRequestApi = await handlePdaWorkRequestApi(req, res, path, url, readJson, API_PREFIX);
    if (handledPdaWorkRequestApi !== false) {
      return handledPdaWorkRequestApi;
    }

    const handledInventoryReversalApi = await handleInventoryReversalApi(req, res, path, url, readJson, API_PREFIX);
    if (handledInventoryReversalApi !== false) {
      return handledInventoryReversalApi;
    }

    const handledQrStatusChangeApi = await handleQrStatusChangeApi(req, res, path, url, readJson, API_PREFIX);
    if (handledQrStatusChangeApi !== false) {
      return handledQrStatusChangeApi;
    }

    const handledDashboardApi = await handleDashboardApi(req, res, path, url, readJson, API_PREFIX);
    if (handledDashboardApi !== false) {
      return handledDashboardApi;
    }

    const handledDashboardWeeklySummaryApi = await handleDashboardWeeklySummaryApi(req, res, path, url, readJson, API_PREFIX);
    if (handledDashboardWeeklySummaryApi !== false) {
      return handledDashboardWeeklySummaryApi;
    }

    const handledDashboardExecutiveApi = await handleDashboardExecutiveApi(req, res, path, url, readJson, API_PREFIX);
    if (handledDashboardExecutiveApi !== false) {
      return handledDashboardExecutiveApi;
    }

    const handledBottleneckApi = await handleBottleneckApi(req, res, path, url, readJson, API_PREFIX);
    if (handledBottleneckApi !== false) {
      return handledBottleneckApi;
    }

    const handledManualOverviewApi = await handleManualOverviewApi(req, res, path, url, readJson, API_PREFIX);
    if (handledManualOverviewApi !== false) {
      return handledManualOverviewApi;
    }

    const handledManualTimelineApi = await handleManualTimelineApi(req, res, path, url, readJson, API_PREFIX);
    if (handledManualTimelineApi !== false) {
      return handledManualTimelineApi;
    }

    const handledP1BalanceApi = await handleP1BalanceApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1BalanceApi !== false) {
      return handledP1BalanceApi;
    }

    const handledP1ImportApi = await handleP1ImportApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1ImportApi !== false) {
      return handledP1ImportApi;
    }

    const handledP1InventoryApi = await handleP1InventoryApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1InventoryApi !== false) {
      return handledP1InventoryApi;
    }

    const handledP1OutsourcingApi = await handleP1OutsourcingApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1OutsourcingApi !== false) {
      return handledP1OutsourcingApi;
    }

    const handledP1ProductionApi = await handleP1ProductionApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1ProductionApi !== false) {
      return handledP1ProductionApi;
    }

    const handledP1ExportApi = await handleP1ExportApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1ExportApi !== false) {
      return handledP1ExportApi;
    }

    const handledP1AlertsApi = await handleP1AlertsApi(req, res, path, url, readJson, API_PREFIX);
    if (handledP1AlertsApi !== false) {
      return handledP1AlertsApi;
    }

    const handledCustomsPackageApi = await handleCustomsPackageApi(req, res, path, url, readJson, API_PREFIX);
    if (handledCustomsPackageApi !== false) {
      return handledCustomsPackageApi;
    }

    const handledWorkshopApi = await handleWorkshopApi(req, res, path, url, readJson, API_PREFIX);
    if (handledWorkshopApi !== false) {
      return handledWorkshopApi;
    }

    return fail(res, 404, "NOT_FOUND", "接口不存在");
  } catch (error) {
    return fail(
      res,
      error.statusCode || 500,
      error.code || "INTERNAL_ERROR",
      error.statusCode ? error.message : "服务内部错误",
    );
  }
}

function createPortfolioServer() {
  return http.createServer(handleRequest);
}

if (require.main === module) {
  const server = createPortfolioServer();
  server.listen(PORT, HOST, () => {
    console.log(`本机演示 API 就绪：http://${HOST}:${server.address().port}${API_PREFIX}`);
  });
  function shutdown() {
    server.close(() => prisma.$disconnect().finally(() => process.exit(0)));
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

module.exports = { createPortfolioServer };
