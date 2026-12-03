import { LanguageMenu } from "./i18n/language-menu.mjs";
import { manageBusinessDialogFocus } from "./layout/business-dialog-focus.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { Toaster } from "react-hot-toast";
import {
  clearStoredToken,
  getCurrentUser,
  getStoredToken,
  login,
  setStoredToken,
} from "./api";
import AlertsDashboardPage from "./alerts/AlertsDashboardPage";
import AboutSystemPage from "./branding/AboutSystemPage";
import AboutSystemModal from "./branding/AboutSystemModal";
import BottleneckManagementPage from "./bottlenecks/BottleneckManagementPage";
import {
  SYSTEM_NAME,
  SYSTEM_SUBTITLE,
} from "./branding/branding-utils.mjs";
import AttachmentManagementPage from "./attachments/AttachmentManagementPage";
import ConsumptionManagementPage from "./consumptions/ConsumptionManagementPage";
import CustomsPackagePage from "./customs-package/CustomsPackagePage";
import CustomerManagementPage from "./customers/CustomerManagementPage";
import DashboardPage from "./dashboard/DashboardPage";
import DictionaryManagementPage from "./dictionaries/DictionaryManagementPage";
import ExceptionCaseManagementPage from "./exception-cases/ExceptionCaseManagementPage";
import ExportBatchManagementPage from "./export/ExportBatchManagementPage";
import FlowNavigationPage from "./flow/FlowNavigationPage";
import ImportProcurementManagementPage from "./import-procurements/ImportProcurementManagementPage";
import InsuranceRecordManagementPage from "./insurance-records/InsuranceRecordManagementPage";
import InternalQrCodeManagementPage from "./internal-qr-codes/InternalQrCodeManagementPage";
import InventoryReversalManagementPage from "./inventory-reversals/InventoryReversalManagementPage";
import MaterialManagementPage from "./items/MaterialManagementPage";
import ProductItemManagementPage from "./items/ProductItemManagementPage";
import LabelPrintPage from "./label-printing/LabelPrintPage";
import LabelPrintRecordDetailPage from "./label-print-records/LabelPrintRecordDetailPage";
import LabelPrintRecordListPage from "./label-print-records/LabelPrintRecordListPage";
import ManualDocumentManagementPage from "./manual-documents/ManualDocumentManagementPage";
import ManualOverviewPage from "./manual-overview/ManualOverviewPage";
import ManualTimelinePage from "./manual-timeline/ManualTimelinePage";
import ManualManagementPage from "./manuals/ManualManagementPage";
import MasterDataManagementPage from "./master-data/MasterDataManagementPage";
import GlobalNavigation, {
  useSingleWindowNavigation,
} from "./navigation/GlobalNavigation";
import ImportBatchPage from "./p1/ImportBatchPage";
import InventoryMovementPage from "./p1/InventoryMovementPage";
import ManualBalancePage from "./p1/ManualBalancePage";
import ObjectStateRuleManagementPage from "./object-state-rules/ObjectStateRuleManagementPage";
import OutsourcingManagementPage from "./outsourcing/OutsourcingManagementPage";
import PackageRuleManagementPage from "./package-rules/PackageRuleManagementPage";
import PdaWorkRequestReviewPage from "./pda-work-requests/PdaWorkRequestReviewPage";
import ProcessingRoutePage from "./processing-routes/ProcessingRoutePage";
import ProductionManagementPage from "./production/ProductionManagementPage";
import ProcurementCalculationPage from "./procurement-calculations/ProcurementCalculationPage";
import ProjectMaterialManagementPage from "./project-materials/ProjectMaterialManagementPage";
import ProjectManagementPage from "./projects/ProjectManagementPage";
import QualityInspectionManagementPage from "./quality-inspections/QualityInspectionManagementPage";
import QualityInspectionReleaseManagementPage from "./quality-inspection-releases/QualityInspectionReleaseManagementPage";
import QrObjectCodeManagementPage from "./qr-object-codes/QrObjectCodeManagementPage";
import QrStatusChangeManagementPage from "./qr-status-changes/QrStatusChangeManagementPage";
import RawMaterialRelabelingGuidePage from "./relabeling/RawMaterialRelabelingGuidePage";
import RiskManagementPage from "./work-items/RiskManagementPage";
import ScanConfirmationManagementPage from "./scan-confirmations/ScanConfirmationManagementPage";
import ScanEventManagementPage from "./scan-events/ScanEventManagementPage";
import SalesOrderExportRouteManagementPage from "./sales-order-export-routes/SalesOrderExportRouteManagementPage";
import SalesOrderManagementPage from "./sales-orders/SalesOrderManagementPage";
import ShippingNodeManagementPage from "./shipping-nodes/ShippingNodeManagementPage";
import SupplierLabelRecordManagementPage from "./supplier-label-records/SupplierLabelRecordManagementPage";
import SystemManagementPage from "./system/SystemManagementPage";
import TaskManagementPage from "./work-items/TaskManagementPage";
import WorkshopSimplePage from "./workshop/WorkshopSimplePage";
import {
  getBaseRouteKey,
  getRouteSearchParams,
  getRouteFromHash,
  isKnownRoute,
  menuItems,
  menuSections,
  navigateTo,
  parseLabelPrintRecordDetailId,
} from "./navigation";
import { PermissionProvider } from "./permissions/PermissionContext";
import {
  canViewPage,
  filterMenuByPermissions,
  normalizeAccess,
} from "./permissions/permission-utils.mjs";
import { ChevronRight, CircleHelp, Layers3, LogOut, PanelLeftOpen, UserRound } from "lucide-react";
import "./styles.css";
import "./layout/workspace-chrome.css";

function LoginPage({ onLogin }) {
  const localDemo = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const [email, setEmail] = useState(localDemo ? "viewer@example.test" : "");
  const [password, setPassword] = useState(localDemo ? "portfolio-demo" : "");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const loginResult = await login(email, password);
      setStoredToken(loginResult.token);
      const me = await getCurrentUser(loginResult.token);
      onLogin({ token: loginResult.token, access: me });
    } catch (loginError) {
      setError(loginError.message || "登录失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-shell">
      <LanguageMenu />
      <section className="login-panel" aria-label="登录">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true"><Layers3 size={32} strokeWidth={1.5} /></div>
          <div>
            <h1>{SYSTEM_NAME}</h1>
            <p>{SYSTEM_SUBTITLE}</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            邮箱
            <input
              autoComplete="username"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="viewer@example.test"
            />
          </label>
          <label>
            密码
            <input
              autoComplete="current-password"
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="请输入密码"
            />
          </label>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <button className="primary-button" disabled={submitting} type="submit">
            {submitting ? "登录中" : "登录"}
          </button>
        </form>

        {localDemo && <p className="login-context">本机演示已预填只读账号。</p>}
      </section>
    </main>
  );
}

function PlaceholderPage({ item }) {
  const isPlanning = Boolean(item.adminOnlyPlanning);
  return (
    <section className="placeholder-page">
      <div className="page-heading">
        <p className="eyebrow">{isPlanning ? "后续规划" : "P0 模块"}</p>
        <h2>{item.label}</h2>
      </div>
      <div className="module-surface">
        <div>
          <strong>{isPlanning ? "当前仅供管理员查看路线图" : "待接入"}</strong>
          <p>
            {isPlanning
              ? "该入口尚未进入当前 RC2 smoke 范围，不对普通角色展示，也不会触发业务写入。"
              : `对应接口：${item.api}`}
          </p>
        </div>
      </div>
    </section>
  );
}

function AppFrame({ children }) {
  return (
    <>
      <Toaster position="top-right" toastOptions={{ duration: 2800 }} />
      {children}
    </>
  );
}

function ForbiddenPage() {
  return (
    <section className="placeholder-page forbidden-page">
      <div className="page-heading">
        <p className="eyebrow">权限提示</p>
        <h2>无权限访问</h2>
        <p>当前角色没有访问此页面的权限。</p>
      </div>
      <div className="module-surface">
        <p>本页面未向当前角色开放。请返回已授权菜单继续操作，或联系系统管理员调整角色权限。</p>
        <button className="primary-button" onClick={() => navigateTo("dashboard")} type="button">
          返回我的工作台
        </button>
      </div>
    </section>
  );
}

function AppShell({ access, currentRoute, onLogout }) {
  const normalizedAccess = useMemo(() => normalizeAccess(access), [access]);
  const user = normalizedAccess.user || {};
  const visibleMenuSections = useMemo(() => filterMenuByPermissions(menuSections, normalizedAccess), [normalizedAccess]);
  const visibleMenuItems = useMemo(() => visibleMenuSections.flatMap((section) => section.items), [visibleMenuSections]);
  const currentRouteKey = getBaseRouteKey(currentRoute);
  const linkedManualId = getRouteSearchParams(currentRoute).get("manualId") || "";
  const labelPrintRecordDetailId = parseLabelPrintRecordDetailId(currentRoute);
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutTriggerRef = useRef(null);
  const aboutDialogRef = useRef(null);
  const workspaceRef = useRef(null);
  const contentRef = useRef(null);
  useEffect(() => manageBusinessDialogFocus(contentRef.current), []);
  const currentItem = useMemo(() => {
    return menuItems.find((item) => item.key === currentRouteKey) || visibleMenuItems[0] || menuItems[0];
  }, [currentRouteKey, visibleMenuItems]);
  const canViewCurrentRoute = canViewPage(normalizedAccess, currentRouteKey);
  const navigation = useSingleWindowNavigation({
    currentRouteKey,
    sections: visibleMenuSections,
    workspaceRef,
    contentRef,
    onNavigate: navigateTo,
  });
  const currentPageTitle = canViewCurrentRoute ? currentItem.label : "无权限访问";
  useEffect(() => {
    if (!aboutOpen) return undefined;
    const dialogRoot = aboutDialogRef.current;
    const closeButton = dialogRoot?.querySelector("button");
    const opener = aboutTriggerRef.current;
    closeButton?.focus();
    function handleDialogKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setAboutOpen(false);
      } else if (event.key === "Tab") {
        // The information dialog has one interactive control.
        event.preventDefault();
        closeButton?.focus();
      }
    }
    dialogRoot?.addEventListener("keydown", handleDialogKey);
    return () => {
      dialogRoot?.removeEventListener("keydown", handleDialogKey);
      opener?.focus({ preventScroll: true });
    };
  }, [aboutOpen]);

  return (
    <div className="app-shell global-navigation-shell">
      <GlobalNavigation
        currentRouteKey={canViewCurrentRoute ? currentRouteKey : ""}
        navigation={navigation}
        sections={visibleMenuSections}
      />

      <div className="workspace" ref={workspaceRef}>
        <header className="topbar">
          <div className="topbar-leading">
            <button
              aria-controls="primary-navigation-drawer"
              aria-expanded={navigation.drawerOpen}
              aria-label="打开主菜单"
              className="ghost-button compact mobile-nav-trigger"
              onClick={navigation.openDrawer}
              ref={navigation.triggerRef}
              type="button"
            >
              <PanelLeftOpen aria-hidden="true" size={21} strokeWidth={1.7} />
            </button>
            <div className="workspace-location">
              {canViewCurrentRoute && navigation.currentGroupLabel && (
                <span className="workspace-location-group">
                  {navigation.currentGroupLabel}<ChevronRight aria-hidden="true" size={14} />
                </span>
              )}
              <h1 title={currentPageTitle}>{currentPageTitle}</h1>
            </div>
          </div>
          <div className="user-area">
            <span className="user-chip" title={`${user.name || "当前用户"} · ${normalizedAccess.role?.name || user.role || "未分配角色"}`}>
              <span className="workspace-avatar" aria-hidden="true"><UserRound size={16} strokeWidth={1.7} /></span>
              <span className="workspace-user-copy"><strong>{user.name || "当前用户"}</strong><small>{normalizedAccess.role?.name || user.role || "未分配角色"}</small></span>
            </span>
            <LanguageMenu />
            <button aria-label="关于系统" title="关于系统" className="workspace-tool" onClick={() => setAboutOpen(true)} ref={aboutTriggerRef} type="button">
              <CircleHelp aria-hidden="true" size={18} strokeWidth={1.7} />
            </button>
            <button aria-label="退出" title="退出" className="workspace-tool" onClick={onLogout} type="button">
              <LogOut aria-hidden="true" size={18} strokeWidth={1.7} />
            </button>
          </div>
        </header>
        <main className="content-area" ref={contentRef} tabIndex="-1">
          {!canViewCurrentRoute ? <ForbiddenPage /> : null}
          {canViewCurrentRoute ? (
            <>
          {currentItem.key === "dashboard" ? <DashboardPage view="home" /> : null}
          {currentItem.key === "weekly-summary" ? <DashboardPage view="weekly" /> : null}
          {currentItem.key === "executive-dashboard" ? <DashboardPage view="executive" /> : null}
          {currentItem.key === "customers" ? <CustomerManagementPage /> : null}
          {currentItem.key === "projects" ? <ProjectManagementPage /> : null}
          {currentItem.key === "sales-orders" ? <SalesOrderManagementPage /> : null}
          {currentItem.key === "sales-order-export-routes" ? <SalesOrderExportRouteManagementPage /> : null}
          {currentItem.key === "shipping-nodes" ? <ShippingNodeManagementPage key={currentRoute} initialRouteId={getRouteSearchParams(currentRoute).get("salesOrderExportRouteId") || ""} initialBatchId={getRouteSearchParams(currentRoute).get("exportBatchId") || ""} /> : null}
          {currentItem.key === "insurance-records" ? <InsuranceRecordManagementPage /> : null}
          {currentItem.key === "project-materials" ? <ProjectMaterialManagementPage /> : null}
          {currentItem.key === "procurement-calculations" ? <ProcurementCalculationPage /> : null}
          {currentItem.key === "import-procurements" ? <ImportProcurementManagementPage /> : null}
          {currentItem.key === "manuals" ? <ManualManagementPage /> : null}
          {currentItem.key === "manual-overview" ? <ManualOverviewPage /> : null}
          {currentItem.key === "manual-timeline" ? <ManualTimelinePage key={currentRoute} initialManualId={linkedManualId} /> : null}
          {currentItem.key === "manual-documents" ? <ManualDocumentManagementPage /> : null}
          {currentItem.key === "materials" ? <MaterialManagementPage /> : null}
          {currentItem.key === "product-items" ? <ProductItemManagementPage /> : null}
          {currentItem.key === "route-templates" ? <ProcessingRoutePage /> : null}
          {["suppliers", "carriers", "warehouses", "storage-locations", "batch-codes"].includes(currentItem.key) ? (
            <MasterDataManagementPage routeKey={currentItem.key} />
          ) : null}
          {currentItem.key === "consumptions" && <ConsumptionManagementPage />}
          {currentItem.key === "attachments" ? <AttachmentManagementPage /> : null}
          {currentItem.key === "customs-package" ? <CustomsPackagePage key={currentRoute} initialManualId={linkedManualId} /> : null}
          {currentItem.key === "bottlenecks" ? <BottleneckManagementPage key={currentRoute} initialManualId={linkedManualId} /> : null}
          {currentItem.key === "tasks" ? <TaskManagementPage key={currentRoute} initialTaskId={getRouteSearchParams(currentRoute).get("taskId") || ""} /> : null}
          {currentItem.key === "risks" ? <RiskManagementPage /> : null}
          {currentItem.key === "exception-cases" ? <ExceptionCaseManagementPage /> : null}
          {currentItem.key === "dictionaries" ? <DictionaryManagementPage /> : null}
          {currentItem.key === "qr-object-codes" ? <QrObjectCodeManagementPage /> : null}
          {currentItem.key === "package-rules" ? <PackageRuleManagementPage /> : null}
          {currentItem.key === "object-state-rules" ? <ObjectStateRuleManagementPage /> : null}
          {currentItem.key === "p1-flow-navigation" ? <FlowNavigationPage /> : null}
          {currentItem.key === "p1-raw-material-relabeling" ? <RawMaterialRelabelingGuidePage /> : null}
          {currentItem.key === "p1-supplier-label-records" ? <SupplierLabelRecordManagementPage /> : null}
          {currentItem.key === "p1-internal-qr-codes" ? <InternalQrCodeManagementPage /> : null}
          {currentItem.key === "p1-label-printing" ? <LabelPrintPage /> : null}
          {currentItem.key === "p1-label-print-records" ? (
            labelPrintRecordDetailId ? (
              <LabelPrintRecordDetailPage recordId={labelPrintRecordDetailId} />
            ) : (
              <LabelPrintRecordListPage />
            )
          ) : null}
          {currentItem.key === "p1-scan-events" ? <ScanEventManagementPage /> : null}
          {currentItem.key === "p1-scan-confirmations" ? <ScanConfirmationManagementPage /> : null}
          {currentItem.key === "p1-pda-work-requests" ? <PdaWorkRequestReviewPage /> : null}
          {currentItem.key === "p1-workshop-simple" ? <WorkshopSimplePage /> : null}
          {currentItem.key === "p1-manual-balances" ? <ManualBalancePage /> : null}
          {currentItem.key === "p1-import-batches" ? <ImportBatchPage key={currentRoute} initialBatchId={getRouteSearchParams(currentRoute).get("importBatchId") || ""} /> : null}
          {currentItem.key === "p1-inventory-movements" ? <InventoryMovementPage /> : null}
          {currentItem.key === "p1-inventory-reversals" ? <InventoryReversalManagementPage key={currentRoute} originalMovementId={getRouteSearchParams(currentRoute).get("originalInventoryMovementId") || ""} /> : null}
          {currentItem.key === "p1-qr-status-changes" ? <QrStatusChangeManagementPage /> : null}
          {currentItem.key === "p1-outsourcing-orders" ? <OutsourcingManagementPage key={currentRoute} initialOrderId={getRouteSearchParams(currentRoute).get("outsourcingOrderId") || ""} /> : null}
          {currentItem.key === "p1-production-records" ? <ProductionManagementPage key={currentRoute} initialProductionId={getRouteSearchParams(currentRoute).get("productionId") || ""} /> : null}
          {currentItem.key === "quality-inspections" ? <QualityInspectionManagementPage /> : null}
          {currentItem.key === "quality-inspection-releases" ? <QualityInspectionReleaseManagementPage /> : null}
          {currentItem.key === "p1-export-batches" ? <ExportBatchManagementPage key={currentRoute} initialBatchId={getRouteSearchParams(currentRoute).get("exportBatchId") || ""} /> : null}
          {currentItem.key === "p1-alerts" ? <AlertsDashboardPage /> : null}
          {[
            "system-users",
            "system-roles",
            "system-permissions",
            "audit-login-logs",
            "audit-operation-logs",
            "audit-business-logs",
          ].includes(currentItem.key) ? (
            <SystemManagementPage routeKey={currentItem.key} />
          ) : null}
          {currentItem.key === "about" ? <AboutSystemPage /> : null}
          {![
            "dashboard",
            "weekly-summary",
            "executive-dashboard",
            "customers",
            "projects",
            "sales-orders",
            "sales-order-export-routes",
            "shipping-nodes",
            "insurance-records",
            "project-materials",
            "procurement-calculations",
            "import-procurements",
            "manuals",
            "manual-overview",
            "manual-timeline",
            "manual-documents",
            "materials",
            "product-items",
            "route-templates",
            "suppliers",
            "carriers",
            "warehouses",
            "storage-locations",
            "batch-codes",
            "consumptions",
            "attachments",
            "customs-package",
            "bottlenecks",
            "tasks",
            "risks",
            "exception-cases",
            "dictionaries",
            "qr-object-codes",
            "package-rules",
            "object-state-rules",
            "p1-flow-navigation",
            "p1-raw-material-relabeling",
            "p1-supplier-label-records",
            "p1-internal-qr-codes",
            "p1-label-printing",
            "p1-label-print-records",
            "p1-scan-events",
            "p1-scan-confirmations",
            "p1-pda-work-requests",
            "p1-workshop-simple",
            "p1-manual-balances",
            "p1-import-batches",
            "p1-inventory-movements",
            "p1-inventory-reversals",
            "p1-qr-status-changes",
            "p1-outsourcing-orders",
            "p1-production-records",
            "quality-inspections",
            "quality-inspection-releases",
            "p1-export-batches",
            "p1-alerts",
            "system-users",
            "system-roles",
            "system-permissions",
            "audit-login-logs",
            "audit-operation-logs",
            "audit-business-logs",
            "about",
          ].includes(currentItem.key) ? (
            <PlaceholderPage item={currentItem} />
          ) : null}
            </>
          ) : null}
        </main>
      </div>
      {aboutOpen ? <div ref={aboutDialogRef}><AboutSystemModal onClose={() => setAboutOpen(false)} /></div> : null}
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(getStoredToken());
  const [access, setAccess] = useState(null);
  const [currentRoute, setCurrentRoute] = useState(getRouteFromHash());
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  useEffect(() => {
    function syncRoute() {
      const nextRoute = getRouteFromHash();
      if (!isKnownRoute(nextRoute)) {
        navigateTo("dashboard");
        return;
      }
      setCurrentRoute(nextRoute);
    }

    syncRoute();
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function restoreSession() {
      if (!token) {
        // Keep the requested business route in the address bar while the login form is shown.
        if (getRouteFromHash() === "dashboard") navigateTo("login");
        setLoading(false);
        return;
      }
      try {
        const me = await getCurrentUser(token);
        if (!cancelled) setAccess(me);
      } catch {
        if (!cancelled) {
          clearStoredToken();
          setToken(null);
          setAccess(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (token && access?.user && getBaseRouteKey(currentRoute) === "login") navigateTo("dashboard");
  }, [access, currentRoute, token]);

  function handleLogin(session) {
    setToken(session.token);
    setAccess(session.access);
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    setAccess(null);
    navigateTo("login");
  }

  if (loading) {
    return (
      <AppFrame>
        <div className="boot-screen">正在进入系统</div>
      </AppFrame>
    );
  }

  if (!token || !access?.user) {
    return (
      <AppFrame>
        <LoginPage onLogin={handleLogin} />
      </AppFrame>
    );
  }

  return (
    <AppFrame>
      <PermissionProvider access={access}>
        <AppShell access={access} currentRoute={currentRoute} onLogout={handleLogout} />
      </PermissionProvider>
    </AppFrame>
  );
}
