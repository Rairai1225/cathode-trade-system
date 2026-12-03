import { getShipmentCopy, recordedExportDateLabel } from "./shipment-copy.mjs";
import { firstCaseDeliveryView } from "./first-case-display.mjs";
import { LocaleContext } from "../i18n/language-menu.mjs";
import { getRouteTypeLabel } from "../sales-order-export-routes/sales-order-export-route-utils.mjs";
import RecordDialog from "../components/RecordDialog.jsx";
import { LedgerOptionsNotice, useLedgerOptions } from "../options/useLedgerOptions";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import "./export-item-lines.css";
import { apiRequest } from "../api";
import { createExportDetailReader } from "./export-detail-reader.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import ExceptionCaseSummaryPanel from "../exception-cases/ExceptionCaseSummaryPanel";
import InsuranceSummaryPanel from "../insurance-records/InsuranceSummaryPanel";
import { navigateTo } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import { listQualityInspectionReleases } from "../quality-inspection-releases/quality-inspection-release-api.mjs";
import { loadAllQualityInspectionReleases, sortQualityInspectionReleasesForDisplay } from "../quality-inspection-releases/quality-inspection-release-summary-utils.mjs";
import { formatReleaseDate } from "../quality-inspection-releases/quality-inspection-release-form-utils.mjs";
import QualityInspectionReleaseSummaryPanel from "../quality-inspection-releases/QualityInspectionReleaseSummaryPanel";
import { formatQualitySummary, getQualityReleaseWarning } from "../quality-inspections/quality-inspection-utils.mjs";
import { getShippingNodeSummary } from "../shipping-nodes/shipping-node-api.mjs";
import { formatShippingDate, normalizeShippingSummary } from "../shipping-nodes/shipping-node-utils.mjs";
import {
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  applySalesOrderExportRouteSuggestion,
  canDeleteExportItem,
  canEditExportItemKeyFields,
  collectExportInventoryMovements,
  copyExportBatchAsDraft,
  createAbnormalCloseForm,
  createConfirmDeclaredForm,
  createConfirmExportedForm,
  createConfirmOutboundForm,
  createEmptyExportBatchForm,
  createEmptyExportItemForm,
  createUpdateDocumentsForm,
  exportActionHelpText,
  exportActionSuccessText,
  exportBatchHasInventoryMovement,
  exportBatchToForm,
  exportInventoryImpactText,
  exportInventoryEmptyText,
  exportInventoryHelpText,
  exportItemLockDetailText,
  exportItemToForm,
  getExportItemStockLocation,
  exportLockHelpText,
  exportNotesHelpText,
  exportStatusSectionHelpText,
  formatSalesOrderExportRouteOptionLabel,
  formatDate,
  formatDateTime,
  formatQuantity,
  generateNextExportBatchNo,
  getCustomerLabel,
  getActionButtonClassName,
  getActionConfirmText,
  getExportBatchActionPermissions,
  getInventoryLockLabel,
  getManualLabel,
  getProductItemLabel,
  getProjectLabel,
  getStatusClass,
  mapAbnormalCloseFormToPayload,
  mapConfirmDeclaredFormToPayload,
  mapConfirmExportedFormToPayload,
  mapConfirmOutboundFormToPayload,
  mapExportBatchFormToPayload,
  mapExportItemFormToPayload,
  mapUpdateDocumentsFormToPayload,
  TEMPLATE_DRAFT_NOTICE,
  validateAbnormalCloseForm,
  validateConfirmDeclaredForm,
  validateConfirmExportedForm,
  validateConfirmOutboundForm,
  validateExportBatchForm,
  validateExportItemForm,
  validateUpdateDocumentsForm,
} from "./export-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function OptionList({ options }) {
  return options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));
}

function OutboundQualityReview({ batch }) {
  const { canViewPage } = usePermissions();
  const allowed = canViewPage("quality-inspection-releases");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    async function readReleasePage(params) {
      const response = await listQualityInspectionReleases(params);
      if (!Array.isArray(response?.items) || !Number.isSafeInteger(response.total) || response.total < 0 ||
          response.items.some((row) => row.exportBatchId !== batch.id)) throw new Error("批次放行记录待核对");
      return response;
    }
    loadAllQualityInspectionReleases(readReleasePage, { exportBatchId: batch.id, status: "启用" })
      .then((payload) => {
        if (active) setResult({ records: sortQualityInspectionReleasesForDisplay(payload.items), complete: payload.complete });
      })
      .catch(() => { if (active) setResult({ records: [], complete: false }); });
    return () => { active = false; };
  }, [allowed, attempt, batch.id]);

  function reload() {
    setResult(null);
    setAttempt((value) => value + 1);
  }

  return <section className="quality-release-summary-panel" aria-label="出库前质量核对">
    <div className="section-heading-row">
      <div><h4>出库前质量核对</h4><span>{batch.exportBatchNo}</span></div>
      {allowed && <button type="button" className="ghost-button compact" onClick={reload}>重新读取放行记录</button>}
    </div>
    {!allowed ? <p className="inline-warning" role="status">当前角色无权查看质量放行记录，请联系质量责任岗核对。</p>
      : !result ? <p role="status">正在读取本批放行记录，当前状态待核。</p>
      : <>
        {!result.complete && <p className="inline-warning" role="alert">放行状态待核。记录未完整读取，可重试或联系质量责任岗。</p>}
        {result.complete && result.records.length === 0 && <p className="inline-warning" role="status">本批暂无质量放行记录，放行状态待核。</p>}
        {result.records.map((record) => {
          const revoked = record.isRevoked || record.releaseStatus === "已撤销";
          const decision = revoked ? "已撤销" : record.releaseStatus === "已决定" ? record.releaseDecision || "决定待核" : record.releaseStatus || "状态待核";
          const validity = record.validFrom || record.validUntil
            ? `${formatReleaseDate(record.validFrom)} 至 ${formatReleaseDate(record.validUntil)}` : "未登记";
          return <div className="quality-release-current-record" key={record.id}>
            <div className="section-heading-row"><strong>{record.releaseNo}</strong><span className={decision === "已放行" ? "status-badge" : "inline-warning"}>{decision}</span></div>
            <div className="quality-release-summary-record-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(14rem, 100%), 1fr))" }}>
              <div><span>责任岗</span><strong>{record.qualityResponsibleDepartment || "待核"}{record.responsibleUser?.name ? ` · ${record.responsibleUser.name}` : ""}</strong></div>
              <div><span>有效期</span><strong>{validity}</strong></div>
            </div>
            {record.isExpired && <p className="inline-warning">有效期已过，请联系责任岗。</p>}
            {record.validFrom && new Date(record.validFrom).getTime() > Date.now() && <p className="inline-warning">尚未到有效期。</p>}
            {revoked ? <p className="inline-warning">原决定已撤销。撤销原因：{record.revocationReason || "待核"}。</p> :
              record.releaseDecision === "有条件放行" && <p className="inline-warning">放行条件：{record.conditionalRequirements || "未登记，请联系质量责任岗"}。</p>}
          </div>;
        })}
      </>}
  </section>;
}

function Modal({ title, children, onClose }) {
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

function ManualSelect({ disabled = false, manuals, value, onChange, placeholder = "请选择手册" }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {manuals.map((manual) => (
        <option key={manual.id} value={manual.id}>
          {getManualLabel(manual)}
        </option>
      ))}
    </select>
  );
}

function ProjectSelect({ disabled = false, projects, value, onChange, placeholder = "不关联项目" }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {projects.map((project) => (
        <option key={project.id} value={project.id}>
          {getProjectLabel(project)}
        </option>
      ))}
    </select>
  );
}

function CustomerSelect({ disabled = false, customers, value, onChange, placeholder = "不关联客户" }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {customers.map((customer) => (
        <option key={customer.id} value={customer.id}>
          {getCustomerLabel(customer)}
        </option>
      ))}
    </select>
  );
}

function SalesOrderSelect({ disabled = false, salesOrders, value, onChange, placeholder = "不关联销售订单" }) {
  return (
    <select disabled={disabled} value={value || ""} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {salesOrders.map((order) => (
        <option key={order.id} value={order.id}>
          {[order.orderNo, order.customer?.name, order.manual?.manualNo, order.orderStatus].filter(Boolean).join(" / ")}
        </option>
      ))}
    </select>
  );
}

function SalesOrderExportRouteSelect({ disabled = false, routes, salesOrderId, value, onChange, placeholder = "不关联出口路径" }) {
  const filteredRoutes = salesOrderId ? routes.filter((route) => route.salesOrderId === salesOrderId) : routes;
  return (
    <select disabled={disabled} value={value || ""} onChange={(event) => onChange(event.target.value)}>
      <option value="">{salesOrderId && !filteredRoutes.length ? "该销售订单暂无启用出口路径" : placeholder}</option>
      {filteredRoutes.map((route) => (
        <option key={route.id} value={route.id}>
          {formatSalesOrderExportRouteOptionLabel(route)}
        </option>
      ))}
    </select>
  );
}

function ProductItemSelect({ disabled = false, productItems, value, onChange, placeholder = "请选择出口产品" }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {productItems.map((productItem) => (
        <option key={productItem.id} value={productItem.id}>
          {getProductItemLabel(productItem)}
          {productItem.isExportFinishedProduct ? " / 最终出口成品" : ""}
        </option>
      ))}
    </select>
  );
}

function SalesOrderItemSelect({ disabled = false, items, value, onChange, placeholder = "不关联销售订单明细" }) {
  return (
    <select disabled={disabled} value={value || ""} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {[item.productItem?.name, item.orderQuantity ? `订单 ${formatQuantity(item.orderQuantity)} ${item.unit}` : "", item.itemStatus].filter(Boolean).join(" / ")}
        </option>
      ))}
    </select>
  );
}

function SummaryCard({ label, value }) {
  return (
    <div className="p1-summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ExportBatchForm({
  customers,
  customsDeclarationStatusOptions,
  documentStatusOptions,
  errors,
  exportStatusOptions,
  form,
  locked = false,
  manuals,
  onGenerateNo,
  projects,
  salesOrderExportRoutes = [],
  salesOrders,
  setForm,
  tradeTermOptions,
  transportModeOptions,
}) {
  const formRoute = salesOrderExportRoutes.find((route) => route.id === form.salesOrderExportRouteId);
  const formKind = {
    transfer_delivery: "domestic",
    domestic_transfer_then_export: "domestic",
    direct_export: "direct",
  }[formRoute?.routeType];
  const domestic = formKind === "domestic";
  const copy = getShipmentCopy(formKind);
  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "salesOrderId") {
      const order = salesOrders.find((candidate) => candidate.id === value);
      nextForm.salesOrderNoSnapshot = order?.orderNo || "";
      nextForm.salesOrderExportRouteId = "";
      nextForm.salesOrderExportRouteNoSnapshot = "";
      if (order) {
        if (!nextForm.customerId) nextForm.customerId = order.customerId || "";
        if (!nextForm.projectId) nextForm.projectId = order.projectId || "";
        if (!nextForm.manualId) nextForm.manualId = order.manualId || "";
        if (!nextForm.buyerName) nextForm.buyerName = order.buyerName || "";
        if (!nextForm.destinationCountryOrRegion) nextForm.destinationCountryOrRegion = order.destinationCountryOrRegion || "";
        if (!nextForm.tradeTerm) nextForm.tradeTerm = order.tradeTerm || order.deliveryMode || "";
      }
    }
    if (field === "salesOrderExportRouteId") {
      const route = salesOrderExportRoutes.find((candidate) => candidate.id === value);
      setForm(applySalesOrderExportRouteSuggestion(nextForm, route));
      return;
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      <label>
        出货批次号
        <div className="inline-input-action">
          <input
            disabled={locked}
            placeholder="例如 EXP-202606-001"
            value={form.exportBatchNo}
            onChange={(event) => update("exportBatchNo", event.target.value)}
          />
          <button className="ghost-button compact" disabled={locked} onClick={onGenerateNo} type="button">
            自动生成
          </button>
        </div>
      </label>
      <label>
        所属手册
        <ManualSelect disabled={locked} manuals={manuals} value={form.manualId} onChange={(value) => update("manualId", value)} />
      </label>
      <label>
        关联项目
        <ProjectSelect disabled={locked} projects={projects} value={form.projectId} onChange={(value) => update("projectId", value)} />
      </label>
      <label>
        关联客户
        <CustomerSelect disabled={locked} customers={customers} value={form.customerId} onChange={(value) => update("customerId", value)} />
      </label>
      <label>
        来源销售订单
        <SalesOrderSelect disabled={locked} salesOrders={salesOrders} value={form.salesOrderId} onChange={(value) => update("salesOrderId", value)} />
      </label>
      <label>
        订单交付路线
        <SalesOrderExportRouteSelect
          disabled={locked}
          routes={salesOrderExportRoutes}
          salesOrderId={form.salesOrderId}
          value={form.salesOrderExportRouteId}
          onChange={(value) => update("salesOrderExportRouteId", value)}
        />
      </label>
      <div className="field-help wide-field">
        选择路线后，可从这批货查到对应的订单。确认出库时才会扣减库存。
      </div>
      <label>
        买方名称
        <input value={form.buyerName} onChange={(event) => update("buyerName", event.target.value)} />
      </label>
      <label>
        {copy.destination}
        <input value={form.destinationCountryOrRegion} onChange={(event) => update("destinationCountryOrRegion", event.target.value)} />
      </label>
      <label>
        贸易术语
        <select value={form.tradeTerm} onChange={(event) => update("tradeTerm", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={tradeTermOptions} />
        </select>
      </label>
      <label>
        台账登记状态
        <select disabled={locked} value={form.exportStatus} onChange={(event) => update("exportStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={domestic ? exportStatusOptions.filter((option) => option.value !== "已出口" || form.exportStatus === "已出口") : exportStatusOptions} />
        </select>
      </label>
      <label>
        报关状态
        <select value={form.customsDeclarationStatus} onChange={(event) => update("customsDeclarationStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={customsDeclarationStatusOptions} />
        </select>
      </label>
      <label>
        {copy.documents}
        <select value={form.documentStatus} onChange={(event) => update("documentStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={documentStatusOptions} />
        </select>
      </label>
      <label>
        计划出货日期
        <input type="date" value={form.plannedExportDate} onChange={(event) => update("plannedExportDate", event.target.value)} />
      </label>
      {(!domestic || form.actualExportDate) && <label>
        {domestic ? "原单登记的出口日期" : "实际出口日期"}
        <input type="date" value={form.actualExportDate} onChange={(event) => update("actualExportDate", event.target.value)} />
      </label>}
      <label>
        成品出库日期
        <input disabled={locked} type="date" value={form.outboundDate} onChange={(event) => update("outboundDate", event.target.value)} />
      </label>
      <label>
        报关单号
        <input value={form.declarationNo} onChange={(event) => update("declarationNo", event.target.value)} />
      </label>
      <label>
        运输方式
        <select value={form.transportMode} onChange={(event) => update("transportMode", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={transportModeOptions} />
        </select>
      </label>
      <label>
        {copy.logistics}
        <input value={form.logisticsNo} onChange={(event) => update("logisticsNo", event.target.value)} />
      </label>
      <label>
        出库库存地点
        <input disabled={locked} value={form.stockLocation} onChange={(event) => update("stockLocation", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      <div className="field-help wide-field">{copy.documentHelp}</div>
      {locked ? <div className="field-help wide-field">该出口批次已生成库存流水，批次号、手册、出库日期和出库状态等关键字段不可修改。</div> : null}
      {errors.length ? (
        <div className="form-error wide-field">
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ExportItemForm({ errors, form, item, productItems, salesOrderItems, setForm }) {
  const locked = Boolean(item?.inventoryMovementId);
  const canEditKeys = canEditExportItemKeyFields(item);
  const location = getExportItemStockLocation(item);
  const selectedProduct = productItems.find((product) => product.id === form.productItemId);

  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "productItemId") {
      const product = productItems.find((candidate) => candidate.id === value);
      if (product?.unit) nextForm.unit = product.unit;
      if (!nextForm.stockLocation) nextForm.stockLocation = "运营工厂成品仓";
    }
    if (field === "salesOrderItemId") {
      const orderItem = salesOrderItems.find((candidate) => candidate.id === value);
      if (orderItem) {
        nextForm.salesOrderItemProductSnapshot = orderItem.productItem?.name || "";
        if (!nextForm.productItemId) nextForm.productItemId = orderItem.productItemId || "";
        if (!nextForm.unit) nextForm.unit = orderItem.unit || "kg";
        if (!nextForm.exportQuantity) nextForm.exportQuantity = orderItem.remainingQuantity || orderItem.orderQuantity || "";
      } else {
        nextForm.salesOrderItemProductSnapshot = "";
      }
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      <label>
        来源销售订单明细
        <SalesOrderItemSelect
          disabled={!canEditKeys}
          items={salesOrderItems}
          value={form.salesOrderItemId}
          onChange={(value) => update("salesOrderItemId", value)}
        />
      </label>
      <label>
        出口产品
        <ProductItemSelect
          disabled={!canEditKeys}
          productItems={productItems}
          value={form.productItemId}
          onChange={(value) => update("productItemId", value)}
        />
      </label>
      <label>
        出口数量
        <input disabled={!canEditKeys} type="number" min="0" step="0.000001" value={form.exportQuantity} onChange={(event) => update("exportQuantity", event.target.value)} />
      </label>
      {selectedProduct ? (
        <div className="field-help wide-field">
          已带出出口产品信息：{[selectedProduct.name, selectedProduct.hsCode, selectedProduct.itemType || selectedProduct.productType]
            .filter(Boolean)
            .join(" / ") || "暂无扩展信息"}
          {selectedProduct.isFinalExportProduct === false ? "。该产品未标记为最终出口成品，请复核。" : ""}
          {!selectedProduct.hsCode ? "。最终出口成品缺少 HS 编码，请补充后再用于出口追溯。" : ""}
        </div>
      ) : null}
      <label>
        单位
        <input disabled={!canEditKeys} value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        出库库存地点
        <input aria-label="出库库存地点" aria-describedby={locked && location.fromMovement ? "export-line-location-source" : undefined}
          disabled={!canEditKeys} value={locked ? location.value : form.stockLocation} onChange={(event) => update("stockLocation", event.target.value)} />
        {locked && location.fromMovement && <small id="export-line-location-source">取自库存流水</small>}
      </label>
      <label>
        毛重
        <input type="number" min="0" step="0.000001" value={form.grossWeight} onChange={(event) => update("grossWeight", event.target.value)} />
      </label>
      <label>
        净重
        <input type="number" min="0" step="0.000001" value={form.netWeight} onChange={(event) => update("netWeight", event.target.value)} />
      </label>
      <label>
        包装数量
        <input type="number" min="0" step="1" value={form.packageCount} onChange={(event) => update("packageCount", event.target.value)} />
      </label>
      <label>
        包装方式
        <input value={form.packageType} onChange={(event) => update("packageType", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea aria-label="备注" value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      <div className="field-help wide-field">出口产品建议选择标记为“最终出口成品”的成品/中间品。</div>
      {locked ? <div className="field-help wide-field">{exportItemLockDetailText}</div> : null}
      {errors.length ? (
        <div className="form-error wide-field">
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ExportBatchTable({ actionPermissions, batches, loading, onCopy, onDelete, onEdit, onSelect, selectedId }) {
  const locale = useContext(LocaleContext);
  if (loading) return <div className="section-empty">正在加载出口批次...</div>;
  if (!batches.length) return <div className="section-empty">暂无数据</div>;

  return (
    <ResponsiveRecordTable
      label="出货批次列表"
      columns={["出货批次号", "买方", "订单交付路线", "交付目的地", "台账登记状态", "实际出库日期", "操作"]}
    >
      {batches.map((batch) => {
        const view = firstCaseDeliveryView(batch, locale);
        return (
          <tr role="row" className={selectedId === batch.id ? "selected-row" : ""} key={batch.id}>
            <RecordCell label="出货批次号">{batch.exportBatchNo}</RecordCell>
            <RecordCell label="买方">{display(view.buyerName)}</RecordCell>
            <RecordCell label="订单交付路线">{display(batch.salesOrderExportRoute?.routeNo || batch.salesOrderExportRouteNoSnapshot)}</RecordCell>
            <RecordCell label={getShipmentCopy(batch.shipmentKind).destination}>{display(view.destinationCountryOrRegion)}</RecordCell>
            <RecordCell label="台账登记状态"><span className={getStatusClass(batch.exportStatus)}>{batch.exportStatus}</span></RecordCell>
            <RecordCell label="实际出库日期">{formatDate(batch.outboundDate)}</RecordCell>
            <RecordCell actions>
              <div className="table-actions">
                <button aria-haspopup="dialog" className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(batch)} type="button">详情</button>
                {actionPermissions.editRecord ? (
                  <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(batch)} type="button">编辑</button>
                ) : null}
                {actionPermissions.copyPreviousBatch ? (
                  <button className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(batch)} type="button">复制</button>
                ) : null}
                {actionPermissions.disableRecord ? (
                  <button className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(batch)} type="button">停用</button>
                ) : null}
              </div>
            </RecordCell>
          </tr>
        );
      })}
    </ResponsiveRecordTable>
  );
}

function RecordedExportDate({ batch }) {
  const label = recordedExportDateLabel(batch);
  return label && <div><span>{label}</span><strong>{formatDate(batch.actualExportDate)}</strong></div>;
}

function DetailGrid({ batch, copy }) {
  return (
    <div className="detail-grid">
      <div><span>出货批次号</span><strong>{batch.exportBatchNo}</strong></div>
      <div><span>交付方式</span><strong>{copy.label}</strong></div>
      <div><span>所属手册</span><strong>{getManualLabel(batch.manual)}</strong></div>
      <div><span>关联项目</span><strong>{getProjectLabel(batch.project)}</strong></div>
      <div><span>关联客户</span><strong>{getCustomerLabel(batch.customer)}</strong></div>
      <div><span>来源销售订单</span><strong>{display(batch.salesOrder?.orderNo || batch.salesOrderNoSnapshot)}</strong></div>
      <div><span>订单交付路线</span><strong>{display(batch.salesOrderExportRoute?.routeNo || batch.salesOrderExportRouteNoSnapshot)}</strong></div>
      <div><span>买方名称</span><strong>{display(batch.buyerName)}</strong></div>
      <div><span>{copy.destination}</span><strong>{display(batch.destinationCountryOrRegion)}</strong></div>
      <div><span>贸易术语</span><strong>{display(batch.tradeTerm)}</strong></div>
      <div><span>台账登记状态</span><strong className={getStatusClass(batch.exportStatus)}>{batch.exportStatus}</strong></div>
      <div><span>报关状态</span><strong className={getStatusClass(batch.customsDeclarationStatus)}>{batch.customsDeclarationStatus}</strong></div>
      <div><span>{copy.documents}</span><strong className={getStatusClass(batch.documentStatus)}>{batch.documentStatus}</strong></div>
      <div><span>计划出货日期</span><strong>{formatDate(batch.plannedExportDate)}</strong></div>
      <RecordedExportDate batch={batch} />
      <div><span>成品出库日期</span><strong>{formatDate(batch.outboundDate)}</strong></div>
      <div><span>报关单号</span><strong>{display(batch.declarationNo)}</strong></div>
      <div><span>运输方式</span><strong>{display(batch.transportMode)}</strong></div>
      <div><span>{copy.logistics}</span><strong>{display(batch.logisticsNo)}</strong></div>
      <div><span>出库库存地点</span><strong>{display(batch.stockLocation)}</strong></div>
      <div><span>关务确认人/时间</span><strong>{display(batch.customsConfirmedBy?.name)} / {formatDateTime(batch.customsConfirmedAt)}</strong></div>
      <div><span>备注</span><strong>{display(batch.remark)}</strong></div>
    </div>
  );
}

function SalesOrderExportRouteSection({ batch, copy }) {
  const route = batch.salesOrderExportRoute;
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div>
          <h3>订单交付路线</h3>
          <p>可在这里核对订单指定的交付路线。</p>
        </div>
      </div>
      {!route ? (
        <div className="section-empty">这批货尚未关联订单交付路线。</div>
      ) : (
        <div className="detail-grid">
          <div><span>路径编号</span><strong>{display(route.routeNo)}</strong></div>
          <div><span>路径名称</span><strong>{display(route.routeName)}</strong></div>
          <div><span>路径类型</span><strong>{getRouteTypeLabel(route.routeType)}</strong></div>
          <div><span>路径状态</span><strong>{display(route.routeStatus)}</strong></div>
          <div><span>{copy.routeDestination}</span><strong>{display(route.destinationCountry)}</strong></div>
          <div><span>贸易术语</span><strong>{display(route.tradeTerm)}</strong></div>
          <div><span>计划数量</span><strong>{formatQuantity(route.plannedQuantity)} {route.unit || ""}</strong></div>
          <div><span>已执行快照</span><strong>{formatQuantity(route.executedQuantity)} {route.unit || ""}</strong></div>
          <div><span>剩余快照</span><strong>{formatQuantity(route.remainingQuantitySnapshot)} {route.unit || ""}</strong></div>
        </div>
      )}
    </section>
  );
}

function ShippingNodeSummarySection({ summary, batchId }) {
  const safe = normalizeShippingSummary(summary);
  const next = safe.nextCriticalNodes[0];
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div><h3>船务节点摘要</h3><p>在这里查看运输计划。出库和报关进度请核对本批次的业务记录。</p></div>
        <button className="ghost-button compact" type="button" onClick={() => navigateTo(`shipping-nodes?exportBatchId=${encodeURIComponent(batchId)}`)}>打开船务节点台账</button>
      </div>
      <div className="detail-grid">
        <div><span>船务节点数量</span><strong>{safe.activeCount}</strong></div>
        <div><span>已完成</span><strong>{safe.completedCount}</strong></div>
        <div><span>逾期</span><strong>{safe.overdueCount}</strong></div>
        <div><span>下一关键节点</span><strong>{next ? `${next.nodeName} / ${formatShippingDate(next.plannedAt)}` : "-"}</strong></div>
        <div><span>船务归组编号</span><strong>{safe.shipmentRefNos.length ? safe.shipmentRefNos.join(" / ") : "-"}</strong></div>
      </div>
    </section>
  );
}

function ExportItemActions({ item, permissions, onEdit, onDelete }) {
  if (!permissions.editRecord && !permissions.disableRecord) return null;
  return (
    <div className="table-actions">
      {permissions.editRecord && <button className="link-button" onClick={() => onEdit(item)} type="button">编辑</button>}
      {permissions.disableRecord && (
        <button className="link-button danger" disabled={!canDeleteExportItem(item)}
          title={canDeleteExportItem(item) ? undefined : "已生成库存流水，不能停用"}
          onClick={() => onDelete(item)} type="button">停用</button>
      )}
    </div>
  );
}

function lineQuantity(value) {
  return value == null || value === "" ? "待核" : formatQuantity(value);
}

function linePackage(item) {
  return [item.packageCount, item.packageType].filter(value => value != null && value !== "").join(" / ") || "—";
}

function ExportItemLocation({ item }) {
  const { value, fromMovement } = getExportItemStockLocation(item);
  return <>{value}{fromMovement && <small className="export-item-location-source">取自库存流水</small>}</>;
}

function ExportItemCards({ batchNo, items, permissions, onEdit, onDelete }) {
  return (
    <ul className="export-item-cards" aria-label="出货明细记录">
      {items.map(item => (
        <li key={item.id}>
          <div className="export-item-heading">
            <div><span>{batchNo}</span><h4>{getProductItemLabel(item.productItem)}</h4></div>
            <p className="export-item-quantity"><span className="export-item-quantity-label">出货数量</span>{lineQuantity(item.exportQuantity)} <small>{item.unit || "单位待核"}</small></p>
          </div>
          <dl className="export-item-facts">
            <div><dt>出库地点</dt><dd><ExportItemLocation item={item} /></dd></div>
            <div><dt>订单来源</dt><dd>{display(item.salesOrderItem?.salesOrder?.orderNo || item.salesOrderItemProductSnapshot)}</dd></div>
          </dl>
          <div className="export-item-controls">
            <span className={item.inventoryMovementId ? "export-item-state posted" : "export-item-state"}>{getInventoryLockLabel(item)}</span>
            <ExportItemActions item={item} permissions={permissions} onEdit={onEdit} onDelete={onDelete} />
          </div>
          <details className="export-item-supplement">
            <summary>重量、包装与备注</summary>
            <dl className="export-item-facts">
              <div><dt>毛重</dt><dd>{item.grossWeight == null ? "—" : formatQuantity(item.grossWeight)}</dd></div>
              <div><dt>净重</dt><dd>{item.netWeight == null ? "—" : formatQuantity(item.netWeight)}</dd></div>
              <div><dt>包装</dt><dd>{linePackage(item)}</dd></div>
              <div><dt>备注</dt><dd>{display(item.remark)}</dd></div>
            </dl>
          </details>
        </li>
      ))}
    </ul>
  );
}

function ExportItemsSection({ actionPermissions, batchNo, items, onDelete, onEdit, onNew }) {
  return (
    <section className="sub-panel export-line-section">
      <div className="section-title-row">
        <div>
          <h3>出货明细</h3>
          <p>{exportLockHelpText}</p>
        </div>
        {actionPermissions.createRecord ? (
          <button className="secondary-button" onClick={onNew} type="button">新增出货明细</button>
        ) : null}
      </div>
      {!items.length ? (
        <div className="section-empty">暂无出货明细</div>
      ) : (
        <>
          <ExportItemCards batchNo={batchNo} items={items} permissions={actionPermissions} onEdit={onEdit} onDelete={onDelete} />
          <div className="table-scroll export-item-table">
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>出货产品</th>
                  <th>订单来源</th>
                  <th>数量</th>
                  <th>单位</th>
                  <th>出库地点</th>
                  <th>毛重</th>
                  <th>净重</th>
                  <th>包装</th>
                  <th>库存流水</th>
                  <th>备注</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{getProductItemLabel(item.productItem)}</td>
                    <td>{display(item.salesOrderItem?.salesOrder?.orderNo || item.salesOrderItemProductSnapshot)}</td>
                    <td>{lineQuantity(item.exportQuantity)}</td>
                    <td>{item.unit || "单位待核"}</td>
                    <td><ExportItemLocation item={item} /></td>
                    <td>{item.grossWeight === null || item.grossWeight === undefined ? "-" : formatQuantity(item.grossWeight)}</td>
                    <td>{item.netWeight === null || item.netWeight === undefined ? "-" : formatQuantity(item.netWeight)}</td>
                    <td>{linePackage(item)}</td>
                    <td><span className={item.inventoryMovementId ? "status-badge" : "status-badge warning"}>{getInventoryLockLabel(item)}</span></td>
                    <td>{display(item.remark)}</td>
                    <td>
                      <ExportItemActions item={item} permissions={actionPermissions} onEdit={onEdit} onDelete={onDelete} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function InventoryMovementsSection({ movements }) {
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div>
          <h3>库存流水</h3>
          <p>{exportInventoryHelpText}</p>
        </div>
      </div>
      {!movements.length ? (
        <div className="section-empty">{exportInventoryEmptyText}</div>
      ) : (
        <div className="table-scroll">
          <table className="data-table compact-table">
            <thead>
              <tr>
                <th>流水号</th>
                <th>动作类型</th>
                <th>方向</th>
                <th>物料</th>
                <th>数量</th>
                <th>单位</th>
                <th>库存地点</th>
                <th>状态</th>
                <th>动作时间</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((movement) => (
                <tr key={movement.id}>
                  <td>{movement.movementNo}</td>
                  <td><span className={getStatusClass(movement.movementType)}>{movement.movementType}</span></td>
                  <td><span className={getStatusClass(movement.direction)}>{movement.direction}</span></td>
                  <td>{movement.itemName}</td>
                  <td>{formatQuantity(movement.quantity)}</td>
                  <td>{movement.unit}</td>
                  <td>{display(movement.stockLocation)}</td>
                  <td><span className={getStatusClass(movement.status)}>{movement.status}</span></td>
                  <td>{formatDateTime(movement.movementAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StatusSection({ batch, copy }) {
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div>
          <h3>出货、报关与单证状态</h3>
          <p>{batch.shipmentKind === "domestic" ? "报关和交接资料的更新不会改变本批成品的出库数量。" : exportStatusSectionHelpText}</p>
        </div>
      </div>
      <div className="detail-grid">
        <div><span>台账登记状态</span><strong className={getStatusClass(batch.exportStatus)}>{batch.exportStatus}</strong></div>
        <div><span>报关状态</span><strong className={getStatusClass(batch.customsDeclarationStatus)}>{batch.customsDeclarationStatus}</strong></div>
        <div><span>{copy.documents}</span><strong className={getStatusClass(batch.documentStatus)}>{batch.documentStatus}</strong></div>
        <div><span>报关单号</span><strong>{display(batch.declarationNo)}</strong></div>
        <RecordedExportDate batch={batch} />
        <div><span>{copy.logistics}</span><strong>{display(batch.logisticsNo)}</strong></div>
      </div>
    </section>
  );
}

function QualitySummarySection({ summary }) {
  const quality = formatQualitySummary(summary);
  const warning = getQualityReleaseWarning(summary);
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div>
          <h3>出货前质检摘要</h3>
          <p>确认产品是否放行。需要放行时，请由品质人员在质检台账办理。</p>
        </div>
      </div>
      <div className="detail-grid">
        <div><span>最近质检</span><strong className={quality.className}>{quality.label}</strong></div>
        <div><span>处理口径</span><strong>只读提示，不自动冻结库存，不自动阻断出库。</strong></div>
      </div>
      {warning ? <div className="inline-warning">产品尚未放行，请联系品质人员复核后再出货。</div> : null}
    </section>
  );
}

function NotesSection({ batch }) {
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div>
          <h3>备注说明</h3>
          <p>{exportNotesHelpText}</p>
        </div>
      </div>
      <div className="detail-grid">
        <div><span>批次备注</span><strong>{display(batch.remark)}</strong></div>
        <div><span>异常关闭口径</span><strong>异常关闭不会删除已生成的出口出库库存流水。</strong></div>
      </div>
    </section>
  );
}

const optionSources = {
  manuals: { label: "手册", path: "/manuals?page=1&pageSize=100" },
  projects: { label: "项目", path: "/projects?page=1&pageSize=100" },
  customers: { label: "客户", path: "/customers?page=1&pageSize=100" },
  salesOrders: { label: "销售订单", path: "/sales-orders?page=1&pageSize=100" },
  salesOrderExportRoutes: { label: "出口路径", path: "/sales-order-export-routes?page=1&pageSize=100&status=启用" },
  productItems: { label: "成品", path: "/product-items?page=1&pageSize=100" },
  exportStatusOptions: "出口批次状态",
  customsDeclarationStatusOptions: "报关状态",
  documentStatusOptions: "单证状态",
  transportModeOptions: "运输方式",
  tradeTermOptions: "贸易术语",
};

function useShipmentReader() {
  const [detail, setDetail] = useState(null);
  const [detailReader] = useState(() => createExportDetailReader({
    readBatch: (id) => apiRequest(`/p1/export-batches/${encodeURIComponent(id)}`),
    readQuality: (id) => apiRequest(`/quality-inspections/summary?exportBatchId=${encodeURIComponent(id)}`),
    readShipping: (id) => getShippingNodeSummary({ exportBatchId: id }),
    publish: setDetail,
  }));
  return { detail, setDetail, detailReader };
}

function shipmentQuantityText(batch) {
  if (!batch.exportItemCount) return "暂无明细";
  if (batch.exportQuantitySummary == null || !batch.exportQuantityUnit) return "请按明细核对数量和单位";
  return [formatQuantity(batch.exportQuantitySummary), batch.exportQuantityUnit].join(" ");
}

function ShipmentDetailDialog({ detail, detailReader, onClose, actions, actionPermissions = {}, onDelete, onEdit, onNew }) {
  const locale = useContext(LocaleContext);
  const selectedBatch = detail?.batch;
  const copy = getShipmentCopy(selectedBatch?.shipmentKind ?? detail?.target.shipmentKind);
  const shipmentExplanation = copy.note;
  const displayBatch = firstCaseDeliveryView(selectedBatch, locale);
  const inventoryMovements = useMemo(() => collectExportInventoryMovements(selectedBatch, locale), [selectedBatch, locale]);
  return (
      <RecordDialog open={Boolean(detail)} title={copy.title} onClose={onClose}>
      <section className="detail-panel">
        <div className="section-title-row">
          <div>
            <h3>{selectedBatch?.exportBatchNo || detail?.target.exportBatchNo}</h3>
            <p>{shipmentExplanation}</p>
          </div>
          {actions}
        </div>

        {detail?.status === "loading" && <div className="section-empty" role="status">正在加载详情...</div>}
        {detail?.status === "error" && <div className="section-error" role="alert">
          {detail.error} <button className="ghost-button compact" type="button" onClick={() => detailReader.refresh(detail.target)}>重试详情</button>
        </div>}
        {selectedBatch ? (
          <>
            <div className="p1-summary-grid">
              <SummaryCard label="出货明细" value={`${selectedBatch.exportItemCount || 0} 条`} />
              <SummaryCard label="出货数量" value={shipmentQuantityText(selectedBatch)} />
              <SummaryCard label="台账登记状态" value={selectedBatch.exportStatus || "-"} />
              <SummaryCard label={copy.documents} value={selectedBatch.documentStatus || "-"} />
            </div>
            <div className="field-help">{copy.documentHelp}</div>
            <div className="inline-warning">{exportInventoryImpactText}</div>
            <DetailGrid batch={displayBatch} copy={copy} />
            <SalesOrderExportRouteSection batch={displayBatch} copy={copy} />
            {detail.summariesPending ? <p role="status">正在读取…</p> : <>
              {detail.shippingFailed ? <p className="section-error" role="alert"><span>船务节点摘要加载失败</span> <button className="ghost-button compact" type="button" onClick={() => detailReader.refresh(detail.target)}>重新加载</button></p>
                : <ShippingNodeSummarySection summary={detail.shipping} batchId={selectedBatch.id} />}
              {detail.qualityFailed ? <p className="section-error" role="alert"><span>出货前质检摘要</span> · <span>读取失败</span> <button className="ghost-button compact" type="button" onClick={() => detailReader.refresh(detail.target)}>重新加载</button></p>
                : <QualitySummarySection summary={detail.quality} />}
            </>}
            <QualityInspectionReleaseSummaryPanel contextId={selectedBatch.id} contextType="exportBatch" />
            <InsuranceSummaryPanel contextId={selectedBatch.id} contextType="exportBatch" />
            <ExceptionCaseSummaryPanel params={{ exportBatchId: selectedBatch.id }} />
            <ExportItemsSection
              batchNo={selectedBatch.exportBatchNo}
              actionPermissions={actionPermissions}
              items={selectedBatch.items || []}
              onDelete={onDelete}
              onEdit={onEdit}
              onNew={onNew}
            />
            <InventoryMovementsSection movements={inventoryMovements} />
            <StatusSection batch={selectedBatch} copy={copy} />
            <NotesSection batch={displayBatch} />
          </>
        ) : null}
      </section>
      </RecordDialog>
  );
}

export function ShipmentSourceDialog({ id, shipmentKind, href, onClose, onOpenLedger }) {
  const { detail, detailReader } = useShipmentReader();
  useEffect(() => {
    void detailReader.select({ id, shipmentKind });
    return () => { detailReader.cancel(); };
  }, [id, shipmentKind, detailReader]);
  return <ShipmentDetailDialog detail={detail} detailReader={detailReader} onClose={onClose}
    actions={<a className="link-button" href={href} onClick={onOpenLedger}>打开出货台账</a>} />;
}

export default function ExportBatchManagementPage({ initialBatchId = "" }) {
  const { options, optionError, reloadOptions } = useLedgerOptions(optionSources);
  const { manuals, projects, customers, salesOrders, salesOrderExportRoutes, productItems, exportStatusOptions, customsDeclarationStatusOptions, documentStatusOptions, transportModeOptions, tradeTermOptions } = options;
  const { canDo } = usePermissions();
  const actionPermissions = getExportBatchActionPermissions(canDo);
  const [batches, setBatches] = useState([]);
  const [selectedRow, setSelectedRow] = useState(null);
  const { detail, setDetail, detailReader } = useShipmentReader();
  const selectedBatch = detail?.batch;
  const listRequest = useRef(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    projectId: "",
    customerId: "",
    destinationCountryOrRegion: "",
    tradeTerm: "",
    exportStatus: "",
    customsDeclarationStatus: "",
    documentStatus: "",
    plannedExportDateFrom: "",
    plannedExportDateTo: "",
    actualExportDateFrom: "",
    actualExportDateTo: "",
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(null);
  const [formErrors, setFormErrors] = useState([]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }


  async function loadBatches(targetPage = page, openLinkedBatch = false) {
    const request = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/p1/export-batches${buildQueryString({ page: targetPage, pageSize: PAGE_SIZE, ...filters, exportBatchId: initialBatchId })}`);
      if (request !== listRequest.current) return;
      setBatches(data.items || []);
      setTotal(data.total || 0);
      setPage(data.page || targetPage);
      const linkedBatch = openLinkedBatch && initialBatchId && data.items?.find((row) => row.id === initialBatchId);
      if (linkedBatch) void selectBatch(linkedBatch);
    } catch (loadError) {
      if (request === listRequest.current) setError(loadError.message || "加载出口批次失败");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }

  function selectBatch(batch) {
    setSelectedRow(batch);
    setError("");
    return detailReader.select(batch);
  }

  function closeDetail() {
    detailReader.cancel();
    setDetail(null);
  }

  useEffect(() => {
    void loadBatches(1, true);
    return () => {
      ++listRequest.current;
      detailReader.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearch(event) {
    event.preventDefault();
    closeDetail();
    setSelectedRow(null);
    await loadBatches(1);
  }

  function openBatchModal(mode, batch = null) {
    if (mode === "new" && !actionPermissions.createRecord) {
      setError("当前角色无权新增出口批次");
      return;
    }
    if (mode === "edit" && !actionPermissions.editRecord) {
      setError("当前角色无权编辑出口批次");
      return;
    }
    setModal({ type: "batch", mode, item: batch });
    setForm(mode === "edit" ? exportBatchToForm(batch) : createEmptyExportBatchForm());
    setFormErrors([]);
  }

  async function openCopyBatchModal(batch = selectedBatch) {
    if (!batch?.id) return;
    if (!actionPermissions.copyPreviousBatch) {
      setError("当前角色无权复制出口批次草稿");
      return;
    }
    if (!window.confirm(buildTemplateConfirmText("export"))) return;
    setError("");
    setMessage("");
    setFormErrors([]);
    try {
      const source = batch.items ? batch : await apiRequest(`/p1/export-batches/${batch.id}`);
      const draft = copyExportBatchAsDraft(source);
      setModal({
        type: "batch",
        mode: "new",
        item: null,
        copyItems: draft.items,
        templateNotice: TEMPLATE_DRAFT_NOTICE,
        draftMessage: buildTemplateDraftMessage("export"),
      });
      setForm(draft.batch);
    } catch (copyError) {
      setError(copyError.message || "复制出口批次失败");
    }
  }

  function openItemModal(mode, item = null) {
    if (mode === "new" ? !actionPermissions.createRecord : !actionPermissions.editRecord) {
      setError(mode === "new" ? "当前角色无权新增出口明细" : "当前角色无权编辑出口明细");
      return;
    }
    if (!selectedBatch) return;
    setModal({ type: "item", mode, item, batch: selectedBatch });
    setForm(mode === "edit" ? exportItemToForm(item) : createEmptyExportItemForm());
    setFormErrors([]);
  }

  function getCurrentSalesOrderItems() {
    const orderId = form?.salesOrderId || modal.batch?.salesOrderId || "";
    return salesOrders.find((order) => order.id === orderId)?.items || [];
  }

  function openActionModal(type) {
    if (!selectedBatch) return;
    const actionPermissionByType = {
      confirmOutbound: actionPermissions.confirmExportOutbound,
      confirmDeclared: actionPermissions.confirmExportDeclared,
      confirmExported: actionPermissions.confirmExported && selectedBatch.shipmentKind !== "domestic",
      updateDocuments: actionPermissions.updateExportDocuments,
      abnormalClose: actionPermissions.abnormalClose,
    };
    if (!actionPermissionByType[type]) {
      setError("当前角色无权执行该出口批次动作");
      return;
    }
    const formByType = {
      confirmOutbound: createConfirmOutboundForm,
      confirmDeclared: createConfirmDeclaredForm,
      confirmExported: createConfirmExportedForm,
      updateDocuments: createUpdateDocumentsForm,
      abnormalClose: createAbnormalCloseForm,
    };
    setModal({ type, batch: selectedBatch });
    setForm(formByType[type](selectedBatch));
    setFormErrors([]);
  }

  function closeModal() {
    setModal(null);
    setForm(null);
    setFormErrors([]);
  }

  async function submitBatchForm(event) {
    event.preventDefault();
    const locked = modal.mode === "edit" && exportBatchHasInventoryMovement(modal.item);
    const errors = locked ? [] : validateExportBatchForm(form);
    setFormErrors(errors);
    if (errors.length) return;

    try {
      const data = await apiRequest(modal.mode === "edit" ? `/p1/export-batches/${modal.item.id}` : "/p1/export-batches", {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapExportBatchFormToPayload(form, locked),
      });
      if (modal.mode !== "edit" && modal.copyItems) {
        for (const item of modal.copyItems || []) {
          await apiRequest(`/p1/export-batches/${data.id}/items`, {
            method: "POST",
            body: mapExportItemFormToPayload(item, false),
          });
        }
      }
      closeModal();
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "出口批次已更新" : "出口批次已创建"));
      await Promise.all([loadBatches(page), detailReader.refresh(data)]);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存出口批次失败"]);
    }
  }

  async function submitItemForm(event) {
    event.preventDefault();
    const locked = Boolean(modal.item?.inventoryMovementId);
    const errors = validateExportItemForm(form, locked);
    setFormErrors(errors);
    if (errors.length) return;

    const payload = mapExportItemFormToPayload(form, locked, modal.item);
    if (locked && Object.keys(payload).length === 0) {
      closeModal();
      return;
    }

    try {
      await apiRequest(
        modal.mode === "edit" ? `/p1/export-batch-items/${modal.item.id}` : `/p1/export-batches/${modal.batch.id}/items`,
        {
          method: modal.mode === "edit" ? "PATCH" : "POST",
          body: payload,
        },
      );
      closeModal();
      setMessage(modal.mode === "edit" ? "出口明细已更新" : "出口明细已创建");
      await Promise.all([loadBatches(page), detailReader.refresh(modal.batch)]);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存出口明细失败"]);
    }
  }

  async function submitActionForm(event) {
    event.preventDefault();
    const validators = {
      confirmOutbound: validateConfirmOutboundForm,
      confirmDeclared: validateConfirmDeclaredForm,
      confirmExported: validateConfirmExportedForm,
      updateDocuments: validateUpdateDocumentsForm,
      abnormalClose: validateAbnormalCloseForm,
    };
    const payloadMappers = {
      confirmOutbound: mapConfirmOutboundFormToPayload,
      confirmDeclared: mapConfirmDeclaredFormToPayload,
      confirmExported: mapConfirmExportedFormToPayload,
      updateDocuments: mapUpdateDocumentsFormToPayload,
      abnormalClose: mapAbnormalCloseFormToPayload,
    };
    const endpoints = {
      confirmOutbound: "confirm-outbound",
      confirmDeclared: "confirm-declared",
      confirmExported: "confirm-exported",
      updateDocuments: "update-documents",
      abnormalClose: "abnormal-close",
    };
    const actionBatch = modal.batch;
    const errors = validators[modal.type](form, {
      itemCount: actionBatch?.items?.length ?? 0,
      requireDeclarationNo: modal.type === "confirmDeclared",
      requireAttachmentReminder: modal.type === "updateDocuments",
    });
    setFormErrors(errors);
    if (errors.length) return;

    try {
      await apiRequest(`/p1/export-batches/${actionBatch.id}/${endpoints[modal.type]}`, {
        method: "POST",
        body: payloadMappers[modal.type](form),
      });
      closeModal();
      setMessage(exportActionSuccessText[modal.type]);
      await Promise.all([loadBatches(page), detailReader.refresh(actionBatch)]);
    } catch (submitError) {
      setFormErrors([submitError.message || "出口批次操作失败"]);
    }
  }

  async function deleteBatch(batch) {
    if (!actionPermissions.disableRecord) {
      setError("当前角色无权停用出口批次");
      return;
    }
    if (!window.confirm(`确认停用出口批次 ${batch.exportBatchNo}？${getActionConfirmText("disableRecord")}`)) return;
    try {
      await apiRequest(`/p1/export-batches/${batch.id}`, { method: "DELETE" });
      setMessage("出口批次已停用");
      if (detailReader.cancel(batch)) setDetail(null);
      setSelectedRow((row) => row?.id === batch.id ? null : row);
      await loadBatches(page);
    } catch (deleteError) {
      setError(deleteError.message || "停用出口批次失败");
    }
  }

  async function deleteItem(item) {
    if (!actionPermissions.disableRecord) {
      setError("当前角色无权停用出口明细");
      return;
    }
    if (!canDeleteExportItem(item)) {
      setError("已生成库存流水的出口明细不能删除");
      return;
    }
    if (!window.confirm("确认停用该出口明细？")) return;
    try {
      await apiRequest(`/p1/export-batch-items/${item.id}`, { method: "DELETE" });
      setMessage("出口明细已停用");
      await Promise.all([loadBatches(page), detailReader.refresh(selectedBatch)]);
    } catch (deleteError) {
      setError(deleteError.message || "停用出口明细失败");
    }
  }

  function renderModal() {
    if (!modal || !form) return null;

    if (modal.type === "batch") {
      return (
        <Modal title={modal.mode === "edit" ? "编辑出口批次" : "新增出口批次"} onClose={closeModal}>
          <form onSubmit={submitBatchForm}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <ExportBatchForm
              customers={customers}
              customsDeclarationStatusOptions={customsDeclarationStatusOptions}
              documentStatusOptions={documentStatusOptions}
              errors={formErrors}
              exportStatusOptions={exportStatusOptions}
              form={form}
              locked={modal.mode === "edit" && exportBatchHasInventoryMovement(modal.item)}
              manuals={manuals}
              onGenerateNo={() => setForm({ ...form, exportBatchNo: generateNextExportBatchNo(batches) })}
              projects={projects}
              salesOrderExportRoutes={salesOrderExportRoutes}
              salesOrders={salesOrders}
              setForm={setForm}
              tradeTermOptions={tradeTermOptions}
              transportModeOptions={transportModeOptions}
            />
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "item") {
      return (
        <Modal title={modal.mode === "edit" ? "编辑出货明细" : "新增出货明细"} onClose={closeModal}>
          <form onSubmit={submitItemForm}>
            <ExportItemForm
              errors={formErrors}
              form={form}
              item={modal.item}
              productItems={productItems}
              salesOrderItems={getCurrentSalesOrderItems()}
              setForm={setForm}
            />
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "confirmOutbound") {
      return (
        <Modal title="确认成品出库" onClose={closeModal}>
          <form className="modal-form" onSubmit={submitActionForm}>
            <OutboundQualityReview key={modal.batch.id} batch={modal.batch} />
            <div className="field-help">确认后，系统按尚未出库的明细扣减库存、重算手册余额并锁定已过账的数量及地点。重复确认不会重复记账。</div>
            <div className="form-grid">
              <label>
                出库日期
                <input type="date" value={form.outboundDate} onChange={(event) => setForm({ ...form, outboundDate: event.target.value })} />
              </label>
              <label>
                出库库存地点
                <input placeholder="用于补充明细缺失地点" value={form.stockLocation} onChange={(event) => setForm({ ...form, stockLocation: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmExportOutbound")}`} type="submit">确认成品出库</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "confirmDeclared") {
      return (
        <Modal title="确认报关" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{exportActionHelpText.confirmDeclared}</div>
            <div className="action-warning-box action-boundary-note">{getActionConfirmText("confirmExportDeclared")}</div>
            <div className="form-grid">
              <label>
                报关状态
                <select value={form.customsDeclarationStatus} onChange={(event) => setForm({ ...form, customsDeclarationStatus: event.target.value })}>
                  <OptionList options={customsDeclarationStatusOptions} />
                </select>
              </label>
              <label>
                报关单号
                <input value={form.declarationNo} onChange={(event) => setForm({ ...form, declarationNo: event.target.value })} />
              </label>
              <label>
                报关日期
                <input type="date" value={form.declaredAt} onChange={(event) => setForm({ ...form, declaredAt: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmExportDeclared")}`} type="submit">确认报关（不生成库存流水）</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "confirmExported") {
      return (
        <Modal title="确认出口完成" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{exportActionHelpText.confirmExported}</div>
            <div className="action-warning-box action-boundary-note">{getActionConfirmText("confirmExported")}</div>
            <div className="form-grid">
              <label>
                实际出口日期
                <input type="date" value={form.actualExportDate} onChange={(event) => setForm({ ...form, actualExportDate: event.target.value })} />
              </label>
              <label>
                出口状态
                <select value={form.exportStatus} onChange={(event) => setForm({ ...form, exportStatus: event.target.value })}>
                  <OptionList options={exportStatusOptions} />
                </select>
              </label>
              <label>
                运输方式
                <select value={form.transportMode} onChange={(event) => setForm({ ...form, transportMode: event.target.value })}>
                  <option value="">请选择</option>
                  <OptionList options={transportModeOptions} />
                </select>
              </label>
              <label>
                物流/提单/运单号
                <input value={form.logisticsNo} onChange={(event) => setForm({ ...form, logisticsNo: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmExported")}`} type="submit">确认出口完成（不生成库存流水）</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "updateDocuments") {
      return (
        <Modal title="更新单证状态" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{exportActionHelpText.updateDocuments}</div>
            <div className="action-warning-box action-boundary-note">本操作只更新内部单证状态，不生成正式单证，不生成库存流水，也不重算手册余额。</div>
            <div className="form-grid">
              <label>
                单证状态
                <select value={form.documentStatus} onChange={(event) => setForm({ ...form, documentStatus: event.target.value })}>
                  <option value="">请选择</option>
                  <OptionList options={documentStatusOptions} />
                </select>
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("updateExportDocuments")}`} type="submit">更新单证状态（不生成库存流水）</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "abnormalClose") {
      return (
        <Modal title="异常关闭出口批次" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{exportActionHelpText.abnormalClose}</div>
            <div className="action-warning-box action-danger-warning">{getActionConfirmText("abnormalClose")}</div>
            <div className="form-grid">
              <label className="wide-field">
                异常关闭原因
                <textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button danger ${getActionButtonClassName("abnormalClose")}`} type="submit">异常关闭</button>
            </div>
          </form>
        </Modal>
      );
    }

    return null;
  }

  return (
    <section className="customer-page">
      <PageGuide {...pageGuideContent.exportBatches} limitationLabel="P1 暂不支持" />
      <StatusText error={error} message={message} />
      <LedgerOptionsNotice error={optionError} onRetry={reloadOptions} />

      <section className="filter-panel">
        {initialBatchId && <div className="section-title-row"><strong>当前关联出货批次{selectedRow ? ` · ${selectedRow.exportBatchNo}` : ""}</strong><button className="ghost-button compact" type="button" onClick={() => navigateTo("p1-export-batches")}>查看全部批次</button></div>}
        <form className="filter-form" onSubmit={handleSearch}>
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => updateFilter("keyword", event.target.value)} placeholder="批次号/买方/报关单/物流/备注" />
          </label>
          <label>
            所属手册
            <ManualSelect manuals={manuals} value={filters.manualId} onChange={(value) => updateFilter("manualId", value)} placeholder="全部手册" />
          </label>
          <label>
            关联项目
            <ProjectSelect projects={projects} value={filters.projectId} onChange={(value) => updateFilter("projectId", value)} placeholder="全部项目" />
          </label>
          <label>
            关联客户
            <CustomerSelect customers={customers} value={filters.customerId} onChange={(value) => updateFilter("customerId", value)} placeholder="全部客户" />
          </label>
          <label>
            交付目的地
            <input value={filters.destinationCountryOrRegion} onChange={(event) => updateFilter("destinationCountryOrRegion", event.target.value)} />
          </label>
          <label>
            贸易术语
            <select value={filters.tradeTerm} onChange={(event) => updateFilter("tradeTerm", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={tradeTermOptions} />
            </select>
          </label>
          <label>
            出口状态
            <select value={filters.exportStatus} onChange={(event) => updateFilter("exportStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={exportStatusOptions} />
            </select>
          </label>
          <label>
            报关状态
            <select value={filters.customsDeclarationStatus} onChange={(event) => updateFilter("customsDeclarationStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={customsDeclarationStatusOptions} />
            </select>
          </label>
          <label>
            单证状态
            <select value={filters.documentStatus} onChange={(event) => updateFilter("documentStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={documentStatusOptions} />
            </select>
          </label>
          <label>
            计划出口起
            <input type="date" value={filters.plannedExportDateFrom} onChange={(event) => updateFilter("plannedExportDateFrom", event.target.value)} />
          </label>
          <label>
            计划出口止
            <input type="date" value={filters.plannedExportDateTo} onChange={(event) => updateFilter("plannedExportDateTo", event.target.value)} />
          </label>
          <label>
            实际出口起
            <input type="date" value={filters.actualExportDateFrom} onChange={(event) => updateFilter("actualExportDateFrom", event.target.value)} />
          </label>
          <label>
            实际出口止
            <input type="date" value={filters.actualExportDateTo} onChange={(event) => updateFilter("actualExportDateTo", event.target.value)} />
          </label>
          <div className="filter-actions">
            <button className="secondary-button" type="submit">筛选</button>
            <button
              className="ghost-button"
              onClick={() => {
                setFilters({
                  keyword: "",
                  manualId: "",
                  projectId: "",
                  customerId: "",
                  destinationCountryOrRegion: "",
                  tradeTerm: "",
                  exportStatus: "",
                  customsDeclarationStatus: "",
                  documentStatus: "",
                  plannedExportDateFrom: "",
                  plannedExportDateTo: "",
                  actualExportDateFrom: "",
                  actualExportDateTo: "",
                });
              }}
              type="button"
            >
              清空
            </button>
          </div>
        </form>
      </section>

      <section className="list-panel">
        <div className="section-title-row">
          <div>
            <h2>出货批次列表</h2>
            <p>打开一批货可查看交付方式、出库记录和待补单证。</p>
          </div>
          {actionPermissions.createRecord ? (
            <button className={`primary-button ${getActionButtonClassName("createRecord")}`} onClick={() => openBatchModal("new")} type="button">新增出货批次</button>
          ) : null}
        </div>
        <ExportBatchTable
          actionPermissions={actionPermissions}
          batches={batches}
          loading={loading}
          onCopy={openCopyBatchModal}
          onDelete={deleteBatch}
          onEdit={(batch) => openBatchModal("edit", batch)}
          onSelect={selectBatch}
          selectedId={selectedRow?.id}
        />
        <div className="pagination-bar">
          <button disabled={page <= 1} onClick={() => loadBatches(page - 1)} type="button">上一页</button>
          <span>第 {page} / {totalPages} 页，共 {total} 条</span>
          <button disabled={page >= totalPages} onClick={() => loadBatches(page + 1)} type="button">下一页</button>
        </div>
      </section>

      <ShipmentDetailDialog
        detail={detail} detailReader={detailReader} onClose={closeDetail}
        actionPermissions={actionPermissions} onDelete={deleteItem}
        onEdit={(item) => openItemModal("edit", item)} onNew={() => openItemModal("new")}
        actions={selectedBatch ? (
            <div className="table-actions">
              {actionPermissions.confirmExportOutbound ? (
                <button className={`primary-button ${getActionButtonClassName("confirmExportOutbound")}`} onClick={() => openActionModal("confirmOutbound")} type="button">确认成品出库</button>
              ) : null}
              {actionPermissions.confirmExportDeclared ? (
                <button className={`secondary-button ${getActionButtonClassName("confirmExportDeclared")}`} onClick={() => openActionModal("confirmDeclared")} type="button">确认报关</button>
              ) : null}
              {actionPermissions.confirmExported && selectedBatch.shipmentKind !== "domestic" ? (
                <button className={`secondary-button ${getActionButtonClassName("confirmExported")}`} onClick={() => openActionModal("confirmExported")} type="button">确认出口完成</button>
              ) : null}
              {actionPermissions.updateExportDocuments ? (
                <button className={`ghost-button ${getActionButtonClassName("updateExportDocuments")}`} onClick={() => openActionModal("updateDocuments")} type="button">更新单证状态</button>
              ) : null}
              {actionPermissions.copyPreviousBatch ? (
                <button className={`ghost-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => openCopyBatchModal(selectedBatch)} type="button">复制为新出货批次</button>
              ) : null}
              {actionPermissions.abnormalClose ? (
                <button className={`ghost-button danger ${getActionButtonClassName("abnormalClose")}`} onClick={() => openActionModal("abnormalClose")} type="button">异常关闭</button>
              ) : null}
            </div>
          ) : null}
      />

      {renderModal()}
    </section>
  );
}
