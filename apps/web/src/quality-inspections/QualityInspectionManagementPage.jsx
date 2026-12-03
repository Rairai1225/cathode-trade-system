import RecordDialog from "../components/RecordDialog.jsx";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import "../components/operational-ledger-tables.css";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { apiRequest } from "../api";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import ExceptionCaseSummaryPanel from "../exception-cases/ExceptionCaseSummaryPanel";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { getManualLabel } from "../p1/manual-balance-utils.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import QualityInspectionReleaseSummaryPanel from "../quality-inspection-releases/QualityInspectionReleaseSummaryPanel";
import {
  buildQualityInspectionItemPayload,
  buildQualityInspectionPayload,
  createEmptyQualityInspectionForm,
  createEmptyQualityInspectionItemForm,
  formatDate,
  getQualityConclusionClass,
  inspectionObjectTypeOptions,
  inspectionStatusOptions,
  inspectionTypeOptions,
  mapQualityInspectionItemToForm,
  mapQualityInspectionToForm,
  qualityConclusionOptions,
  qualityGradeOptions,
  qualityItemResultOptions,
  releaseStatusOptions,
  validateQualityInspectionForm,
  validateQualityInspectionItemForm,
} from "./quality-inspection-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function selectLabel(item, fields) {
  if (!item) return "-";
  return fields.map((field) => item[field]).filter(Boolean).join(" / ") || item.id || "-";
}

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

function OptionList({ options = [] }) {
  return options.map((option) => (
    <option key={option.value || option.id || option} value={option.value || option.id || option}>
      {option.label || option.name || option.value || option}
    </option>
  ));
}

function SelectField({ children, label, value, onChange }) {
  return (
    <label>
      {label}
      <select value={value || ""} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

function QualityInspectionForm({ errors, form, options, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        质检报告编号 <span className="required-mark">*</span>
        <input value={form.reportNo || ""} onChange={(event) => update("reportNo", event.target.value)} />
      </label>
      <SelectField label="检验类型" value={form.inspectionType} onChange={(value) => update("inspectionType", value)}>
        <OptionList options={inspectionTypeOptions} />
      </SelectField>
      <SelectField label="检验对象类型" value={form.inspectionObjectType} onChange={(value) => update("inspectionObjectType", value)}>
        <OptionList options={inspectionObjectTypeOptions} />
      </SelectField>
      <label>
        关联业务编号快照
        <input value={form.relatedBusinessNoSnapshot || ""} onChange={(event) => update("relatedBusinessNoSnapshot", event.target.value)} />
      </label>
      <SelectField label="关联手册" value={form.manualId} onChange={(value) => update("manualId", value)}>
        <option value="">不关联手册</option>
        {options.manuals.map((manual) => (
          <option key={manual.id} value={manual.id}>
            {getManualLabel(manual)}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联批次号" value={form.batchCodeId} onChange={(value) => update("batchCodeId", value)}>
        <option value="">不关联批次号</option>
        {options.batchCodes.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["batchCode", "batchName"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联料件" value={form.materialId} onChange={(value) => update("materialId", value)}>
        <option value="">不关联料件</option>
        {options.materials.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["code", "name"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联成品 / 中间品" value={form.productItemId} onChange={(value) => update("productItemId", value)}>
        <option value="">不关联成品 / 中间品</option>
        {options.productItems.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["code", "name"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联供应商" value={form.supplierId} onChange={(value) => update("supplierId", value)}>
        <option value="">不关联供应商</option>
        {options.suppliers.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["supplierCode", "supplierName"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联进口采购 / 在途" value={form.importProcurementId} onChange={(value) => update("importProcurementId", value)}>
        <option value="">不关联进口采购 / 在途</option>
        {options.importProcurements.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["planNo", "procurementStatus"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联进口批次" value={form.importBatchId} onChange={(value) => update("importBatchId", value)}>
        <option value="">不关联进口批次</option>
        {options.importBatches.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["importBatchNo", "supplierName"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联生产记录" value={form.productionRecordId} onChange={(value) => update("productionRecordId", value)}>
        <option value="">不关联生产记录</option>
        {options.productionRecords.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["productionNo", "productionStage"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="关联出口批次" value={form.exportBatchId} onChange={(value) => update("exportBatchId", value)}>
        <option value="">不关联出口批次</option>
        {options.exportBatches.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["exportBatchNo", "exportStatus"])}
          </option>
        ))}
      </SelectField>
      <label>
        采样日期
        <input type="date" value={form.sampleDate || ""} onChange={(event) => update("sampleDate", event.target.value)} />
      </label>
      <label>
        检验日期
        <input type="date" value={form.inspectionDate || ""} onChange={(event) => update("inspectionDate", event.target.value)} />
      </label>
      <SelectField label="检验人员" value={form.inspectorId} onChange={(value) => update("inspectorId", value)}>
        <option value="">未指定</option>
        {options.users.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["name", "email"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="复核人员" value={form.reviewerId} onChange={(value) => update("reviewerId", value)}>
        <option value="">未指定</option>
        {options.users.map((item) => (
          <option key={item.id} value={item.id}>
            {selectLabel(item, ["name", "email"])}
          </option>
        ))}
      </SelectField>
      <SelectField label="检验状态" value={form.inspectionStatus} onChange={(value) => update("inspectionStatus", value)}>
        <OptionList options={inspectionStatusOptions} />
      </SelectField>
      <SelectField label="质量结论" value={form.qualityConclusion} onChange={(value) => update("qualityConclusion", value)}>
        <OptionList options={qualityConclusionOptions} />
      </SelectField>
      <SelectField label="质量等级" value={form.qualityGrade} onChange={(value) => update("qualityGrade", value)}>
        <OptionList options={qualityGradeOptions} />
      </SelectField>
      <SelectField label="放行状态" value={form.releaseStatus} onChange={(value) => update("releaseStatus", value)}>
        <OptionList options={releaseStatusOptions} />
      </SelectField>
      <SelectField label="记录状态" value={form.status} onChange={(value) => update("status", value)}>
        <OptionList options={["启用", "停用"]} />
      </SelectField>
      <label className="wide-field">
        报告文件说明
        <textarea value={form.reportFileNote || ""} onChange={(event) => update("reportFileNote", event.target.value)} />
      </label>
      <label className="wide-field">
        异常说明
        <textarea value={form.abnormalNote || ""} onChange={(event) => update("abnormalNote", event.target.value)} />
      </label>
      <label className="wide-field">
        处置建议
        <textarea value={form.disposalSuggestion || ""} onChange={(event) => update("disposalSuggestion", event.target.value)} />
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

function QualityInspectionItemForm({ errors, form, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        检验项目 <span className="required-mark">*</span>
        <input value={form.itemName || ""} onChange={(event) => update("itemName", event.target.value)} />
      </label>
      <label>
        标准要求
        <input value={form.standardRequirement || ""} onChange={(event) => update("standardRequirement", event.target.value)} />
      </label>
      <label>
        实测值
        <input value={form.measuredValue || ""} onChange={(event) => update("measuredValue", event.target.value)} />
      </label>
      <label>
        单位
        <input value={form.unit || ""} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <SelectField label="单项结果" value={form.result} onChange={(value) => update("result", value)}>
        <OptionList options={qualityItemResultOptions} />
      </SelectField>
      <label>
        检验方法
        <input value={form.method || ""} onChange={(event) => update("method", event.target.value)} />
      </label>
      <label>
        排序
        <input value={form.sortOrder ?? "0"} onChange={(event) => update("sortOrder", event.target.value)} />
      </label>
      <SelectField label="状态" value={form.status} onChange={(value) => update("status", value)}>
        <OptionList options={["启用", "停用"]} />
      </SelectField>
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

function DetailPanel({ canEditItem, canDisableItem, item, onCreateItem, onDisableItem, onEditItem }) {
  if (!item) {
    return <div className="section-empty">请选择一条质检报告查看详情</div>;
  }
  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3 >{item.reportNo}</h3>
          <p>{item.inspectionType} / {item.inspectionObjectType}</p>
        </div>
        <span className={getQualityConclusionClass(item.releaseStatus)}>{item.releaseStatus}</span>
      </div>
      <div className="summary-grid">
        <div><span>质量结论</span><strong>{display(item.qualityConclusion)}</strong></div>
        <div><span>检验状态</span><strong>{display(item.inspectionStatus)}</strong></div>
        <div><span>检验日期</span><strong>{formatDate(item.inspectionDate)}</strong></div>
        <div><span>批次号</span><strong>{item.batchCode?.batchCode || "-"}</strong></div>
        <div><span>料件</span><strong>{item.material ? selectLabel(item.material, ["code", "name"]) : "-"}</strong></div>
        <div><span>成品</span><strong>{item.productItem ? selectLabel(item.productItem, ["code", "name"]) : "-"}</strong></div>
      </div>
      <div className="module-surface compact-surface">
        <strong>关联对象</strong>
        <p>
          手册：{item.manual ? getManualLabel(item.manual) : "-"}；进口批次：{item.importBatch?.importBatchNo || "-"}；
          生产记录：{item.productionRecord?.productionNo || "-"}；出口批次：{item.exportBatch?.exportBatchNo || "-"}
        </p>
        <dl className="detail-grid">
          {[["报告文件说明", item.reportFileNote], ["异常说明", item.abnormalNote], ["处置建议", item.disposalSuggestion]].map(([label,value]) =>
            <div key={label}><dt>{label}</dt><dd translate="no">{display(value)}</dd></div>)}
        </dl>
      </div>
      <QualityInspectionReleaseSummaryPanel contextId={item.id} contextType="qualityInspectionReport" />
      <ExceptionCaseSummaryPanel params={{ qualityInspectionId: item.id }} />
      <div className="section-toolbar">
        <h4>检验项目明细</h4>
        {canEditItem ? <button
          className={`secondary-button ${getActionButtonClassName("createRecord")}`}
          disabled={!canEditItem}
          onClick={() => onCreateItem(item)}
          title={!canEditItem ? "当前角色无权执行该操作" : ""}
          type="button"
        >
          新增检验项目
        </button> : null}
      </div>
      {item.items?.length ? (
        <ResponsiveRecordTable label="检验项目明细" columns={["项目", "标准", "实测", "结果", "方法", "操作"]}>
          {item.items.map((row) => (
            <tr role="row" key={row.id}>
              <RecordCell label="项目">{row.itemName}</RecordCell>
              <RecordCell label="标准">{display(row.standardRequirement)}</RecordCell>
              <RecordCell label="实测">{display(row.measuredValue)} {display(row.unit) === "-" ? "" : row.unit}</RecordCell>
              <RecordCell label="结果"><span className={getQualityConclusionClass(row.result)}>{row.result}</span></RecordCell>
              <RecordCell label="方法">{display(row.method)}</RecordCell>
              <RecordCell actions>
                <div className="table-actions">
                  <button className="link-button" disabled={!canEditItem} onClick={() => onEditItem(row)} type="button">编辑</button>
                  <button className="link-button danger" disabled={!canDisableItem} onClick={() => onDisableItem(row)} type="button">停用</button>
                </div>
              </RecordCell>
            </tr>
          ))}
        </ResponsiveRecordTable>
      ) : (
        <div className="section-empty">暂无检验项目明细</div>
      )}
    </section>
  );
}

export default function QualityInspectionManagementPage() {
  const { canDo } = usePermissions();
  const [filters, setFilters] = useState({ keyword: "", inspectionType: "", qualityConclusion: "", releaseStatus: "" });
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [options, setOptions] = useState({
    manuals: [],
    batchCodes: [],
    materials: [],
    productItems: [],
    suppliers: [],
    importProcurements: [],
    importBatches: [],
    productionRecords: [],
    exportBatches: [],
    users: [],
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [modalMode, setModalMode] = useState(null);
  const [editingReport, setEditingReport] = useState(null);
  const [reportForm, setReportForm] = useState(createEmptyQualityInspectionForm());
  const [reportErrors, setReportErrors] = useState([]);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(createEmptyQualityInspectionItemForm());
  const [itemErrors, setItemErrors] = useState([]);

  const canCreate = canDo("action.qualityInspections.create");
  const canEdit = canDo("action.qualityInspections.edit");
  const canDisable = canDo("action.qualityInspections.disable");
  const canCreateItem = canDo("action.qualityInspections.itemCreate");
  const canEditItem = canDo("action.qualityInspections.itemEdit");
  const canDisableItem = canDo("action.qualityInspections.itemDisable");
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const supplierOptions = useLazyReferenceOptions({ resourceKey: "供应商", readPermission: "page.suppliers", requestPath: "/suppliers?pageSize=100" });
  const batchCodeOptions = useLazyReferenceOptions({ resourceKey: "批次号", readPermission: "page.batch-codes", requestPath: "/batch-codes?pageSize=100" });

  const query = useMemo(() => buildQueryString({ ...filters, pageSize: PAGE_SIZE }), [filters]);

  async function loadOptions() {
    const sources = [
      ["manuals", "/manuals?pageSize=200"],
      ["materials", "/materials?pageSize=200"],
      ["productItems", "/product-items?pageSize=200"],
      ["importProcurements", "/import-procurements?pageSize=200"],
      ["importBatches", "/p1/import-batches?pageSize=200"],
      ["productionRecords", "/p1/production-records?pageSize=200"],
      ["exportBatches", "/p1/export-batches?pageSize=200"],
    ];
    const entries = await Promise.all(
      sources.map(async ([key, path]) => {
        try {
          const data = await apiRequest(path);
          return [key, data.items || []];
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
      const data = await apiRequest(`/quality-inspections${query}`);
      setItems(data.items || []);
      supplierOptions.mergeContextOptions((data.items || []).map((item) => item.supplier));
      batchCodeOptions.mergeContextOptions((data.items || []).map((item) => item.batchCode));
      mergeContextUsers((data.items || []).flatMap((item) => [item.inspector, item.reviewer]));
      setSelected((current) => {
        if (!current) return data.items?.[0] || null;
        return data.items?.find((item) => item.id === current.id) || data.items?.[0] || null;
      });
    } catch (loadError) {
      setError(loadError.message || "加载质检报告失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadList();
  }, [query]);

  function openCreateReport() {
    void ensureUserOptions({ allowed: canCreate });
    void supplierOptions.ensureOptions({ allowed: canCreate });
    void batchCodeOptions.ensureOptions({ allowed: canCreate });
    setEditingReport(null);
    setReportForm(createEmptyQualityInspectionForm());
    setReportErrors([]);
    setModalMode("report");
  }

  function openEditReport(report) {
    void ensureUserOptions({ allowed: canEdit, preservedUsers: [report.inspector, report.reviewer] });
    void supplierOptions.ensureOptions({ allowed: canEdit, preservedOptions: [report.supplier] });
    void batchCodeOptions.ensureOptions({ allowed: canEdit, preservedOptions: [report.batchCode] });
    setEditingReport(report);
    setReportForm(mapQualityInspectionToForm(report));
    setReportErrors([]);
    setModalMode("report");
  }

  async function submitReport(event) {
    event.preventDefault();
    const errors = validateQualityInspectionForm(reportForm);
    setReportErrors(errors);
    if (errors.length) return;
    try {
      const payload = buildQualityInspectionPayload(reportForm);
      const saved = editingReport
        ? await apiRequest(`/quality-inspections/${editingReport.id}`, { method: "PATCH", body: payload })
        : await apiRequest("/quality-inspections", { method: "POST", body: payload });
      setMessage(editingReport ? "质检报告已更新" : "质检报告已创建");
      toast.success(editingReport ? "质检报告已更新" : "质检报告已创建");
      setModalMode(null);
      setSelected(saved);
      await loadList();
    } catch (submitError) {
      setReportErrors([submitError.message || "保存质检报告失败"]);
    }
  }

  async function disableReport(report) {
    if (!window.confirm(`确认停用质检报告 ${report.reportNo}？不会删除历史记录，也不会影响库存或出入库动作。`)) return;
    try {
      await apiRequest(`/quality-inspections/${report.id}`, { method: "DELETE" });
      toast.success("质检报告已停用");
      await loadList();
    } catch (disableError) {
      setError(disableError.message || "停用质检报告失败");
    }
  }

  function openCreateItem(report) {
    setSelected(report);
    setEditingItem(null);
    setItemForm(createEmptyQualityInspectionItemForm());
    setItemErrors([]);
    setModalMode("item");
  }

  function openEditItem(item) {
    setEditingItem(item);
    setItemForm(mapQualityInspectionItemToForm(item));
    setItemErrors([]);
    setModalMode("item");
  }

  async function submitItem(event) {
    event.preventDefault();
    const errors = validateQualityInspectionItemForm(itemForm);
    setItemErrors(errors);
    if (errors.length || !selected) return;
    try {
      const payload = buildQualityInspectionItemPayload(itemForm);
      if (editingItem) {
        await apiRequest(`/quality-inspection-items/${editingItem.id}`, { method: "PATCH", body: payload });
      } else {
        await apiRequest(`/quality-inspections/${selected.id}/items`, { method: "POST", body: payload });
      }
      toast.success(editingItem ? "检验项目已更新" : "检验项目已创建");
      setModalMode(null);
      const fresh = await apiRequest(`/quality-inspections/${selected.id}`);
      setSelected(fresh);
      await loadList();
    } catch (submitError) {
      setItemErrors([submitError.message || "保存检验项目失败"]);
    }
  }

  async function disableItem(item) {
    if (!window.confirm(`确认停用检验项目 ${item.itemName}？`)) return;
    try {
      await apiRequest(`/quality-inspection-items/${item.id}`, { method: "DELETE" });
      toast.success("检验项目已停用");
      const fresh = await apiRequest(`/quality-inspections/${selected.id}`);
      setSelected(fresh);
      await loadList();
    } catch (disableError) {
      setError(disableError.message || "停用检验项目失败");
    }
  }

  return (
    <section className="page-stack">
      <div className="page-heading">
        <p className="eyebrow">业务主线 / 质量台账</p>
        <h2>质检报告</h2>
        <p>查看来料、生产及出口检验结果。报告用于批次追溯，质量放行另行办理。</p>
      </div>

      <PageGuide {...pageGuideContent.qualityInspections} title="检验报告的用途与职责" />

      <section className="filter-panel">
        <label>
          关键词
          <input value={filters.keyword} onChange={(event) => setFilters({ ...filters, keyword: event.target.value })} placeholder="报告编号、批次号、业务编号" />
        </label>
        <SelectField label="检验类型" value={filters.inspectionType} onChange={(value) => setFilters({ ...filters, inspectionType: value })}>
          <option value="">全部</option>
          <OptionList options={inspectionTypeOptions} />
        </SelectField>
        <SelectField label="质量结论" value={filters.qualityConclusion} onChange={(value) => setFilters({ ...filters, qualityConclusion: value })}>
          <option value="">全部</option>
          <OptionList options={qualityConclusionOptions} />
        </SelectField>
        <SelectField label="放行状态" value={filters.releaseStatus} onChange={(value) => setFilters({ ...filters, releaseStatus: value })}>
          <option value="">全部</option>
          <OptionList options={releaseStatusOptions} />
        </SelectField>
        <button className="ghost-button" onClick={loadList} type="button">刷新</button>
        {canCreate ? <button
          className={`primary-button ${getActionButtonClassName("createRecord")}`}
          onClick={openCreateReport}
          type="button"
        >
          新增质检报告
        </button> : null}
      </section>

      {error ? <div className="section-error">{error}</div> : null}
      {message ? <div className="section-success">{message}</div> : null}

      <section>
        <div className="list-panel">
          {loading ? <div className="section-state">正在加载质检报告</div> : null}
          {!loading && !items.length ? <div className="section-empty">暂无质检报告</div> : null}
          {!loading && items.length ? (
            <ResponsiveRecordTable label="质检报告列表" columns={["报告编号", "检验类型", "对象", "质量结论", "放行状态", "检验日期", "操作"]}>
              {items.map((item) => (
                <tr role="row" className={selected?.id === item.id ? "selected-row" : ""} key={item.id}>
                  <RecordCell label="报告编号">{item.reportNo}</RecordCell>
                  <RecordCell label="检验类型">{item.inspectionType}</RecordCell>
                  <RecordCell label="对象">{item.inspectionObjectType}</RecordCell>
                  <RecordCell label="质量结论"><span className={getQualityConclusionClass(item.qualityConclusion)}>{item.qualityConclusion}</span></RecordCell>
                  <RecordCell label="放行状态"><span className={getQualityConclusionClass(item.releaseStatus)}>{item.releaseStatus}</span></RecordCell>
                  <RecordCell label="检验日期">{formatDate(item.inspectionDate)}</RecordCell>
                  <RecordCell actions>
                    <div className="table-actions">
                      <button className="link-button" onClick={() => { setSelected(item); setDetailOpen(true); }} type="button">详情</button>
                      <button className="link-button" disabled={!canEdit} onClick={() => openEditReport(item)} type="button">编辑</button>
                      <button className="link-button danger" disabled={!canDisable} onClick={() => disableReport(item)} type="button">停用</button>
                    </div>
                  </RecordCell>
                </tr>
              ))}
            </ResponsiveRecordTable>
          ) : null}
        </div>

        <RecordDialog open={detailOpen} title="质检报告详情" onClose={() => setDetailOpen(false)}>
        <DetailPanel
          canDisableItem={canDisableItem}
          canEditItem={canCreateItem || canEditItem}
          item={selected}
          onCreateItem={openCreateItem}
          onDisableItem={disableItem}
          onEditItem={openEditItem}
        />
        </RecordDialog>
      </section>

      {modalMode === "report" ? (
        <Modal onClose={() => setModalMode(null)} title={editingReport ? "编辑质检报告" : "新增质检报告"}>
          <form className="modal-form" onSubmit={submitReport}>
            <ReferenceOptionsNotice canLoadDirectory={supplierOptions.canLoadDirectory} error={supplierOptions.error} label="供应商" loading={supplierOptions.loading} onRetry={() => supplierOptions.ensureOptions({ allowed: editingReport ? canEdit : canCreate, preservedOptions: [editingReport?.supplier] })} />
            <ReferenceOptionsNotice canLoadDirectory={batchCodeOptions.canLoadDirectory} error={batchCodeOptions.error} label="批次号" loading={batchCodeOptions.loading} onRetry={() => batchCodeOptions.ensureOptions({ allowed: editingReport ? canEdit : canCreate, preservedOptions: [editingReport?.batchCode] })} />
            <QualityInspectionForm errors={reportErrors} form={reportForm} options={{ ...options, suppliers: supplierOptions.options, batchCodes: batchCodeOptions.options, users }} setForm={setReportForm} />
            <div className="form-actions">
              <button className="ghost-button" onClick={() => setModalMode(null)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modalMode === "item" ? (
        <Modal onClose={() => setModalMode(null)} title={editingItem ? "编辑检验项目" : "新增检验项目"}>
          <form className="modal-form" onSubmit={submitItem}>
            <QualityInspectionItemForm errors={itemErrors} form={itemForm} setForm={setItemForm} />
            <div className="form-actions">
              <button className="ghost-button" onClick={() => setModalMode(null)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
