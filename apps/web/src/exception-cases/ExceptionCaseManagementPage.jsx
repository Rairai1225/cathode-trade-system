import RecordDialog from "../components/RecordDialog.jsx";
import "./case-detail.css";
import BusinessRecordList from "../components/BusinessRecordList";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import "../components/record-table-workspace.css";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { apiRequest } from "../api";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { getManualLabel } from "../p1/manual-balance-utils.mjs";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import {
  actionResultOptions,
  actionTypeOptions,
  buildExceptionActionPayload,
  buildExceptionCasePayload,
  createEmptyExceptionActionForm,
  createEmptyExceptionCaseForm,
  exceptionCaseStatusOptions,
  exceptionSourceOptions,
  exceptionTypeOptions,
  formatDate,
  getExceptionActionPermission,
  getExceptionSeverityClass,
  getExceptionStatusClass,
  impactLevelOptions,
  mapExceptionActionToForm,
  mapExceptionCaseToForm,
  nonconformingDispositionOptions,
  severityLevelOptions,
  validateExceptionActionForm,
  validateExceptionCaseForm,
} from "./exception-case-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function collectionOf(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function selectLabel(item, fields) {
  if (!item) return "-";
  return fields.map((field) => item[field]).filter(Boolean).join(" / ") || item.id || "-";
}

function OptionList({ options = [] }) {
  return options.map((option) => (
    <option key={option.value || option} value={option.value || option}>
      {option.label || option}
    </option>
  ));
}

function SelectField({ children, label, onChange, value }) {
  return (
    <label>
      {label}
      <select value={value || ""} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

function Modal({ children, onClose, title }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal" role="dialog" aria-label={title} aria-modal="true">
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

function RelatedSelect({ field, form, label, options, placeholder, renderLabel, update }) {
  return (
    <SelectField label={label} value={form[field]} onChange={(value) => update(field, value)}>
      <option value="">{placeholder || "不关联"}</option>
      {options.map((item) => (
        <option key={item.id} value={item.id}>
          {renderLabel(item)}
        </option>
      ))}
    </SelectField>
  );
}

function ExceptionCaseForm({ errors, form, options, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        异常处置单号 <span className="required-mark">*</span>
        <input value={form.caseNo || ""} onChange={(event) => update("caseNo", event.target.value)} />
      </label>
      <label>
        异常标题 <span className="required-mark">*</span>
        <input value={form.caseTitle || ""} onChange={(event) => update("caseTitle", event.target.value)} />
      </label>
      <SelectField label="异常类型" value={form.exceptionType} onChange={(value) => update("exceptionType", value)}>
        <OptionList options={exceptionTypeOptions} />
      </SelectField>
      <SelectField label="异常来源" value={form.exceptionSource} onChange={(value) => update("exceptionSource", value)}>
        <OptionList options={exceptionSourceOptions} />
      </SelectField>
      <SelectField label="严重等级" value={form.severityLevel} onChange={(value) => update("severityLevel", value)}>
        <OptionList options={severityLevelOptions} />
      </SelectField>
      <SelectField label="处置状态" value={form.caseStatus} onChange={(value) => update("caseStatus", value)}>
        <OptionList options={exceptionCaseStatusOptions} />
      </SelectField>
      <label>
        责任部门 <span className="required-mark">*</span>
        <input value={form.responsibleDepartment || ""} onChange={(event) => update("responsibleDepartment", event.target.value)} />
      </label>
      <RelatedSelect
        field="responsibleUserId"
        form={form}
        label="责任人"
        options={options.users}
        renderLabel={(item) => selectLabel(item, ["name", "email"])}
        update={update}
      />
      <label>
        发现时间
        <input type="date" value={form.discoveredAt || ""} onChange={(event) => update("discoveredAt", event.target.value)} />
      </label>
      <label>
        要求解决日期
        <input type="date" value={form.requiredResolutionDate || ""} onChange={(event) => update("requiredResolutionDate", event.target.value)} />
      </label>
      <SelectField label="不合格处置方式" value={form.nonconformingDisposition} onChange={(value) => update("nonconformingDisposition", value)}>
        <OptionList options={nonconformingDispositionOptions} />
      </SelectField>
      <SelectField label="质量影响" value={form.qualityImpactLevel} onChange={(value) => update("qualityImpactLevel", value)}>
        <OptionList options={impactLevelOptions} />
      </SelectField>
      <SelectField label="关务影响" value={form.customsImpactLevel} onChange={(value) => update("customsImpactLevel", value)}>
        <OptionList options={impactLevelOptions} />
      </SelectField>
      <SelectField label="库存影响" value={form.inventoryImpactLevel} onChange={(value) => update("inventoryImpactLevel", value)}>
        <OptionList options={impactLevelOptions} />
      </SelectField>
      <SelectField label="客户影响" value={form.customerImpactLevel} onChange={(value) => update("customerImpactLevel", value)}>
        <OptionList options={impactLevelOptions} />
      </SelectField>
      <RelatedSelect field="manualId" form={form} label="关联手册" options={options.manuals} renderLabel={getManualLabel} update={update} />
      <RelatedSelect field="salesOrderId" form={form} label="关联销售订单" options={options.salesOrders} renderLabel={(item) => selectLabel(item, ["orderNo", "buyerName"])} update={update} />
      <RelatedSelect field="qualityInspectionId" form={form} label="关联质检报告" options={options.qualityInspections} renderLabel={(item) => selectLabel(item, ["reportNo", "qualityConclusion"])} update={update} />
      <RelatedSelect field="batchCodeId" form={form} label="关联批次号" options={options.batchCodes} renderLabel={(item) => selectLabel(item, ["batchCode", "batchName"])} update={update} />
      <RelatedSelect field="importProcurementId" form={form} label="关联进口采购 / 在途" options={options.importProcurements} renderLabel={(item) => selectLabel(item, ["planNo", "procurementStatus"])} update={update} />
      <RelatedSelect field="importBatchId" form={form} label="关联进口批次" options={options.importBatches} renderLabel={(item) => selectLabel(item, ["importBatchNo", "supplierName"])} update={update} />
      <RelatedSelect field="inventoryMovementId" form={form} label="关联库存流水" options={options.inventoryMovements} renderLabel={(item) => selectLabel(item, ["movementNo", "movementType"])} update={update} />
      <RelatedSelect field="outsourcingOrderId" form={form} label="关联外发单" options={options.outsourcingOrders} renderLabel={(item) => selectLabel(item, ["outsourcingNo", "vendorName"])} update={update} />
      <RelatedSelect field="productionRecordId" form={form} label="关联生产记录" options={options.productionRecords} renderLabel={(item) => selectLabel(item, ["productionNo", "productionStage"])} update={update} />
      <RelatedSelect field="exportBatchId" form={form} label="关联出口批次" options={options.exportBatches} renderLabel={(item) => selectLabel(item, ["exportBatchNo", "exportStatus"])} update={update} />
      <RelatedSelect field="materialId" form={form} label="关联料件" options={options.materials} renderLabel={(item) => selectLabel(item, ["code", "name"])} update={update} />
      <RelatedSelect field="productItemId" form={form} label="关联成品 / 中间品" options={options.productItems} renderLabel={(item) => selectLabel(item, ["code", "name"])} update={update} />
      <label className="wide-field">
        业务编号快照
        <input value={form.relatedBusinessNoSnapshot || ""} onChange={(event) => update("relatedBusinessNoSnapshot", event.target.value)} />
      </label>
      {[
        ["description", "异常描述"],
        ["rootCauseAnalysis", "原因分析"],
        ["temporaryMeasure", "临时措施"],
        ["correctiveMeasure", "纠正措施"],
        ["preventiveMeasure", "预防措施"],
        ["finalConclusion", "最终结论"],
        ["closeReason", "关闭 / 取消原因"],
        ["remark", "备注"],
      ].map(([field, label]) => (
        <label className="wide-field" key={field}>
          {label}
          <textarea value={form[field] || ""} onChange={(event) => update(field, event.target.value)} />
        </label>
      ))}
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

function ExceptionActionForm({ errors, form, options, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <SelectField label="动作类型" value={form.actionType} onChange={(value) => update("actionType", value)}>
        <OptionList options={actionTypeOptions} />
      </SelectField>
      <label>
        动作时间
        <input type="date" value={form.actionDate || ""} onChange={(event) => update("actionDate", event.target.value)} />
      </label>
      <RelatedSelect
        field="operatorId"
        form={form}
        label="处理人"
        options={options.users}
        renderLabel={(item) => selectLabel(item, ["name", "email"])}
        update={update}
      />
      <label>
        部门
        <input value={form.department || ""} onChange={(event) => update("department", event.target.value)} />
      </label>
      <SelectField label="处理结果" value={form.resultStatus} onChange={(value) => update("resultStatus", value)}>
        <OptionList options={actionResultOptions} />
      </SelectField>
      <label className="wide-field">
        处理内容 <span className="required-mark">*</span>
        <textarea value={form.actionContent || ""} onChange={(event) => update("actionContent", event.target.value)} />
      </label>
      <label className="wide-field">
        下一步动作
        <textarea value={form.nextAction || ""} onChange={(event) => update("nextAction", event.target.value)} />
      </label>
      <label className="wide-field">
        附件说明
        <textarea value={form.attachmentNote || ""} onChange={(event) => update("attachmentNote", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark || ""} onChange={(event) => update("remark", event.target.value)} />
      </label>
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

function DetailPanel({ canAddAction, canClose, canEditAction, canSubmitReview, item, onAddAction, onClose, onEditAction, onSubmitReview }) {
  if (!item) return <div className="section-empty">请选择一条异常处置单查看详情</div>;

  const relatedParts = [
    ["手册", item.manual && getManualLabel(item.manual)],
    ["销售订单", item.salesOrder?.orderNo],
    ["质检报告", item.qualityInspection?.reportNo],
    ["批号", item.batchCode?.batchCode],
    ["进口批次", item.importBatch?.importBatchNo],
    ["出口批次", item.exportBatch?.exportBatchNo],
  ].filter(([, value]) => value);

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3 id="exception-detail-heading" tabIndex={-1}>{item.caseNo}</h3>
          <p>{item.caseTitle}</p>
        </div>
        <div className="status-stack">
          <span className={getExceptionSeverityClass(item.severityLevel)}>{item.severityLevel}</span>
          <span className={getExceptionStatusClass(item.caseStatus)}>{item.caseStatus}</span>
        </div>
      </div>

      <div className="summary-grid">
        <div><span>异常类型</span><strong>{display(item.exceptionType)}</strong></div>
        <div><span>异常来源</span><strong>{display(item.exceptionSource)}</strong></div>
        <div><span>责任部门</span><strong>{display(item.responsibleDepartment)}</strong></div>
        <div><span>责任人</span><strong>{item.responsibleUser ? selectLabel(item.responsibleUser, ["name", "email"]) : "-"}</strong></div>
        <div><span>发现时间</span><strong>{formatDate(item.discoveredAt)}</strong></div>
        <div><span>要求解决</span><strong>{formatDate(item.requiredResolutionDate)}</strong></div>
        <div><span>处置方式</span><strong>{display(item.nonconformingDisposition)}</strong></div>
        <div><span>影响等级</span><strong>质量 {item.qualityImpactLevel} / 关务 {item.customsImpactLevel} / 库存 {item.inventoryImpactLevel} / 客户 {item.customerImpactLevel}</strong></div>
      </div>

      <div className="module-surface compact-surface">
        <h4>关联业务对象</h4>
        {relatedParts.length === 0 && <p>暂未关联业务对象</p>}
        <dl className="case-reference-facts">
          {relatedParts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd translate="no">{value}</dd></div>)}
          <div><dt>业务编号快照</dt><dd translate="no">{display(item.relatedBusinessNoSnapshot)}</dd></div>
        </dl>
        <dl className="case-narrative-facts">
          {[
            ["异常描述", item.description], ["原因分析", item.rootCauseAnalysis],
            ["临时措施", item.temporaryMeasure], ["纠正措施", item.correctiveMeasure],
            ["预防措施", item.preventiveMeasure], ["最终结论", item.finalConclusion],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd translate="no">{display(value)}</dd></div>)}
        </dl>
      </div>

      <div className="section-toolbar">
        <h4>处理动作记录</h4>
        <div className="action-row">
          <button className="secondary-button" disabled={!canAddAction} onClick={() => onAddAction(item)} title={!canAddAction ? "当前角色无权执行该操作" : ""} type="button">
            新增处理动作
          </button>
          <button className="secondary-button" disabled={!canSubmitReview} onClick={() => onSubmitReview(item)} title={!canSubmitReview ? "当前角色无权执行该操作" : ""} type="button">
            提交复核
          </button>
          <button className="secondary-button" disabled={!canClose} onClick={() => onClose(item)} title={!canClose ? "当前角色无权执行该操作" : ""} type="button">
            关闭
          </button>
        </div>
      </div>
      {item.actions?.length ? (
        <BusinessRecordList label="异常处理动作列表" role="region" aria-label="异常处理动作列表" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>动作</th>
                <th>时间</th>
                <th>部门 / 处理人</th>
                <th>内容</th>
                <th>结果</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {item.actions.map((action) => (
                <tr key={action.id}>
                  <td>{action.actionType}</td>
                  <td>{formatDate(action.actionDate)}</td>
                  <td>{display(action.department)} / {action.operator ? selectLabel(action.operator, ["name", "email"]) : "-"}</td>
                  <td>{display(action.actionContent)}</td>
                  <td>{display(action.resultStatus)}</td>
                  <td>
                    <button className="link-button" disabled={!canEditAction} onClick={() => onEditAction(action)} title={!canEditAction ? "当前角色无权执行该操作" : ""} type="button">
                      编辑
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </BusinessRecordList>
      ) : (
        <div className="section-empty">暂无处理动作记录</div>
      )}
    </section>
  );
}

export default function ExceptionCaseManagementPage() {
  const [detailOpen, setDetailOpen] = useState(false);
  const { canDo } = usePermissions();
  const [filters, setFilters] = useState({ keyword: "", exceptionType: "", severityLevel: "", caseStatus: "", responsibleDepartment: "" });
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [caseForm, setCaseForm] = useState(createEmptyExceptionCaseForm());
  const [caseErrors, setCaseErrors] = useState([]);
  const [actionForm, setActionForm] = useState(createEmptyExceptionActionForm());
  const [actionErrors, setActionErrors] = useState([]);
  const [editingCase, setEditingCase] = useState(null);
  const [editingAction, setEditingAction] = useState(null);
  const [options, setOptions] = useState({
    manuals: [],
    salesOrders: [],
    qualityInspections: [],
    batchCodes: [],
    importProcurements: [],
    importBatches: [],
    inventoryMovements: [],
    outsourcingOrders: [],
    productionRecords: [],
    exportBatches: [],
    materials: [],
    productItems: [],
    users: [],
  });

  const canCreate = canDo(getExceptionActionPermission("create"));
  const canEdit = canDo(getExceptionActionPermission("edit"));
  const canDisable = canDo(getExceptionActionPermission("disable"));
  const canAssign = canDo(getExceptionActionPermission("assign"));
  const canAddAction = canDo(getExceptionActionPermission("addAction"));
  const canEditAction = canDo(getExceptionActionPermission("editAction"));
  const canSubmitReview = canDo(getExceptionActionPermission("submitReview"));
  const canClose = canDo(getExceptionActionPermission("close"));
  const canCancel = canDo(getExceptionActionPermission("cancel"));
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const batchCodeOptions = useLazyReferenceOptions({ resourceKey: "批次号", readPermission: "page.batch-codes", requestPath: "/batch-codes?pageSize=100" });
  const query = useMemo(() => buildQueryString({ ...filters, pageSize: PAGE_SIZE }), [filters]);

  async function loadOptions() {
    const sources = [
      ["manuals", "/manuals?pageSize=200"],
      ["salesOrders", "/sales-orders?pageSize=200"],
      ["qualityInspections", "/quality-inspections?pageSize=200"],
      ["importProcurements", "/import-procurements?pageSize=200"],
      ["importBatches", "/p1/import-batches?pageSize=200"],
      ["inventoryMovements", "/p1/inventory-movements?pageSize=200"],
      ["outsourcingOrders", "/p1/outsourcing-orders?pageSize=200"],
      ["productionRecords", "/p1/production-records?pageSize=200"],
      ["exportBatches", "/p1/export-batches?pageSize=200"],
      ["materials", "/materials?pageSize=200"],
      ["productItems", "/product-items?pageSize=200"],
    ];
    const entries = await Promise.all(
      sources.map(async ([key, path]) => {
        try {
          return [key, collectionOf(await apiRequest(path))];
        } catch {
          return [key, []];
        }
      }),
    );
    setOptions((current) => ({ ...current, ...Object.fromEntries(entries) }));
  }

  async function loadList() {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/exception-cases${query}`);
      const rows = data.items || [];
      setItems(rows);
      batchCodeOptions.mergeContextOptions(rows.map((item) => item.batchCode));
      mergeContextUsers(rows.flatMap((item) => [item.responsibleUser, item.discoveredBy, item.closedBy, ...(item.actions || []).flatMap((action) => [action.responsibleUser, action.handledBy])]));
      setSelected((current) => rows.find((row) => row.id === current?.id) || rows[0] || null);
    } catch (loadError) {
      setError(loadError.message || "加载异常处置单失败");
    } finally {
      setLoading(false);
    }
  }

  async function refreshSelected(itemId) {
    if (!itemId) return;
    try {
      const fresh = await apiRequest(`/exception-cases/${itemId}`);
      setSelected(fresh);
      batchCodeOptions.mergeContextOptions(fresh.batchCode);
      mergeContextUsers(fresh.responsibleUser, fresh.discoveredBy, fresh.closedBy, (fresh.actions || []).flatMap((action) => [action.responsibleUser, action.handledBy]));
      setItems((current) => current.map((item) => (item.id === fresh.id ? fresh : item)));
    } catch {
      await loadList();
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadList();
  }, [query]);

  function openCreateCase() {
    void ensureUserOptions({ allowed: canCreate });
    void batchCodeOptions.ensureOptions({ allowed: canCreate });
    setEditingCase(null);
    setCaseForm(createEmptyExceptionCaseForm());
    setCaseErrors([]);
    setModal("case");
  }

  function openEditCase(item) {
    void ensureUserOptions({ allowed: canEdit, preservedUsers: [item.responsibleUser, item.discoveredBy, item.closedBy] });
    void batchCodeOptions.ensureOptions({ allowed: canEdit, preservedOptions: [item.batchCode] });
    setEditingCase(item);
    setCaseForm(mapExceptionCaseToForm(item));
    setCaseErrors([]);
    setModal("case");
  }

  async function submitCase(event) {
    event.preventDefault();
    const errors = validateExceptionCaseForm(caseForm);
    setCaseErrors(errors);
    if (errors.length) return;
    try {
      const payload = buildExceptionCasePayload(caseForm);
      const saved = editingCase
        ? await apiRequest(`/exception-cases/${editingCase.id}`, { method: "PATCH", body: payload })
        : await apiRequest("/exception-cases", { method: "POST", body: payload });
      toast.success(editingCase ? "异常处置单已更新" : "异常处置单已创建");
      setMessage(editingCase ? "异常处置单已更新" : "异常处置单已创建");
      setModal(null);
      setSelected(saved);
      await loadList();
    } catch (submitError) {
      setCaseErrors([submitError.message || "保存异常处置单失败"]);
    }
  }

  async function disableCase(item) {
    if (!window.confirm(`确认停用异常处置单 ${item.caseNo}？停用不会删除历史处理记录，也不会自动改变库存或业务单据。`)) return;
    try {
      await apiRequest(`/exception-cases/${item.id}`, { method: "DELETE" });
      toast.success("异常处置单已停用");
      await loadList();
    } catch (disableError) {
      setError(disableError.message || "停用异常处置单失败");
    }
  }

  function openCreateAction(item) {
    void ensureUserOptions({ allowed: canAddAction, preservedUsers: [item.responsibleUser] });
    setSelected(item);
    setEditingAction(null);
    setActionForm(createEmptyExceptionActionForm());
    setActionErrors([]);
    setModal("action");
  }

  function openEditAction(action) {
    void ensureUserOptions({ allowed: canEditAction, preservedUsers: [action.responsibleUser, action.handledBy] });
    setEditingAction(action);
    setActionForm(mapExceptionActionToForm(action));
    setActionErrors([]);
    setModal("action");
  }

  async function submitAction(event) {
    event.preventDefault();
    const errors = validateExceptionActionForm(actionForm);
    setActionErrors(errors);
    if (errors.length || !selected) return;
    try {
      const payload = buildExceptionActionPayload(actionForm);
      if (editingAction) {
        await apiRequest(`/exception-case-actions/${editingAction.id}`, { method: "PATCH", body: payload });
      } else {
        await apiRequest(`/exception-cases/${selected.id}/actions`, { method: "POST", body: payload });
      }
      toast.success(editingAction ? "处理动作已更新" : "处理动作已新增");
      setModal(null);
      await refreshSelected(selected.id);
    } catch (submitError) {
      setActionErrors([submitError.message || "保存处理动作失败"]);
    }
  }

  async function postCaseAction(item, action, body = {}) {
    try {
      const updated = await apiRequest(`/exception-cases/${item.id}/${action}`, { method: "POST", body });
      setSelected(updated);
      await loadList();
      toast.success("状态已更新");
    } catch (actionError) {
      setError(actionError.message || "状态更新失败");
    }
  }

  function assignCase(item) {
    const department = window.prompt("请输入分派后的责任部门", item.responsibleDepartment || "");
    if (!department) return;
    postCaseAction(item, "assign", { responsibleDepartment: department, responsibleUserId: item.responsibleUserId || null });
  }

  function closeCase(item) {
    const finalConclusion = window.prompt("请输入最终结论", item.finalConclusion || "");
    if (!finalConclusion) return;
    const closeReason = window.prompt("请输入关闭原因", item.closeReason || "已完成处置并人工复核");
    if (!closeReason) return;
    postCaseAction(item, "close", { finalConclusion, closeReason });
  }

  function cancelCase(item) {
    const closeReason = window.prompt("请输入取消原因", item.closeReason || "");
    if (!closeReason) return;
    postCaseAction(item, "cancel", { closeReason });
  }

  return (
    <section className="page-stack record-table-workspace exception-workspace">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">风险与协同 / 内部异常台账</p>
          <h2>异常处置</h2>
          <p>登记异常、分派责任人并跟进复核。登记或关闭处置单不会冻结库存。</p>
        </div>
        {canCreate ? <button className={`primary-button ${getActionButtonClassName("createRecord")}`} onClick={openCreateCase} type="button">
          新增异常处置单
        </button> : null}
      </div>

      <PageGuide {...pageGuideContent.exceptionCases} title="处置职责与库存影响" />

      <section className="filter-panel">
        <label>
          关键词
          <input value={filters.keyword} onChange={(event) => setFilters({ ...filters, keyword: event.target.value })} placeholder="单号、标题、业务编号、原因、措施" />
        </label>
        <SelectField label="异常类型" value={filters.exceptionType} onChange={(value) => setFilters({ ...filters, exceptionType: value })}>
          <option value="">全部</option>
          <OptionList options={exceptionTypeOptions} />
        </SelectField>
        <SelectField label="严重等级" value={filters.severityLevel} onChange={(value) => setFilters({ ...filters, severityLevel: value })}>
          <option value="">全部</option>
          <OptionList options={severityLevelOptions} />
        </SelectField>
        <SelectField label="状态" value={filters.caseStatus} onChange={(value) => setFilters({ ...filters, caseStatus: value })}>
          <option value="">全部</option>
          <OptionList options={exceptionCaseStatusOptions} />
        </SelectField>
        <label>
          责任部门
          <input value={filters.responsibleDepartment} onChange={(event) => setFilters({ ...filters, responsibleDepartment: event.target.value })} />
        </label>
        <button className={`ghost-button ${getActionButtonClassName("filter")}`} onClick={loadList} type="button">
          刷新
        </button>
      </section>

      {error ? <div className="section-error">{error}</div> : null}
      {message ? <div className="section-success">{message}</div> : null}

      <section>
        <div className="list-panel">
          {loading ? <div className="section-state">正在加载异常处置单</div> : null}
          {!loading && !items.length ? <div className="section-empty">暂无异常处置单</div> : null}
          {!loading && items.length ? (
            <BusinessRecordList label="异常处置单列表" role="region" aria-label="异常处置单列表" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>单号</th>
                    <th>标题</th>
                    <th>类型</th>
                    <th>严重等级</th>
                    <th>状态</th>
                    <th>责任部门</th>
                    <th>要求解决</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr className={selected?.id === item.id ? "selected-row" : ""} key={item.id}>
                      <td>{item.caseNo}</td>
                      <td>{item.caseTitle}</td>
                      <td>{item.exceptionType}</td>
                      <td><span className={getExceptionSeverityClass(item.severityLevel)}>{item.severityLevel}</span></td>
                      <td><span className={getExceptionStatusClass(item.caseStatus)}>{item.caseStatus}</span></td>
                      <td>{display(item.responsibleDepartment)}</td>
                      <td>{formatDate(item.requiredResolutionDate)}</td>
                      <td>
                        <div className="action-row">
                          <button className="link-button" onClick={() => { setSelected(item); setDetailOpen(true); }} type="button">详情</button>
                          <button className="link-button" disabled={!canEdit} onClick={() => openEditCase(item)} title={!canEdit ? "当前角色无权执行该操作" : ""} type="button">编辑</button>
                          <button className="link-button" disabled={!canAssign} onClick={() => assignCase(item)} title={!canAssign ? "当前角色无权执行该操作" : ""} type="button">分派</button>
                          <button className="link-button danger" disabled={!canCancel} onClick={() => cancelCase(item)} title={!canCancel ? "当前角色无权执行该操作" : ""} type="button">取消</button>
                          <button className="link-button danger" disabled={!canDisable} onClick={() => disableCase(item)} title={!canDisable ? "当前角色无权执行该操作" : ""} type="button">停用</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </BusinessRecordList>
          ) : null}
        </div>

        <RecordDialog open={detailOpen} title="异常处置单" onClose={() => setDetailOpen(false)}>
        <DetailPanel
          canAddAction={canAddAction}
          canClose={canClose}
          canEditAction={canEditAction}
          canSubmitReview={canSubmitReview}
          item={selected}
          onAddAction={openCreateAction}
          onClose={closeCase}
          onEditAction={openEditAction}
          onSubmitReview={(item) => postCaseAction(item, "submit-review")}
        />
        </RecordDialog>
      </section>

      {modal === "case" ? (
        <Modal onClose={() => setModal(null)} title={editingCase ? "编辑异常处置单" : "新增异常处置单"}>
          <form className="modal-form" onSubmit={submitCase}>
            <ReferenceOptionsNotice canLoadDirectory={batchCodeOptions.canLoadDirectory} error={batchCodeOptions.error} label="批次号" loading={batchCodeOptions.loading} onRetry={() => batchCodeOptions.ensureOptions({ allowed: editingCase ? canEdit : canCreate, preservedOptions: [editingCase?.batchCode] })} />
            <ExceptionCaseForm errors={caseErrors} form={caseForm} options={{ ...options, batchCodes: batchCodeOptions.options, users }} setForm={setCaseForm} />
            <div className="form-actions">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal === "action" ? (
        <Modal onClose={() => setModal(null)} title={editingAction ? "编辑处理动作" : "新增处理动作"}>
          <form className="modal-form" onSubmit={submitAction}>
            <ExceptionActionForm errors={actionErrors} form={actionForm} options={{ ...options, users }} setForm={setActionForm} />
            <div className="form-actions">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
