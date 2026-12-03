import FieldRecordDialog from "../scan-events/FieldRecordDialog.jsx";
import useFieldRecordDialog from "../scan-events/useFieldRecordDialog.mjs";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import "../components/record-table-workspace.css";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  SUPPLIER_LABEL_CHECK_STATUSES,
  SUPPLIER_LABEL_PACKAGE_TYPES,
  SUPPLIER_LABEL_RECORD_BOUNDARY_TIPS,
  SUPPLIER_LABEL_RECORD_RELATIONS,
  SUPPLIER_LABEL_RELABEL_STATUSES,
  SUPPLIER_LABEL_WEIGHT_UNITS,
  activeLabel,
  buildSupplierLabelRecordCsv,
  buildSupplierLabelRecordCsvFilename,
  createEmptySupplierLabelRecordForm,
  exceptionLabel,
  formatDateOnly,
  formatWeightLabel,
  mapSupplierLabelRecordFormToPayload,
  supplierLabelRecordToForm,
  validateSupplierLabelRecordForm,
  yesNo,
} from "./supplier-label-record-utils.mjs";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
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

function OptionList({ options }) {
  return options.map((option) => (
    <option key={option} value={option}>
      {option}
    </option>
  ));
}

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">台账边界</p>
        <h3>供应商原标签留存不是上传、扫码或入库动作</h3>
        <p>
          这里记录供应商原标签、原二维码 / 条码、批号、包装号、重量等信息，用来和后续运营工厂内部二维码建立对应关系。当前页面只做台账留存，不上传真实图片、不生成二维码、不执行扫码、不改变库存。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {SUPPLIER_LABEL_RECORD_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function RelationCard() {
  return (
    <section className="filter-panel">
      <div className="subsection-header">
        <h3>和现有模块的关系</h3>
        <span className="record-count">先留痕，再进入后续二维码和入库流程</span>
      </div>
      <div className="qr-object-usage-grid">
        {SUPPLIER_LABEL_RECORD_RELATIONS.map((item) => (
          <div className="qr-object-usage-card" key={item.title}>
            <strong>{item.title}</strong>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function SupplierLabelRecordForm({
  errors,
  form,
  importBatchOptions,
  materialOptions,
  packageRuleOptions,
  setForm,
}) {
  function updateField(field, value) {
    setForm({
      ...form,
      [field]: field === "recordCode" ? value.toUpperCase() : value,
    });
  }

  function selectImportBatch(value) {
    const item = importBatchOptions.find((option) => option.id === value);
    setForm({
      ...form,
      importBatchId: value,
      supplierName: item?.supplierName || form.supplierName,
      materialId: item?.materialId || form.materialId,
      manualNoSnapshot: item?.manual?.manualNo || form.manualNoSnapshot,
      customsDeclarationNo: item?.declarationNo || form.customsDeclarationNo,
      arrivalDate: item?.expectedArrivalAt ? formatDateOnly(item.expectedArrivalAt) : form.arrivalDate,
    });
  }

  function selectMaterial(value) {
    const item = materialOptions.find((option) => option.id === value);
    setForm({
      ...form,
      materialId: value,
      supplierMaterialName: item?.name || form.supplierMaterialName,
    });
  }

  return (
    <div className="form-grid">
      <label>
        留存记录编号
        <input
          value={form.recordCode}
          onChange={(event) => updateField("recordCode", event.target.value)}
          placeholder="留空则后端自动生成"
        />
      </label>
      <label>
        关联进口批次
        <select value={form.importBatchId} onChange={(event) => selectImportBatch(event.target.value)}>
          <option value="">暂不关联进口批次</option>
          {importBatchOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.importBatchNo} - {item.supplierName}
            </option>
          ))}
        </select>
      </label>
      <label>
        关联料件
        <select value={form.materialId} onChange={(event) => selectMaterial(event.target.value)}>
          <option value="">暂不关联料件</option>
          {materialOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} - {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        关联包装规则
        <select value={form.packageRuleId} onChange={(event) => updateField("packageRuleId", event.target.value)}>
          <option value="">暂不关联包装规则</option>
          {packageRuleOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.ruleCode} - {item.itemNameSnapshot || item.objectTypeName}
            </option>
          ))}
        </select>
      </label>
      <label>
        供应商名称
        <input value={form.supplierName} onChange={(event) => updateField("supplierName", event.target.value)} />
      </label>
      <label>
        供应商标签品名
        <input
          value={form.supplierMaterialName}
          onChange={(event) => updateField("supplierMaterialName", event.target.value)}
          placeholder="按原标签记录"
        />
      </label>
      <label>
        供应商批号
        <input value={form.supplierBatchNo} onChange={(event) => updateField("supplierBatchNo", event.target.value)} />
      </label>
      <label>
        包装号 / 托盘号 / 吨袋号
        <input value={form.supplierPackageNo} onChange={(event) => updateField("supplierPackageNo", event.target.value)} />
      </label>
      <label className="wide-field">
        原二维码 / 条码内容
        <input
          value={form.supplierQrContent}
          onChange={(event) => updateField("supplierQrContent", event.target.value)}
          placeholder="人工录入原二维码、条码或包装编码内容"
        />
      </label>
      <label>
        净重
        <input inputMode="decimal" value={form.netWeight} onChange={(event) => updateField("netWeight", event.target.value)} />
      </label>
      <label>
        毛重
        <input inputMode="decimal" value={form.grossWeight} onChange={(event) => updateField("grossWeight", event.target.value)} />
      </label>
      <label>
        重量单位
        <select value={form.weightUnit} onChange={(event) => updateField("weightUnit", event.target.value)}>
          <OptionList options={SUPPLIER_LABEL_WEIGHT_UNITS} />
        </select>
      </label>
      <label>
        原包装类型
        <select value={form.packageType} onChange={(event) => updateField("packageType", event.target.value)}>
          <option value="">请选择包装类型</option>
          <OptionList options={SUPPLIER_LABEL_PACKAGE_TYPES} />
        </select>
      </label>
      <label>
        原产国 / 地区
        <input value={form.originCountry} onChange={(event) => updateField("originCountry", event.target.value)} />
      </label>
      <label>
        生产日期
        <input type="date" value={form.productionDate} onChange={(event) => updateField("productionDate", event.target.value)} />
      </label>
      <label>
        到货日期
        <input type="date" value={form.arrivalDate} onChange={(event) => updateField("arrivalDate", event.target.value)} />
      </label>
      <label>
        COA 编号
        <input value={form.coaNo} onChange={(event) => updateField("coaNo", event.target.value)} />
      </label>
      <label>
        发票号
        <input value={form.invoiceNo} onChange={(event) => updateField("invoiceNo", event.target.value)} />
      </label>
      <label>
        箱单号
        <input value={form.packingListNo} onChange={(event) => updateField("packingListNo", event.target.value)} />
      </label>
      <label>
        报关单号
        <input
          value={form.customsDeclarationNo}
          onChange={(event) => updateField("customsDeclarationNo", event.target.value)}
        />
      </label>
      <label>
        手册编号快照
        <input value={form.manualNoSnapshot} onChange={(event) => updateField("manualNoSnapshot", event.target.value)} />
      </label>
      <label>
        运营工厂内部二维码
        <input
          value={form.internalQrCode}
          onChange={(event) => updateField("internalQrCode", event.target.value)}
          placeholder="当前可留空，后续二维码任务再绑定"
        />
      </label>
      <label className="wide-field">
        原标签照片路径 / URL / 附件说明
        <input
          value={form.originalLabelPhotoPath}
          onChange={(event) => updateField("originalLabelPhotoPath", event.target.value)}
          placeholder="例如 local://demo/supplier-label-ni-001.jpg 或 待上传"
        />
      </label>
      <label className="wide-field">
        外包装照片路径 / URL / 附件说明
        <input value={form.packagePhotoPath} onChange={(event) => updateField("packagePhotoPath", event.target.value)} />
      </label>
      <label className="wide-field">
        换标后照片路径 / URL / 附件说明
        <input value={form.relabeledPhotoPath} onChange={(event) => updateField("relabeledPhotoPath", event.target.value)} />
      </label>
      <label>
        核对状态
        <select value={form.checkStatus} onChange={(event) => updateField("checkStatus", event.target.value)}>
          <OptionList options={SUPPLIER_LABEL_CHECK_STATUSES} />
        </select>
      </label>
      <label>
        换标状态
        <select value={form.relabelStatus} onChange={(event) => updateField("relabelStatus", event.target.value)}>
          <OptionList options={SUPPLIER_LABEL_RELABEL_STATUSES} />
        </select>
      </label>
      <label className="checkbox-field">
        <input checked={form.bondedFlag} onChange={(event) => updateField("bondedFlag", event.target.checked)} type="checkbox" />
        是否保税相关
      </label>
      <label className="checkbox-field">
        <input checked={form.exceptionFlag} onChange={(event) => updateField("exceptionFlag", event.target.checked)} type="checkbox" />
        是否异常
      </label>
      <label className="checkbox-field">
        <input checked={form.isActive} onChange={(event) => updateField("isActive", event.target.checked)} type="checkbox" />
        是否启用
      </label>
      <label className="wide-field">
        异常说明
        <textarea value={form.exceptionNote} onChange={(event) => updateField("exceptionNote", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => updateField("remark", event.target.value)} />
      </label>
      <div className="action-warning-box action-boundary-note wide-field">
        图片路径 / URL 只是台账字段，不会上传真实照片；换标完成也不等于库存已入库。
      </div>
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

function SupplierLabelRecordTable({ items, loading, onEdit, onSelect, onToggleActive, selectedId }) {
  if (loading) return <div className="section-state">正在加载供应商原标签留存记录</div>;
  if (!items.length) return <div className="section-empty">暂无供应商原标签留存记录</div>;

  return (
    <BusinessRecordList label="供应商原标签留存列表" role="region" aria-label="供应商原标签留存列表" tabIndex={0}>
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>记录编号</th>
            <th>供应商 / 品名</th>
            <th>批号 / 包装号</th>
            <th>重量</th>
            <th>核对 / 换标</th>
            <th>异常</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{item.recordCode}</td>
              <td>
                <strong>{item.supplierName}</strong>
                <div className="muted-text">{item.supplierMaterialName}</div>
              </td>
              <td>
                {item.supplierBatchNo}
                <div className="muted-text">{item.supplierPackageNo}</div>
              </td>
              <td>
                {item.netWeightLabel}
                <div className="muted-text">毛重 {item.grossWeightLabel}</div>
              </td>
              <td>
                {item.checkStatus}
                <div className="muted-text">{item.relabelStatus}</div>
              </td>
              <td>
                <span className={item.exceptionFlag ? "status-badge warning" : "status-badge success"}>
                  {exceptionLabel(item.exceptionFlag)}
                </span>
              </td>
              <td>
                <span className={item.isActive ? "status-badge success" : "status-badge warning"}>
                  {activeLabel(item.isActive)}
                </span>
              </td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <button className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </button>
                  <button
                    className={item.isActive ? "link-button danger" : "link-button"}
                    onClick={() => onToggleActive(item)}
                    type="button"
                  >
                    {item.isActive ? "停用" : "启用"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function SupplierLabelRecordDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条原标签留存记录查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载原标签留存详情</div>
      </section>
    );
  }

  const current = detail || item;
  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <p className="eyebrow">供应商原标签留存详情</p>
          <h3>{current.recordCode}</h3>
        </div>
        <span className={current.isActive ? "status-badge success" : "status-badge warning"}>
          {activeLabel(current.isActive)}
        </span>
      </div>
      <div className="action-warning-box action-boundary-note">
        这是原标签信息台账，不是图片上传、二维码生成、PDA 扫码或入库确认。库存流水只会由后续正式入库确认动作生成。
      </div>

      <div className="section-title-row">
        <h4>供应商原标签信息</h4>
      </div>
      <div className="detail-grid">
        <div>
          <span>供应商</span>
          <strong>{current.supplierName}</strong>
        </div>
        <div>
          <span>供应商品名</span>
          <strong>{current.supplierMaterialName}</strong>
        </div>
        <div>
          <span>供应商批号</span>
          <strong>{current.supplierBatchNo}</strong>
        </div>
        <div>
          <span>包装号</span>
          <strong>{current.supplierPackageNo}</strong>
        </div>
        <div className="wide-field">
          <span>原二维码 / 条码内容</span>
          <strong>{display(current.supplierQrContent)}</strong>
        </div>
      </div>

      <div className="section-title-row">
        <h4>重量和包装信息</h4>
      </div>
      <div className="detail-grid">
        <div>
          <span>净重</span>
          <strong>{formatWeightLabel(current.netWeight, current.weightUnit)}</strong>
        </div>
        <div>
          <span>毛重</span>
          <strong>{formatWeightLabel(current.grossWeight, current.weightUnit)}</strong>
        </div>
        <div>
          <span>原包装类型</span>
          <strong>{display(current.packageType)}</strong>
        </div>
        <div>
          <span>原产国 / 地区</span>
          <strong>{display(current.originCountry)}</strong>
        </div>
        <div>
          <span>生产日期</span>
          <strong>{formatDateOnly(current.productionDate)}</strong>
        </div>
        <div>
          <span>到货日期</span>
          <strong>{formatDateOnly(current.arrivalDate)}</strong>
        </div>
      </div>

      <div className="section-title-row">
        <h4>关联进口批次 / 手册 / 料件</h4>
      </div>
      <div className="detail-grid">
        <div>
          <span>进口批次</span>
          <strong>{current.importBatch?.importBatchNo || "-"}</strong>
        </div>
        <div>
          <span>料件</span>
          <strong>{current.material ? `${current.material.code} / ${current.material.name}` : "-"}</strong>
        </div>
        <div>
          <span>包装规则</span>
          <strong>{current.packageRule?.ruleCode || "-"}</strong>
        </div>
        <div>
          <span>手册编号快照</span>
          <strong>{display(current.manualNoSnapshot)}</strong>
        </div>
        <div>
          <span>COA / 发票 / 箱单</span>
          <strong>{[current.coaNo, current.invoiceNo, current.packingListNo].filter(Boolean).join(" / ") || "-"}</strong>
        </div>
        <div>
          <span>报关单号</span>
          <strong>{display(current.customsDeclarationNo)}</strong>
        </div>
      </div>

      <div className="section-title-row">
        <h4>照片路径 / 换标状态 / 异常</h4>
      </div>
      <div className="detail-grid">
        <div>
          <span>原标签照片路径</span>
          <strong>{display(current.originalLabelPhotoPath)}</strong>
        </div>
        <div>
          <span>外包装照片路径</span>
          <strong>{display(current.packagePhotoPath)}</strong>
        </div>
        <div>
          <span>换标后照片路径</span>
          <strong>{display(current.relabeledPhotoPath)}</strong>
        </div>
        <div>
          <span>内部二维码预留</span>
          <strong>{display(current.internalQrCode)}</strong>
        </div>
        <div>
          <span>核对 / 换标</span>
          <strong>
            {current.checkStatus} / {current.relabelStatus}
          </strong>
        </div>
        <div>
          <span>异常</span>
          <strong>{exceptionLabel(current.exceptionFlag)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>异常说明</span>
        <p>{display(current.exceptionNote)}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
      <div className="detail-grid">
        <div>
          <span>创建时间</span>
          <strong>{formatDateTime(current.createdAt)}</strong>
        </div>
        <div>
          <span>更新时间</span>
          <strong>{formatDateTime(current.updatedAt)}</strong>
        </div>
      </div>
    </section>
  );
}

function normalizeApiError(error) {
  if (error?.code === "DUPLICATE_RECORD_CODE" || /留存记录编号已存在/.test(error?.message || "")) {
    return "留存记录编号已存在，请换一个编号";
  }
  return error?.message || "操作失败";
}

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildSupplierLabelRecordCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function SupplierLabelRecordManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    supplierName: "",
    importBatchId: "",
    materialId: "",
    checkStatus: "",
    relabelStatus: "",
    exceptionFlag: "",
    active: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const viewer = useFieldRecordDialog("/supplier-label-records", "原标签详情加载失败");
  const { detail, loading: detailLoading, selectedItem } = viewer;
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importBatchOptions, setImportBatchOptions] = useState([]);
  const [materialOptions, setMaterialOptions] = useState([]);
  const [packageRuleOptions, setPackageRuleOptions] = useState([]);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadReferenceOptions() {
    try {
      const [importBatches, materials, packageRules] = await Promise.all([
        apiRequest("/p1/import-batches?page=1&pageSize=100"),
        apiRequest("/materials?page=1&pageSize=100&status=启用"),
        apiRequest("/package-rules/options"),
      ]);
      setImportBatchOptions(importBatches.items || []);
      setMaterialOptions(materials.items || []);
      setPackageRuleOptions(packageRules.items || []);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  async function loadRecords(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        supplierName: filters.supplierName,
        importBatchId: filters.importBatchId,
        materialId: filters.materialId,
        checkStatus: filters.checkStatus,
        relabelStatus: filters.relabelStatus,
        exceptionFlag: filters.exceptionFlag,
        active: filters.active,
      });
      const data = await apiRequest(`/supplier-label-records${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(normalizeApiError(error));
    } finally {
      setListLoading(false);
    }
  }


  useEffect(() => {
    loadReferenceOptions();
  }, []);

  useEffect(() => {
    loadRecords(page);
  }, [page, filters.importBatchId, filters.materialId, filters.checkStatus, filters.relabelStatus, filters.exceptionFlag, filters.active]);

  function resetMessages() {
    setMessage("");
    setListError("");
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadRecords(1);
  }

  function openModal(item) {
    resetMessages();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? supplierLabelRecordToForm(item) : createEmptySupplierLabelRecordForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors = validateSupplierLabelRecordForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/supplier-label-records/${modal.item.id}` : "/supplier-label-records";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapSupplierLabelRecordFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadRecords(page);
      if (selectedItem) await viewer.load(selectedItem);
    } catch (error) {
      setFormErrors([normalizeApiError(error)]);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item) {
    const confirmed = window.confirm(
      item.isActive
        ? `确认停用留存记录 ${item.recordCode} 吗？停用不会删除历史追溯信息，也不会删除任何文件。`
        : `确认启用留存记录 ${item.recordCode} 吗？启用后可继续作为供应商原标签台账查看和选择。`,
    );
    if (!confirmed) return;

    resetMessages();
    try {
      if (item.isActive) {
        await apiRequest(`/supplier-label-records/${item.id}`, { method: "DELETE" });
        setMessage("停用成功");
      } else {
        await apiRequest(`/supplier-label-records/${item.id}`, {
          method: "PATCH",
          body: { isActive: true },
        });
        setMessage("启用成功");
      }
      await loadRecords(page);
      if (selectedItem?.id === item.id) await viewer.load(item);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  async function loadFilteredRecordsForExport() {
    return readFilteredCsvPages(page => {
      const query = buildQueryString({ ...filters, page, pageSize: EXPORT_PAGE_SIZE });
      return apiRequest(`/supplier-label-records${query}`);
    });
  }

  async function exportCsv() {
    setExporting(true);
    resetMessages();
    try {
      const exportItems = await loadFilteredRecordsForExport();
      triggerCsvDownload(buildSupplierLabelRecordCsv(exportItems));
      setMessage(`已导出 ${exportItems.length} 条供应商原标签留存记录`);
    } catch (error) {
      setListError(normalizeApiError(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="customer-page record-table-workspace">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">保税闭环管理</p>
          <h2>供应商原标签留存</h2>
        </div>
        <div className="detail-actions">
          <button className="ghost-button compact" disabled={exporting} onClick={exportCsv} type="button">
            {exporting ? "导出中" : "导出对照表"}
          </button>
          <button className="primary-button compact" onClick={() => openModal()} type="button">
            新增留存记录
          </button>
        </div>
      </div>

      <PageGuide {...pageGuideContent.supplierLabelRecords} />
      <BoundaryCard />
      <RelationCard />
      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form dictionary-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="记录编号、供应商、批号、包装号、原二维码"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            供应商
            <input
              placeholder="供应商名称"
              value={filters.supplierName}
              onChange={(event) => setFilters({ ...filters, supplierName: event.target.value })}
            />
          </label>
          <label>
            进口批次
            <select value={filters.importBatchId} onChange={(event) => changeFilter("importBatchId", event.target.value)}>
              <option value="">全部进口批次</option>
              {importBatchOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.importBatchNo}
                </option>
              ))}
            </select>
          </label>
          <label>
            料件
            <select value={filters.materialId} onChange={(event) => changeFilter("materialId", event.target.value)}>
              <option value="">全部料件</option>
              {materialOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} - {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            核对状态
            <select value={filters.checkStatus} onChange={(event) => changeFilter("checkStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={SUPPLIER_LABEL_CHECK_STATUSES} />
            </select>
          </label>
          <label>
            换标状态
            <select value={filters.relabelStatus} onChange={(event) => changeFilter("relabelStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={SUPPLIER_LABEL_RELABEL_STATUSES} />
            </select>
          </label>
          <label>
            是否异常
            <select value={filters.exceptionFlag} onChange={(event) => changeFilter("exceptionFlag", event.target.value)}>
              <option value="">全部</option>
              <option value="true">异常</option>
              <option value="false">正常</option>
            </select>
          </label>
          <label>
            是否启用
            <select value={filters.active} onChange={(event) => changeFilter("active", event.target.value)}>
              <option value="">全部</option>
              <option value="true">启用</option>
              <option value="false">停用</option>
            </select>
          </label>
          <button className="secondary-button compact" type="submit">
            搜索
          </button>
        </form>
      </section>

      <section className="list-panel">
          <div className="section-title-row">
            <h3>供应商原标签留存列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <SupplierLabelRecordTable
            items={items}
            loading={listLoading}
            onEdit={openModal}
            onSelect={viewer.show}
            onToggleActive={toggleActive}
            selectedId={selectedItem?.id}
          />
          <div className="pagination">
            <button disabled={page <= 1} onClick={() => setPage((current) => Math.max(current - 1, 1))} type="button">
              上一页
            </button>
            <span>
              第 {page} / {totalPages} 页
            </span>
            <button disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(current + 1, totalPages))} type="button">
              下一页
            </button>
          </div>
      </section>
      <FieldRecordDialog viewer={viewer} title="原标签留存详情">
        <SupplierLabelRecordDetail detail={detail} item={selectedItem} loading={detailLoading} />
      </FieldRecordDialog>

      {modal ? (
        <Modal onClose={() => setModal(null)} title={modal.mode === "edit" ? "编辑留存记录" : "新增留存记录"}>
          <form onSubmit={submitModal}>
            <SupplierLabelRecordForm
              errors={formErrors}
              form={modal.form}
              importBatchOptions={importBatchOptions}
              materialOptions={materialOptions}
              packageRuleOptions={packageRuleOptions}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className="primary-button" disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
