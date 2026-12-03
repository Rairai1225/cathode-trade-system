import RecordDialog from "../components/RecordDialog.jsx";
import "../components/trade-field-disclosure.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import "./route-summary.css";
import PageGuide from "../components/PageGuide";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import InsuranceSummaryPanel from "../insurance-records/InsuranceSummaryPanel";
import { usePermissions } from "../permissions/PermissionContext";
import QualityInspectionReleaseSummaryPanel from "../quality-inspection-releases/QualityInspectionReleaseSummaryPanel";
import { navigateTo } from "../navigation";
import { getShippingNodeSummary } from "../shipping-nodes/shipping-node-api.mjs";
import { formatShippingDate, normalizeShippingSummary } from "../shipping-nodes/shipping-node-utils.mjs";
import {
  ROUTE_RECORD_STATUS_OPTIONS,
  ROUTE_RISK_LEVEL_OPTIONS,
  ROUTE_STATUS_OPTIONS,
  ROUTE_TYPE_OPTIONS,
  SALES_ORDER_EXPORT_ROUTE_DETAIL_BOUNDARY_TEXT,
  SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG,
  createRemainingRouteDraft,
  createSalesOrderExportRouteForm,
  createSalesOrderExportRouteFormFromItem,
  displayRouteValue,
  formatRouteDate,
  formatRouteQuantity,
  getRiskBadgeClass,
  getRouteExecutionSummary,
  getRouteQuantityWarningText,
  getRouteActionPermission,
  getRouteTypeLabel,
  getRouteUnlinkedBatchWarningText,
  getSalesOrderExportRouteDisableConfirmText,
  getSalesOrderExportRouteSaveWarnings,
  mapSalesOrderExportRouteFormToPayload,
  normalizeRouteSummary,
  routeOptionLabel,
  validateSalesOrderExportRouteForm,
} from "./sales-order-export-route-utils.mjs";

const PAGE_SIZE = 10;
const EMPTY_FILTERS = {
  keyword: "",
  salesOrderId: "",
  routeType: "",
  routeStatus: "",
  destinationCountry: "",
  tradeTerm: "",
  plannedExportDateFrom: "",
  plannedExportDateTo: "",
  status: "",
  projectId: "",
  manualId: "",
  productItemId: "",
  buyerEntity: "",
  payerEntity: "",
  consigneeEntity: "",
  domesticReceiver: "",
  domesticProcessor: "",
  finalCustomer: "",
  finalUseFactory: "",
};

function Modal({ children, onClose, title }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} type="button" aria-label="关闭">
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function OptionList({ items = [], label }) {
  return items.map((item) => (
    <option key={item.id || item.value || item} value={item.id || item.value || item}>
      {label ? label(item) : item.label || item}
    </option>
  ));
}

function SelectField({ disabled = false, children, label, onChange, value }) {
  return (
    <label>
      {label}
      <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

function TextField({ disabled = false, label, onChange, placeholder = "", readOnly = false, type = "text", value }) {
  return (
    <label>
      {label}
      <input
        disabled={disabled}
        readOnly={readOnly}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function RouteFacts({ rows, storedValues = false }) {
  return (
    <dl className="route-facts">
      {rows.map(([label, value, size]) => (
        <div key={label} className={size ? `route-fact--${size}` : undefined}>
          <dt>{label}</dt>
          <dd translate={storedValues ? "no" : undefined}>{displayRouteValue(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailSection({ rows, title }) {
  return (
    <section className="route-detail-section" aria-label={title}>
      <h4>{title}</h4>
      <RouteFacts rows={rows} storedValues />
    </section>
  );
}

function routeBalanceText(summary, plannedUnit) {
  const linkedUnit = summary.quantityUnit ?? (summary.linkedQuantityCalculated === 0 ? plannedUnit : null);
  const executedUnit = summary.quantityUnit ?? (summary.executedQuantityCalculated === 0 ? plannedUnit : null);
  const formatted = (value, unit) => value == null ? "数量待核" : formatRouteQuantity(value, unit);
  return {
    linked: formatted(summary.linkedQuantityCalculated, linkedUnit),
    executed: formatted(summary.executedQuantityCalculated, executedUnit),
    remaining: formatted(summary.remainingQuantityCalculated, executedUnit),
  };
}

function RouteIdentity({ route }) {
  return (
    <section className="route-identity" aria-label="基础信息">
      <div className="route-identity-main">
        <span translate="no">{displayRouteValue(route.routeNo)}</span>
        <h4 translate="no">{displayRouteValue(route.routeName)}</h4>
      </div>
      <dl className="route-status-strip">
        <div><dt>路径类型</dt><dd>{route.routeTypeLabel || getRouteTypeLabel(route.routeType)}</dd></div>
        <div><dt>路径状态</dt><dd className="route-state-value">{displayRouteValue(route.routeStatus)}</dd></div>
        <div><dt>启停状态</dt><dd>{displayRouteValue(route.status)}</dd></div>
        <div><dt>风险等级</dt><dd>{route.riskLevel ? <span className={getRiskBadgeClass(route.riskLevel)}>{route.riskLevel}</span> : "未标注"}</dd></div>
      </dl>
    </section>
  );
}

function RouteQuantities({ route }) {
  const summary = getRouteExecutionSummary(route);
  const values = routeBalanceText(summary, route.unit);
  const remainingNeedsReview = summary.remainingQuantityCalculated == null || summary.remainingQuantityCalculated < 0;
  return (
    <section className="route-detail-section" aria-label="数量进度">
      <h4>数量进度</h4>
      <dl className="route-ledger">
        <div><dt>路径计划数量</dt><dd>{formatRouteQuantity(route.plannedQuantity, route.unit)}</dd></div>
        <div><dt>已关联数量</dt><dd>{values.linked}</dd></div>
        <div><dt>已执行数量（已出库）</dt><dd>{values.executed}</dd></div>
        <div className={remainingNeedsReview ? "route-ledger-review" : "route-ledger-balance"}><dt>剩余数量</dt><dd>{values.remaining}</dd></div>
      </dl>
      <RouteFacts rows={[
        ["计划出口日期", formatRouteDate(route.plannedExportDate), "date"],
        ["计划交付日期", formatRouteDate(route.plannedDeliveryDate), "date"],
        ["剩余数量快照", formatRouteQuantity(route.remainingQuantitySnapshot, route.unit)],
        ["单位", route.unit],
      ]} />
    </section>
  );
}

function RouteReference({ code, name }) {
  if (!code && !name) return "—";
  return <>{code && <span className="route-reference-code" translate="no">{code}</span>}{name && <span translate="no">{name}</span>}</>;
}

function LinkedExportBatchesSection({ route }) {
  const batches = Array.isArray(route?.linkedExportBatches) ? route.linkedExportBatches : [];
  const executionSummary = getRouteExecutionSummary(route);
  const quantities = routeBalanceText(executionSummary, route.unit);
  const quantityWarning = getRouteQuantityWarningText(route);
  const unlinkedWarning = getRouteUnlinkedBatchWarningText(route);
  return (
    <div className="info-block">
      <strong>关联出口批次摘要</strong>
      <div className="status-grid">
        <div><span>关联出口批次数</span><strong>{executionSummary.exportBatchCount}</strong></div>
        <div><span>已关联数量</span><strong>{quantities.linked}</strong></div>
        <div><span>已执行数量</span><strong>{quantities.executed}</strong></div>
        <div><span>剩余数量</span><strong>{quantities.remaining}</strong></div>
      </div>
      {quantityWarning ? <div className="inline-warning">{quantityWarning}</div> : null}
      {executionSummary.excludedLineCount > 0 && <p>关联批次中另有 {executionSummary.excludedLineCount} 条明细属于其他产品或订单明细，路径数量仅统计本路径范围。</p>}
      {unlinkedWarning ? <div className="inline-warning">{unlinkedWarning}</div> : null}
      {!batches.length ? (
        <p>暂无关联出口批次。</p>
      ) : (
        <ResponsiveRecordTable
          label="关联出口批次"
          columns={["出口批次号", "出口状态", "报关状态", "单证状态", "计划出口", "实际出口", "出口数量", "目的国", "贸易术语"]}
        >
          {batches.map((batch) => (
            <tr role="row" key={batch.id}>
              <RecordCell label="出口批次号">{displayRouteValue(batch.exportBatchNo)}</RecordCell>
              <RecordCell label="出口状态">{displayRouteValue(batch.exportStatus)}</RecordCell>
              <RecordCell label="报关状态">{displayRouteValue(batch.customsDeclarationStatus)}</RecordCell>
              <RecordCell label="单证状态">{displayRouteValue(batch.documentStatus)}</RecordCell>
              <RecordCell label="计划出口">{formatRouteDate(batch.plannedExportDate)}</RecordCell>
              <RecordCell label="实际出口">{formatRouteDate(batch.actualExportDate)}</RecordCell>
              <RecordCell label="出口数量">{formatRouteQuantity(batch.totalExportQuantity, batch.unit)}</RecordCell>
              <RecordCell label="目的国">{displayRouteValue(batch.destinationCountryOrRegion)}</RecordCell>
              <RecordCell label="贸易术语">{displayRouteValue(batch.tradeTerm)}</RecordCell>
            </tr>
          ))}
        </ResponsiveRecordTable>
      )}
      {route.linkedExportBatchesTruncated ? <p className="field-help">关联出口批次较多，当前仅显示前 20 条。</p> : null}
      <p className="field-help">{executionSummary.quantityBoundaryNote}</p>
    </div>
  );
}

function ShippingNodeSummarySection({ summary, routeId }) {
  const safe = normalizeShippingSummary(summary);
  const next = safe.nextCriticalNodes[0];
  const recent = safe.recentCompletedNodes[0];
  return (
    <div className="info-block">
      <div className="section-heading-row">
        <strong>船务节点摘要</strong>
        <button className="ghost-button compact" type="button" onClick={() => navigateTo(`shipping-nodes?salesOrderExportRouteId=${encodeURIComponent(routeId)}`)}>打开船务节点台账</button>
      </div>
      <div className="status-grid">
        <div><span>船务节点数量</span><strong>{safe.activeCount}</strong></div>
        <div><span>已完成</span><strong>{safe.completedCount}</strong></div>
        <div><span>逾期</span><strong>{safe.overdueCount}</strong></div>
        <div><span>下一关键节点</span><strong>{next ? `${next.nodeName} / ${formatShippingDate(next.plannedAt)}` : "—"}</strong></div>
        <div><span>最近完成节点</span><strong>{recent ? `${recent.nodeName} / ${formatShippingDate(recent.actualAt)}` : "—"}</strong></div>
      </div>
      <p className="field-help">只读摘要；不在出口路径页面确认出库、报关或出口完成。</p>
    </div>
  );
}

function SummaryGroup({ items, title, labelFormatter = displayRouteValue }) {
  const entries = Object.entries(items);
  return (
    <div>
      <h4>{title}</h4>
      {entries.length ? (
        <dl className="route-distribution-values">
          {entries.map(([key, value]) => (
            <div key={key}><dt>{labelFormatter(key)}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      ) : <p>暂无记录</p>}
    </div>
  );
}

function UpcomingRoutes({ title, items }) {
  return (
    <div>
      <h4>{title}</h4>
      {items.length ? (
        <ul>{items.map((item) => (
          <li key={item.id}>
            <b>{item.routeNo}</b>
            <span>{displayRouteValue(item.destinationCountry)}</span>
            <time>{formatRouteDate(item.plannedExportDate)}</time>
          </li>
        ))}</ul>
      ) : <p>当前无符合条件的路径</p>}
    </div>
  );
}

function RouteSummary({ summary, error, retry }) {
  return (
    <section className="module-surface route-summary">
      <h3>路径摘要</h3>
      {error ? <div className="section-error" role="alert">{error} <button className="ghost-button compact" type="button" onClick={retry}>重试摘要</button></div>
        : !summary ? <p role="status">正在加载路径摘要…</p> : <>
          <dl className="route-summary-metrics">
            {[
              ["路径总数", summary.total], ["关联出口批次", summary.linkedExportBatchCount],
              ["已有批次路径", summary.routesWithLinkedBatches], ["未关联批次路径", summary.routesWithoutLinkedBatches],
              ["超计划提示", summary.routesOverPlannedQuantity],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {summary.total > 0 && <>
            <div className="route-distributions">
              <SummaryGroup title="路径状态" items={summary.byRouteStatus} />
              <SummaryGroup title="路径类型" items={summary.byRouteType} labelFormatter={getRouteTypeLabel} />
              <SummaryGroup title="目的国" items={summary.byDestinationCountry} />
              <SummaryGroup title="贸易术语" items={summary.byTradeTerm} />
              <SummaryGroup title="风险摘要" items={summary.riskSummary} />
            </div>
            <div className="route-upcoming">
              <UpcomingRoutes title="临近出口但未关联批次" items={summary.upcomingRoutesWithoutBatch} />
              <UpcomingRoutes title="即将出口路径" items={summary.upcomingExports} />
            </div>
          </>}
        </>}
    </section>
  );
}

function RouteForm({ errors, form, isEditing, lockedFields = [], options, salesOrderItems, setForm, warnings }) {
  function update(field, value) {
    const next = { ...form, [field]: value };
    if (field === "salesOrderId") next.salesOrderItemId = "";
    setForm(next);
  }

  return (
    <div className="form-grid">
      <TextField label="路径编号 *" value={form.routeNo} readOnly={isEditing} onChange={(value) => update("routeNo", value)} placeholder="ROUTE-..." />
      <TextField label="路径名称 *" value={form.routeName} onChange={(value) => update("routeName", value)} placeholder="请输入路径名称" />
      {lockedFields.length ? (
        <p className="form-hint wide-field">已有出口出库记录，原业务关联已锁定。可修改备注；若剩余数量改走其他路径，请另建草稿。</p>
      ) : isEditing ? <div className="form-hint wide-field">路径编号创建后不可修改，编辑时保持原编号。</div> : null}

      <SelectField label="销售订单 *" disabled={lockedFields.includes("salesOrderId")} value={form.salesOrderId} onChange={(value) => update("salesOrderId", value)}>
        <option value="">请选择销售订单</option>
        <OptionList items={options.salesOrders} label={(item) => routeOptionLabel(item, "销售订单")} />
      </SelectField>
      <SelectField label="销售订单明细" disabled={lockedFields.includes("salesOrderItemId")} value={form.salesOrderItemId} onChange={(value) => update("salesOrderItemId", value)}>
        <option value="">不关联明细</option>
        <OptionList
          items={salesOrderItems}
          label={(item) => `${item.productItem?.code || item.productItemId || "成品"} / ${formatRouteQuantity(item.orderQuantity, item.unit)}`}
        />
      </SelectField>
      <SelectField label="项目" disabled={lockedFields.includes("projectId")} value={form.projectId} onChange={(value) => update("projectId", value)}>
        <option value="">不关联项目</option>
        <OptionList items={options.projects} label={(item) => routeOptionLabel(item, "项目")} />
      </SelectField>
      <SelectField label="手册" disabled={lockedFields.includes("manualId")} value={form.manualId} onChange={(value) => update("manualId", value)}>
        <option value="">不关联手册</option>
        <OptionList items={options.manuals} label={(item) => routeOptionLabel(item, "手册")} />
      </SelectField>
      <SelectField label="成品 / 中间品" disabled={lockedFields.includes("productItemId")} value={form.productItemId} onChange={(value) => update("productItemId", value)}>
        <option value="">不关联成品</option>
        <OptionList items={options.productItems} label={(item) => routeOptionLabel(item, "成品")} />
      </SelectField>

      <SelectField label="路径类型 *" disabled={lockedFields.includes("routeType")} value={form.routeType} onChange={(value) => update("routeType", value)}>
        <option value="">请选择路径类型</option>
        <OptionList items={ROUTE_TYPE_OPTIONS} />
      </SelectField>
      <SelectField label="路径状态 *" value={form.routeStatus} onChange={(value) => update("routeStatus", value)}>
        <OptionList items={ROUTE_STATUS_OPTIONS} />
      </SelectField>
      <TextField label="计划数量 *" value={form.plannedQuantity} onChange={(value) => update("plannedQuantity", value)} />
      <TextField label="已执行数量" value={form.executedQuantity} onChange={(value) => update("executedQuantity", value)} />
      <TextField label="剩余数量快照" value={form.remainingQuantitySnapshot} onChange={(value) => update("remainingQuantitySnapshot", value)} />
      <TextField label="单位 *" disabled={lockedFields.includes("unit")} value={form.unit} onChange={(value) => update("unit", value)} />
      <TextField label="计划交付日期" type="date" value={form.plannedDeliveryDate} onChange={(value) => update("plannedDeliveryDate", value)} />
      <TextField label="计划出口日期 *" type="date" value={form.plannedExportDate} onChange={(value) => update("plannedExportDate", value)} />

      <TextField label="销售主体 *" disabled={lockedFields.includes("sellerEntity")} value={form.sellerEntity} onChange={(value) => update("sellerEntity", value)} />
      <TextField label="买方 *" disabled={lockedFields.includes("buyerEntity")} value={form.buyerEntity} onChange={(value) => update("buyerEntity", value)} />
      <TextField label="付款主体" disabled={lockedFields.includes("payerEntity")} value={form.payerEntity} onChange={(value) => update("payerEntity", value)} />
      <TextField label="收货主体" disabled={lockedFields.includes("consigneeEntity")} value={form.consigneeEntity} onChange={(value) => update("consigneeEntity", value)} />
      <TextField label="最终客户" disabled={lockedFields.includes("finalCustomer")} value={form.finalCustomer} onChange={(value) => update("finalCustomer", value)} />
      <TextField label="最终使用工厂" disabled={lockedFields.includes("finalUseFactory")} value={form.finalUseFactory} onChange={(value) => update("finalUseFactory", value)} />
      <TextField label="国内收货主体" disabled={lockedFields.includes("domesticReceiver")} value={form.domesticReceiver} onChange={(value) => update("domesticReceiver", value)} />
      <TextField label="国内加工主体" disabled={lockedFields.includes("domesticProcessor")} value={form.domesticProcessor} onChange={(value) => update("domesticProcessor", value)} />

      <TextField label="目的国 *" disabled={lockedFields.includes("destinationCountry")} value={form.destinationCountry} onChange={(value) => update("destinationCountry", value)} />
      <TextField label="目的港" disabled={lockedFields.includes("destinationPort")} value={form.destinationPort} onChange={(value) => update("destinationPort", value)} />
      <TextField label="最终目的地" disabled={lockedFields.includes("finalDestination")} value={form.finalDestination} onChange={(value) => update("finalDestination", value)} />
      <TextField label="贸易术语 *" disabled={lockedFields.includes("tradeTerm")} value={form.tradeTerm} onChange={(value) => update("tradeTerm", value)} />
      <TextField label="保险责任方" value={form.insuranceResponsibleParty} onChange={(value) => update("insuranceResponsibleParty", value)} />
      <TextField label="物流责任方" value={form.logisticsResponsibleParty} onChange={(value) => update("logisticsResponsibleParty", value)} />

      <label className="wide-field">
        合规说明 *
        <textarea value={form.complianceNote} onChange={(event) => update("complianceNote", event.target.value)} />
      </label>
      <label className="wide-field">
        船务要求
        <textarea value={form.shippingRequirement} onChange={(event) => update("shippingRequirement", event.target.value)} />
      </label>
      <label className="wide-field">
        保险要求
        <textarea value={form.insuranceRequirement} onChange={(event) => update("insuranceRequirement", event.target.value)} />
      </label>
      <label className="wide-field">
        单证要求
        <textarea value={form.documentRequirement} onChange={(event) => update("documentRequirement", event.target.value)} />
      </label>
      <label className="wide-field">
        贸易术语风险说明
        <textarea value={form.incotermRiskNote} onChange={(event) => update("incotermRiskNote", event.target.value)} />
      </label>
      <SelectField label="风险等级" value={form.riskLevel} onChange={(value) => update("riskLevel", value)}>
        <OptionList items={ROUTE_RISK_LEVEL_OPTIONS} />
      </SelectField>
      <label className="wide-field">
        风险说明
        <textarea value={form.riskNote} onChange={(event) => update("riskNote", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>

      <details className="wide-field trade-field-disclosure">
        <summary>高级字段</summary>
        <div className="form-grid">
          <TextField label="通知方" value={form.notifyParty} onChange={(value) => update("notifyParty", value)} />
          <TextField label="经营企业" disabled={lockedFields.includes("operatingEnterprise")} value={form.operatingEnterprise} onChange={(value) => update("operatingEnterprise", value)} />
          <TextField label="加工企业" disabled={lockedFields.includes("processingEnterprise")} value={form.processingEnterprise} onChange={(value) => update("processingEnterprise", value)} />
          <TextField label="报关主体" disabled={lockedFields.includes("customsDeclarationEntity")} value={form.customsDeclarationEntity} onChange={(value) => update("customsDeclarationEntity", value)} />
          <TextField label="起运国家" value={form.originCountry} onChange={(value) => update("originCountry", value)} />
          <TextField label="起运地点" value={form.originPlace} onChange={(value) => update("originPlace", value)} />
          <TextField label="国内交付地点" value={form.domesticDeliveryPlace} onChange={(value) => update("domesticDeliveryPlace", value)} />
          <TextField label="出口港" value={form.exportPort} onChange={(value) => update("exportPort", value)} />
          <TextField label="运输方式" value={form.transportMode} onChange={(value) => update("transportMode", value)} />
          <TextField label="币种摘要" value={form.currency} onChange={(value) => update("currency", value)} />
          <TextField label="价格说明" value={form.pricingNote} onChange={(value) => update("pricingNote", value)} />
          <TextField label="关联出口批次 IDs" value={form.linkedExportBatchIdsJson} onChange={(value) => update("linkedExportBatchIdsJson", value)} />
          <TextField label="船务节点 IDs" value={form.linkedShipmentNodeIdsJson} onChange={(value) => update("linkedShipmentNodeIdsJson", value)} />
          <TextField label="保险记录 IDs" value={form.linkedInsuranceRecordIdsJson} onChange={(value) => update("linkedInsuranceRecordIdsJson", value)} />
          <TextField label="质检报告 IDs" value={form.linkedQualityInspectionIdsJson} onChange={(value) => update("linkedQualityInspectionIdsJson", value)} />
          <TextField label="附件 IDs" value={form.linkedAttachmentIdsJson} onChange={(value) => update("linkedAttachmentIdsJson", value)} />
          <TextField label="异常处置 IDs" value={form.linkedExceptionCaseIdsJson} onChange={(value) => update("linkedExceptionCaseIdsJson", value)} />
          <TextField label="审计包章节" value={form.linkedAuditPackageSection} onChange={(value) => update("linkedAuditPackageSection", value)} />
        </div>
      </details>

      {warnings.length ? (
        <div className="action-boundary-note wide-field">
          <strong>保存前内部复核提示</strong>
          <ul>
            {warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
          <p>以上提示只用于内部复核，不代表法律、税务或海关最终判断。</p>
        </div>
      ) : null}
      {errors.length ? (
        <div className="form-error wide-field">
          {errors.map((error) => <div key={error}>{error}</div>)}
        </div>
      ) : null}
    </div>
  );
}

export async function listSalesOrderExportRoutes(params) {
  return apiRequest(`${SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG.endpoint}${buildQueryString(params)}`);
}

export async function getSalesOrderExportRoute(id) {
  return apiRequest(`${SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG.endpoint}/${id}`);
}

export async function createSalesOrderExportRoute(payload) {
  return apiRequest(SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG.endpoint, { method: "POST", body: payload });
}

export async function updateSalesOrderExportRoute(id, payload) {
  return apiRequest(`${SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG.endpoint}/${id}`, { method: "PATCH", body: payload });
}

export async function disableSalesOrderExportRoute(id) {
  return apiRequest(`${SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG.endpoint}/${id}`, { method: "DELETE" });
}

export async function getSalesOrderExportRouteSummary(params) {
  return apiRequest(`${SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG.endpoint}/summary${buildQueryString(params)}`);
}

export default function SalesOrderExportRouteManagementPage() {
  const { canDo } = usePermissions();
  const [detailOpen, setDetailOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const [listError, setListError] = useState("");
  const [optionError, setOptionError] = useState("");
  const [detailState, setDetailState] = useState(null);
  const summaryRequest = useRef(0);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const optionRequest = useRef(0);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(createSalesOrderExportRouteForm());
  const [formErrors, setFormErrors] = useState([]);
  const [options, setOptions] = useState({ salesOrders: [], projects: [], manuals: [], productItems: [] });
  const [salesOrderItems, setSalesOrderItems] = useState([]);
  const [shipping, setShipping] = useState(null);
  const [shippingAttempt, setShippingAttempt] = useState(0);

  const canCreate = canDo(getRouteActionPermission("create"));
  const canEdit = canDo(getRouteActionPermission("edit"));
  const canDisable = canDo(getRouteActionPermission("disable"));
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const formWarnings = useMemo(() => getSalesOrderExportRouteSaveWarnings(form), [form]);

  async function loadOptions() {
    const request = ++optionRequest.current;
    const sources = [["salesOrders", "sales-orders", "销售订单"], ["projects", "projects", "项目"], ["manuals", "manuals", "手册"], ["productItems", "product-items", "成品"]];
    const results = await Promise.allSettled(sources.map(([, path]) => apiRequest(`/${path}?pageSize=200`)));
    if (request !== optionRequest.current) return;
    const next = {};
    const missing = [];
    results.forEach((result, index) => {
      const [key, , name] = sources[index];
      if (result.status === "fulfilled") next[key] = result.value.items;
      else missing.push(name);
    });
    setOptions((current) => ({ ...current, ...next }));
    setOptionError(missing.length ? `${missing.join("、")}选项加载失败。` : "");
  }

  async function loadSummary() {
    const request = ++summaryRequest.current;
    setSummary(null);
    setSummaryError("");
    try {
      const data = await getSalesOrderExportRouteSummary(filters);
      if (!Number.isInteger(data?.total)) throw new Error("路径摘要数据不完整");
      if (request === summaryRequest.current) setSummary(normalizeRouteSummary(data));
    } catch (failure) {
      if (request === summaryRequest.current) setSummaryError(failure.message || "路径摘要加载失败");
    }
  }

  async function loadList(nextPage = page, preferredId = selected?.id) {
    const request = ++listRequest.current;
    ++detailRequest.current;
    setLoading(true);
    setTotal(null);
    setItems([]);
    setSelected(null);
    setDetailState(null);
    setListError("");
    try {
      const data = await listSalesOrderExportRoutes({ ...filters, page: nextPage, pageSize: PAGE_SIZE });
      if (request !== listRequest.current) return;
      if (!Array.isArray(data?.items) || !Number.isInteger(data.total)) throw new Error("出口路径列表数据不完整");
      const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      if (nextPage > lastPage) return loadList(lastPage, preferredId);
      setItems(data.items);
      setTotal(data.total);
      setPage(nextPage);
      const first = data.items.find((item) => item.id === preferredId) || data.items[0];
      if (first) void selectItem(first, false);
    } catch (failure) {
      if (request === listRequest.current) setListError(failure.message || "出口路径列表加载失败");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    void loadOptions();
    return () => { ++optionRequest.current; };
  }, []);

  useEffect(() => {
    void loadList(1);
    void loadSummary();
    return () => { ++summaryRequest.current; ++listRequest.current; ++detailRequest.current; };
  }, [filters]);

  useEffect(() => {
    let active = true;
    setSalesOrderItems([]);
    if (modalOpen && form.salesOrderId) {
      apiRequest(`/sales-orders/${form.salesOrderId}/items`).then((data) => {
        if (active) setSalesOrderItems(data);
      }).catch((failure) => {
        if (active) setFormErrors([failure.message || "加载销售订单明细失败"]);
      });
    }
    return () => { active = false; };
  }, [modalOpen, form.salesOrderId]);

  useEffect(() => {
    let active = true;
    const id = selected?.id;
    setShipping(null);
    if (id) {
      getShippingNodeSummary({ salesOrderExportRouteId: id }).then((data) => {
        if (active) setShipping({ id, data });
      }).catch((failure) => {
        if (active) setShipping({ id, error: failure.message || "船务节点摘要加载失败" });
      });
    }
    return () => { active = false; };
  }, [selected?.id, shippingAttempt]);

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  async function selectItem(item, open = true) {
    if (open) setDetailOpen(true);
    const request = ++detailRequest.current;
    setSelected(null);
    setDetailState({ item });
    try {
      const detail = await getSalesOrderExportRoute(item.id);
      if (request !== detailRequest.current) return;
      setSelected(detail);
      setDetailState(null);
    } catch (failure) {
      if (request === detailRequest.current) setDetailState({ item, error: failure.message || "加载路径详情失败" });
    }
  }

  const remainingDraft = selected && !detailState && canCreate ? createRemainingRouteDraft(selected) : null;

  function openCreate(draft) {
    setEditing(null);
    setForm(draft || createSalesOrderExportRouteForm());
    setFormErrors([]);
    setSalesOrderItems([]);
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm(createSalesOrderExportRouteFormFromItem(item));
    setFormErrors([]);
    setModalOpen(true);
  }

  async function saveForm(event) {
    event.preventDefault();
    const errors = validateSalesOrderExportRouteForm(form);
    setFormErrors(errors);
    if (errors.length) return;
    try {
      const payload = mapSalesOrderExportRouteFormToPayload(form, editing);
      const saved = editing
        ? await updateSalesOrderExportRoute(editing.id, payload)
        : await createSalesOrderExportRoute(payload);
      setMessage(editing ? "销售订单出口路径已更新" : "销售订单出口路径已创建");
      setModalOpen(false);
      await Promise.all([loadList(page, saved.id), loadSummary()]);
    } catch (saveError) {
      setFormErrors([saveError.message || "保存失败"]);
    }
  }

  async function disableItem(item) {
    if (!window.confirm(getSalesOrderExportRouteDisableConfirmText(item))) return;
    try {
      await disableSalesOrderExportRoute(item.id);
      setMessage("销售订单出口路径已停用");
      await Promise.all([loadList(page), loadSummary()]);
    } catch (disableError) {
      setError(disableError.message || "停用失败");
    }
  }

  const selectedSections = useMemo(() => {
    if (!selected) return [];
    const line = selected.salesOrderItem;
    const lineProduct = line?.productItemId === selected.productItem?.id
      ? selected.productItem
      : options.productItems.find(product => product.id === line?.productItemId);
    return [
      {
        title: "销售订单关联",
        rows: [
          ["销售订单", selected.salesOrder?.orderNo],
          ["手册", selected.manual?.manualNo],
          ["项目", <RouteReference code={selected.project?.code} name={selected.project?.name} />, "wide"],
          ["销售订单明细", line ? <RouteReference code={lineProduct?.code || lineProduct?.name || line.productItemId} name={formatRouteQuantity(line.orderQuantity, line.unit)} /> : "—", "wide"],
          ["成品", <RouteReference code={selected.productItem?.code} name={selected.productItem?.name} />, "wide"],
        ],
      },
      {
        title: "登记补充",
        rows: [
          ["风险标签", selected.riskTagsJson],
          ["备注", selected.remark, "wide"],
        ],
      },
      {
        title: "主体关系",
        rows: [
          ["销售主体", selected.sellerEntity],
          ["买方", selected.buyerEntity],
          ["付款主体", selected.payerEntity],
          ["收货主体", selected.consigneeEntity],
          ["通知方", selected.notifyParty],
          ["最终客户", selected.finalCustomer],
          ["最终使用工厂", selected.finalUseFactory],
          ["国内收货主体", selected.domesticReceiver],
          ["国内加工主体", selected.domesticProcessor],
          ["经营企业", selected.operatingEnterprise],
          ["加工企业", selected.processingEnterprise],
          ["报关主体", selected.customsDeclarationEntity],
        ],
      },
      {
        title: "贸易与物流",
        rows: [
          ["起运国家", selected.originCountry],
          ["起运地点", selected.originPlace],
          ["国内交付地点", selected.domesticDeliveryPlace],
          ["出口港", selected.exportPort],
          ["目的国", selected.destinationCountry],
          ["目的港", selected.destinationPort],
          ["最终目的地", selected.finalDestination],
          ["贸易术语", selected.tradeTerm],
          ["运输方式", selected.transportMode],
          ["物流责任方", selected.logisticsResponsibleParty],
          ["船务要求", selected.shippingRequirement, "wide"],
        ],
      },
      {
        title: "保险与单证",
        rows: [
          ["保险责任方", selected.insuranceResponsibleParty],
          ["保险要求", selected.insuranceRequirement, "wide"],
          ["单证责任方", selected.documentResponsibleParty],
          ["单证要求", selected.documentRequirement, "wide"],
          ["贸易术语风险说明", selected.incotermRiskNote, "wide"],
          ["合规说明", selected.complianceNote, "wide"],
        ],
      },
      {
        title: "后续预留",
        rows: [
          ["关联出口批次 IDs", selected.linkedExportBatchIdsJson],
          ["船务节点 IDs", selected.linkedShipmentNodeIdsJson],
          ["保险记录 IDs", selected.linkedInsuranceRecordIdsJson],
          ["质检报告 IDs", selected.linkedQualityInspectionIdsJson],
          ["附件 IDs", selected.linkedAttachmentIdsJson],
          ["异常处置 IDs", selected.linkedExceptionCaseIdsJson],
          ["审计包章节", selected.linkedAuditPackageSection],
        ],
      },
    ];
  }, [selected, options.productItems]);

  return (
    <section className="page-stack">
      <div className="page-heading">
        <p className="eyebrow">业务主线 / 销售订单出口路径</p>
        <h2>销售订单出口路径</h2>
        <p>按订单核对交付路径、目的地和单证责任。登记路径不会创建出口批次或扣减手册余额。</p>
      </div>

      <PageGuide {...pageGuideContent.salesOrderExportRoutes} title="出口路径的用途与单证责任" />
      {error ? <div className="section-error">{error}</div> : null}
      {message ? <div className="section-success">{message}</div> : null}

      <RouteSummary summary={summary} error={summaryError} retry={loadSummary} />

      <section className="module-surface">
        <div className="section-heading-row">
          <h3>筛选</h3>
          <div className="button-row">
            <button className="ghost-button compact" type="button" aria-haspopup="dialog" onClick={() => setAdvancedOpen(true)}>
              展开高级筛选
            </button>
            {Object.values(filters).some(Boolean) && <button className="ghost-button compact" type="button" onClick={() => setFilters(EMPTY_FILTERS)}>清空筛选</button>}
            <button className="ghost-button compact" onClick={() => { void loadOptions(); void loadList(page); void loadSummary(); }} type="button">刷新</button>
            {canCreate ? (
              <button className="primary-button" onClick={() => openCreate()} type="button">新增出口路径</button>
            ) : null}
          </div>
        </div>
        {optionError && <div role="alert" className="section-error">{optionError} 可点击刷新重试。</div>}
        <div className="filters-grid">
          <TextField label="关键词" value={filters.keyword} onChange={(value) => updateFilter("keyword", value)} placeholder="路径、订单、主体、目的国" />
          <SelectField label="销售订单" value={filters.salesOrderId} onChange={(value) => updateFilter("salesOrderId", value)}>
            <option value="">全部销售订单</option>
            <OptionList items={options.salesOrders} label={(item) => routeOptionLabel(item, "销售订单")} />
          </SelectField>
          <SelectField label="路径类型" value={filters.routeType} onChange={(value) => updateFilter("routeType", value)}>
            <option value="">全部类型</option>
            <OptionList items={ROUTE_TYPE_OPTIONS} />
          </SelectField>
          <SelectField label="路径状态" value={filters.routeStatus} onChange={(value) => updateFilter("routeStatus", value)}>
            <option value="">全部路径状态</option>
            <OptionList items={ROUTE_STATUS_OPTIONS} />
          </SelectField>
          <TextField label="目的国" value={filters.destinationCountry} onChange={(value) => updateFilter("destinationCountry", value)} />
          <TextField label="贸易术语" value={filters.tradeTerm} onChange={(value) => updateFilter("tradeTerm", value)} />
          <TextField label="计划出口起" type="date" value={filters.plannedExportDateFrom} onChange={(value) => updateFilter("plannedExportDateFrom", value)} />
          <TextField label="计划出口止" type="date" value={filters.plannedExportDateTo} onChange={(value) => updateFilter("plannedExportDateTo", value)} />
          <SelectField label="启停状态" value={filters.status} onChange={(value) => updateFilter("status", value)}>
            <option value="">全部启停状态</option>
            <OptionList items={ROUTE_RECORD_STATUS_OPTIONS} />
          </SelectField>
        </div>
        <RecordDialog open={advancedOpen} title="高级筛选" onClose={() => setAdvancedOpen(false)}>
          <div className="filters-grid">
            <SelectField label="项目" value={filters.projectId} onChange={(value) => updateFilter("projectId", value)}>
              <option value="">全部项目</option>
              <OptionList items={options.projects} label={(item) => routeOptionLabel(item, "项目")} />
            </SelectField>
            <SelectField label="手册" value={filters.manualId} onChange={(value) => updateFilter("manualId", value)}>
              <option value="">全部手册</option>
              <OptionList items={options.manuals} label={(item) => routeOptionLabel(item, "手册")} />
            </SelectField>
            <SelectField label="成品" value={filters.productItemId} onChange={(value) => updateFilter("productItemId", value)}>
              <option value="">全部成品</option>
              <OptionList items={options.productItems} label={(item) => routeOptionLabel(item, "成品")} />
            </SelectField>
            <TextField label="买方" value={filters.buyerEntity} onChange={(value) => updateFilter("buyerEntity", value)} />
            <TextField label="付款主体" value={filters.payerEntity} onChange={(value) => updateFilter("payerEntity", value)} />
            <TextField label="收货主体" value={filters.consigneeEntity} onChange={(value) => updateFilter("consigneeEntity", value)} />
            <TextField label="国内收货主体" value={filters.domesticReceiver} onChange={(value) => updateFilter("domesticReceiver", value)} />
            <TextField label="国内加工主体" value={filters.domesticProcessor} onChange={(value) => updateFilter("domesticProcessor", value)} />
            <TextField label="最终客户" value={filters.finalCustomer} onChange={(value) => updateFilter("finalCustomer", value)} />
            <TextField label="最终使用工厂" value={filters.finalUseFactory} onChange={(value) => updateFilter("finalUseFactory", value)} />
          </div>
        </RecordDialog>
      </section>

      <div className="record-list-only">
        <section className="module-surface">
          <div className="section-heading-row">
            <h3>出口路径列表</h3>
            {total != null && <span>{total} 条</span>}
          </div>
          {loading ? <div className="section-state">正在加载销售订单出口路径</div> : null}
          {listError && <div className="section-error" role="alert">{listError} <button type="button" className="ghost-button compact" onClick={() => loadList(page)}>重试列表</button></div>}
          {total === 0 && <div className="section-empty">{Object.values(filters).some(Boolean) ? "没有符合筛选条件的销售订单出口路径。" : "暂无销售订单出口路径。"}</div>}
          {!loading && items.length ? (
            <ResponsiveRecordTable
              label="出口路径列表"
              columns={["路径编号", "销售订单", "计划数量", "剩余", "计划出口日期", "路径状态", "风险", "操作"]}
            >
              {items.map((item) => {
                const quantities = routeBalanceText(getRouteExecutionSummary(item), item.unit);
                return (
                  <tr role="row" className={selected?.id === item.id ? "selected-row" : ""} key={item.id} onClick={event => event.currentTarget.querySelector("[data-record-view]")?.click()}>
                    <RecordCell label="路径编号">{displayRouteValue(item.routeNo)}</RecordCell>
                    <RecordCell label="销售订单">{displayRouteValue(item.salesOrder?.orderNo)}</RecordCell>
                    <RecordCell label="计划数量">{formatRouteQuantity(item.plannedQuantity, item.unit)}</RecordCell>
                    <RecordCell label="剩余">{quantities.remaining}</RecordCell>
                    <RecordCell label="计划出口日期">{formatRouteDate(item.plannedExportDate)}</RecordCell>
                    <RecordCell label="路径状态"><span className="status-badge">{displayRouteValue(item.routeStatus)}</span></RecordCell>
                    <RecordCell label="风险"><span className={getRiskBadgeClass(item.riskLevel)}>{displayRouteValue(item.riskLevel)}</span></RecordCell>
                    <RecordCell actions>
                      <div className="table-actions">
                        <button data-record-view aria-haspopup="dialog" className="ghost-button compact" onClick={(event) => { event.stopPropagation(); selectItem(item); }} type="button">查看</button>
                        {canEdit ? (
                          <button className="ghost-button compact" onClick={(event) => { event.stopPropagation(); openEdit(item); }} type="button">编辑</button>
                        ) : null}
                        {canDisable ? (
                          <button className="danger-button compact" onClick={(event) => { event.stopPropagation(); disableItem(item); }} type="button">停用</button>
                        ) : null}
                      </div>
                    </RecordCell>
                  </tr>
                );
              })}
            </ResponsiveRecordTable>
          ) : null}
          {total > PAGE_SIZE && <div className="pagination-row">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => loadList(page - 1)} type="button">上一页</button>
            <span>第 {page} / {totalPages} 页</span>
            <button className="ghost-button compact" disabled={page >= totalPages} onClick={() => loadList(page + 1)} type="button">下一页</button>
          </div>}
        </section>

        <RecordDialog open={detailOpen} title="路径详情" onClose={() => setDetailOpen(false)}>
          {(detailState || selected) && <aside className="detail-panel route-reading-panel">
            <div className="section-heading-row">
              <h3>路径详情</h3>
              {remainingDraft && <button className="ghost-button compact" type="button" onClick={() => openCreate(remainingDraft)}>为余量另建草稿</button>}
            </div>
            {detailState && (detailState.error
              ? <div role="alert" className="section-error">{detailState.error} <button className="ghost-button compact" type="button" onClick={() => selectItem(detailState.item)}>重试详情</button></div>
              : <p role="status">正在加载路径详情…</p>)}
            {selected ? (
              <>
                <RouteIdentity route={selected} />
                <RouteQuantities route={selected} />
                {selectedSections.map((section) => <DetailSection key={section.title} title={section.title} rows={section.rows} />)}
                <LinkedExportBatchesSection route={selected} />
                {shipping?.id !== selected.id ? <p role="status">正在加载船务节点摘要…</p>
                  : shipping.error ? <div className="section-error" role="alert">船务节点摘要：{shipping.error} <button className="ghost-button compact" type="button" onClick={() => setShippingAttempt((value) => value + 1)}>重试船务摘要</button></div>
                    : <ShippingNodeSummarySection summary={shipping.data} routeId={selected.id} />}
                <QualityInspectionReleaseSummaryPanel contextId={selected.id} contextType="salesOrderExportRoute" />
                <InsuranceSummaryPanel contextId={selected.id} contextType="route" />
                <div className="action-boundary-note">{selected.boundaryNote || SALES_ORDER_EXPORT_ROUTE_DETAIL_BOUNDARY_TEXT}</div>
              </>
            ) : null}
          </aside>}
        </RecordDialog>
      </div>

      {modalOpen ? (
        <Modal title={editing ? "编辑销售订单出口路径" : "新增销售订单出口路径"} onClose={() => setModalOpen(false)}>
          <form className="modal-form" onSubmit={saveForm}>
            <RouteForm
              errors={formErrors}
              form={form}
              isEditing={Boolean(editing)}
              lockedFields={editing?.historyLockedFields}
              options={options}
              salesOrderItems={salesOrderItems}
              setForm={setForm}
              warnings={formWarnings}
            />
            <div className="action-boundary-note">{SALES_ORDER_EXPORT_ROUTE_DETAIL_BOUNDARY_TEXT}</div>
            <div className="modal-actions">
              <button className="ghost-button" onClick={() => setModalOpen(false)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
