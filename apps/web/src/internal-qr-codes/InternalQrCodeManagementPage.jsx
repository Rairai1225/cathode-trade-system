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
  INTERNAL_QR_BOUNDARY_TIPS,
  INTERNAL_QR_PACKAGE_TYPES,
  INTERNAL_QR_PACKAGE_UNITS,
  INTERNAL_QR_PRINT_STATUS_OPTIONS,
  INTERNAL_QR_STATUS_OPTIONS,
  buildInternalQrCodeCsv,
  buildInternalQrCodeCsvFilename,
  createEmptyInternalQrBatchForm,
  createEmptyInternalQrForm,
  internalQrBatchToPayload,
  internalQrCodeToForm,
  internalQrCodeToPayload,
  validateInternalQrBatchForm,
  validateInternalQrForm,
  validateInternalQrVoidForm,
} from "./internal-qr-code-utils.mjs";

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

function formatWeight(value, unit) {
  if (value === undefined || value === null || value === "") return "待确认";
  return `${value} ${unit || "kg"}`;
}

function yesNo(value) {
  return value ? "是" : "否";
}

function normalizeApiError(error) {
  if (error?.code === "DUPLICATE_SUPPLIER_LABEL_QR") {
    return error.message || "该供应商原标签已生成未作废的内部二维码";
  }
  if (/UNIQUE constraint failed/.test(error?.message || "")) {
    return "二维码编号已存在，请刷新后重试";
  }
  return error?.message || "操作失败";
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

function ErrorText({ errors, field }) {
  return errors[field] ? <span className="field-error">{errors[field]}</span> : null;
}

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">台账边界</p>
        <h3>二维码台账不是二维码图片，也不是标签打印</h3>
        <p>
          这里生成和维护运营工厂内部二维码编号。当前页面只生成二维码台账，不生成二维码图片、不打印标签、不执行扫码、不改变库存，也不代表货物已经入库。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {INTERNAL_QR_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function RelationCard() {
  const items = [
    { title: "标签扫码编码库", text: "提供 YL、QQT、CP、TP 等对象类型编码，二维码编号中的对象码来自这里。" },
    { title: "物料包装规则", text: "提供包装类型、包装单位和默认重量建议；默认重量待确认时不能当作 0。" },
    { title: "供应商原标签留存", text: "可带出供应商批号、包装号、重量、进口批次和料件，帮助建立换标对应关系。" },
    { title: "状态流转规则", text: "后续扫码或业务动作会读取状态规则，本页只设置初始台账状态。" },
    { title: "库存流水", text: "只有后续入库、外发、生产或出口确认才会生成库存流水，本页不会生成。" },
  ];

  return (
    <section className="filter-panel">
      <div className="subsection-header">
        <h3>和现有模块的关系</h3>
        <span className="record-count">先生成编号台账，后续再打印、扫码和入库</span>
      </div>
      <div className="qr-object-usage-grid">
        {items.map((item) => (
          <div className="qr-object-usage-card" key={item.title}>
            <strong>{item.title}</strong>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function InternalQrForm({
  batchMode = false,
  editMode = false,
  errors,
  form,
  importBatchOptions,
  materialOptions,
  objectTypeOptions,
  packageRuleOptions,
  productItemOptions,
  setForm,
  supplierLabelOptions,
}) {
  function updateField(field, value) {
    const next = { ...form, [field]: field === "objectTypeCode" ? value.toUpperCase() : value };

    if (field === "supplierLabelRecordId") {
      const selected = supplierLabelOptions.find((item) => item.id === value);
      if (selected) {
        next.importBatchId = selected.importBatchId || next.importBatchId;
        next.materialId = selected.materialId || next.materialId;
        next.packageRuleId = selected.packageRuleId || next.packageRuleId;
        next.supplierBatchNoSnapshot = selected.supplierBatchNo || next.supplierBatchNoSnapshot;
        next.supplierPackageNoSnapshot = selected.supplierPackageNo || next.supplierPackageNoSnapshot;
        next.netWeight = selected.netWeight === null || selected.netWeight === undefined ? next.netWeight : String(selected.netWeight);
        next.grossWeight = selected.grossWeight === null || selected.grossWeight === undefined ? next.grossWeight : String(selected.grossWeight);
        next.weightUnit = selected.weightUnit || next.weightUnit;
        next.packageType = selected.packageType || next.packageType;
      }
    }

    if (field === "packageRuleId") {
      const selected = packageRuleOptions.find((item) => item.id === value);
      if (selected) {
        next.objectTypeCode = selected.objectTypeCode || next.objectTypeCode;
        next.materialId = selected.materialId || next.materialId;
        next.productItemId = selected.productItemId || next.productItemId;
        next.itemNameSnapshot = selected.itemNameSnapshot || next.itemNameSnapshot;
        next.packageType = selected.packageType || next.packageType;
        next.packageUnit = selected.packageUnit || next.packageUnit;
        next.netWeight = selected.defaultNetWeight === null || selected.defaultNetWeight === undefined ? next.netWeight : String(selected.defaultNetWeight);
        next.grossWeight = selected.defaultGrossWeight === null || selected.defaultGrossWeight === undefined ? next.grossWeight : String(selected.defaultGrossWeight);
        next.weightUnit = selected.weightUnit || next.weightUnit;
      }
    }

    if (field === "materialId") {
      const selected = materialOptions.find((item) => item.id === value);
      if (selected) next.itemNameSnapshot = selected.name || next.itemNameSnapshot;
    }
    if (field === "productItemId") {
      const selected = productItemOptions.find((item) => item.id === value);
      if (selected) next.itemNameSnapshot = selected.name || next.itemNameSnapshot;
    }
    if (field === "importBatchId") {
      const selected = importBatchOptions.find((item) => item.id === value);
      if (selected) {
        next.batchNoSnapshot = selected.importBatchNo || next.batchNoSnapshot;
        next.materialId = selected.materialId || next.materialId;
      }
    }

    setForm(next);
  }

  return (
    <div className="form-grid">
      {batchMode ? (
        <label>
          生成数量
          <input type="number" min="1" max="100" value={form.quantity} onChange={(event) => updateField("quantity", event.target.value)} />
          <ErrorText errors={errors} field="quantity" />
        </label>
      ) : null}

      <label>
        对象类型
        <select disabled={editMode} value={form.objectTypeCode} onChange={(event) => updateField("objectTypeCode", event.target.value)}>
          <option value="">请选择对象类型</option>
          {objectTypeOptions.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} / {item.name} / {item.category}
            </option>
          ))}
        </select>
        <ErrorText errors={errors} field="objectTypeCode" />
      </label>

      <label>
        包装规则
        <select disabled={editMode} value={form.packageRuleId} onChange={(event) => updateField("packageRuleId", event.target.value)}>
          <option value="">可不选</option>
          {packageRuleOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.ruleCode} / {item.objectTypeCode} / {item.itemNameSnapshot}
            </option>
          ))}
        </select>
      </label>

      {!batchMode ? (
        <label>
          供应商原标签记录
          <select disabled={editMode} value={form.supplierLabelRecordId} onChange={(event) => updateField("supplierLabelRecordId", event.target.value)}>
            <option value="">可不选</option>
            {supplierLabelOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.recordCode} / {item.supplierBatchNo} / {item.supplierPackageNo}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="action-boundary-note">批量生成不绑定单条供应商原标签，避免一条原标签生成多个内部码。</div>
      )}

      <label>
        进口批次
        <select disabled={editMode} value={form.importBatchId} onChange={(event) => updateField("importBatchId", event.target.value)}>
          <option value="">可不选</option>
          {importBatchOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.importBatchNo} / {item.supplierName}
            </option>
          ))}
        </select>
      </label>

      <label>
        料件
        <select disabled={editMode} value={form.materialId} onChange={(event) => updateField("materialId", event.target.value)}>
          <option value="">可不选</option>
          {materialOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} / {item.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        成品/中间品
        <select disabled={editMode} value={form.productItemId} onChange={(event) => updateField("productItemId", event.target.value)}>
          <option value="">可不选</option>
          {productItemOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} / {item.name}
            </option>
          ))}
        </select>
        <ErrorText errors={errors} field="productItemId" />
      </label>

      <label>
        物料或对象名称快照
        <input value={form.itemNameSnapshot} onChange={(event) => updateField("itemNameSnapshot", event.target.value)} />
      </label>
      <label>
        批号快照
        <input value={form.batchNoSnapshot} onChange={(event) => updateField("batchNoSnapshot", event.target.value)} />
      </label>
      <label>
        供应商批号快照
        <input value={form.supplierBatchNoSnapshot} onChange={(event) => updateField("supplierBatchNoSnapshot", event.target.value)} />
      </label>
      <label>
        供应商包装号快照
        <input value={form.supplierPackageNoSnapshot} onChange={(event) => updateField("supplierPackageNoSnapshot", event.target.value)} />
      </label>

      <label>
        包装类型
        <select value={form.packageType} onChange={(event) => updateField("packageType", event.target.value)}>
          <option value="">待确认</option>
          <OptionList options={INTERNAL_QR_PACKAGE_TYPES} />
        </select>
      </label>
      <label>
        包装单位
        <select value={form.packageUnit} onChange={(event) => updateField("packageUnit", event.target.value)}>
          <option value="">待确认</option>
          <OptionList options={INTERNAL_QR_PACKAGE_UNITS} />
        </select>
      </label>
      <label>
        净重
        <input type="number" min="0" step="0.0001" value={form.netWeight} onChange={(event) => updateField("netWeight", event.target.value)} />
        <ErrorText errors={errors} field="netWeight" />
      </label>
      <label>
        毛重
        <input type="number" min="0" step="0.0001" value={form.grossWeight} onChange={(event) => updateField("grossWeight", event.target.value)} />
        <ErrorText errors={errors} field="grossWeight" />
      </label>
      <label>
        重量单位
        <select value={form.weightUnit} onChange={(event) => updateField("weightUnit", event.target.value)}>
          <option value="kg">kg</option>
          <option value="吨">吨</option>
        </select>
      </label>
      <label>
        当前库位
        <input value={form.currentLocation} onChange={(event) => updateField("currentLocation", event.target.value)} placeholder="例如：原料仓" />
      </label>
      {!editMode ? (
        <label>
          生成日期
          <input type="date" value={form.sequenceDate} onChange={(event) => updateField("sequenceDate", event.target.value)} />
        </label>
      ) : null}
      <label className="checkbox-row">
        <input type="checkbox" checked={form.bondedFlag} onChange={(event) => updateField("bondedFlag", event.target.checked)} />
        保税相关
      </label>
      <label className="form-full">
        备注
        <textarea rows={3} value={form.remark} onChange={(event) => updateField("remark", event.target.value)} />
      </label>
    </div>
  );
}

function DetailPanel({ detail, loading, onEdit, onVoid }) {
  const current = detail;
  if (loading) return <section className="detail-panel">加载详情中...</section>;
  if (!current) return <section className="detail-panel empty-panel">选择一条二维码台账查看详情。</section>;

  return (
    <section className="detail-panel">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">二维码详情</p>
          <h3>{current.qrCode}</h3>
        </div>
        <div className="detail-actions">
          {current.status !== "已作废" ? (
            <>
              <button className="ghost-button compact" onClick={() => onEdit(current)} type="button">
                编辑基础信息
              </button>
              <button className="danger-button compact" onClick={() => onVoid(current)} type="button">
                作废
              </button>
            </>
          ) : null}
        </div>
      </div>
      <div className="detail-grid">
        <div>
          <span>对象类型</span>
          <strong>{current.objectTypeCode} / {current.objectTypeName}</strong>
        </div>
        <div>
          <span>对象分类</span>
          <strong>{current.objectCategory}</strong>
        </div>
        <div>
          <span>状态</span>
          <strong>{current.status}</strong>
        </div>
        <div>
          <span>打印状态</span>
          <strong>{current.printStatus} / {current.printCount || 0} 次</strong>
        </div>
        <div>
          <span>生成日期</span>
          <strong>{display(current.sequenceDate)}</strong>
        </div>
        <div>
          <span>流水号</span>
          <strong>{current.sequenceNo}</strong>
        </div>
      </div>

      <div className="sub-panel">
        <h4>关联来源</h4>
        <div className="detail-grid">
          <div>
            <span>包装规则</span>
            <strong>{current.packageRule?.ruleCode || "-"}</strong>
          </div>
          <div>
            <span>供应商原标签</span>
            <strong>{current.supplierLabelRecord?.recordCode || "-"}</strong>
          </div>
          <div>
            <span>进口批次</span>
            <strong>{current.importBatch?.importBatchNo || "-"}</strong>
          </div>
          <div>
            <span>手册</span>
            <strong>{current.manual?.manualNo || "-"}</strong>
          </div>
          <div>
            <span>料件</span>
            <strong>{current.material ? `${current.material.code} / ${current.material.name}` : "-"}</strong>
          </div>
          <div>
            <span>成品/中间品</span>
            <strong>{current.productItem ? `${current.productItem.code} / ${current.productItem.name}` : "-"}</strong>
          </div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>包装和重量</h4>
        <div className="detail-grid">
          <div>
            <span>名称快照</span>
            <strong>{display(current.itemNameSnapshot)}</strong>
          </div>
          <div>
            <span>批号快照</span>
            <strong>{display(current.batchNoSnapshot)}</strong>
          </div>
          <div>
            <span>供应商批号</span>
            <strong>{display(current.supplierBatchNoSnapshot)}</strong>
          </div>
          <div>
            <span>供应商包装号</span>
            <strong>{display(current.supplierPackageNoSnapshot)}</strong>
          </div>
          <div>
            <span>包装</span>
            <strong>{display(current.packageType)} / {display(current.packageUnit)}</strong>
          </div>
          <div>
            <span>净重 / 毛重</span>
            <strong>{formatWeight(current.netWeight, current.weightUnit)} / {formatWeight(current.grossWeight, current.weightUnit)}</strong>
          </div>
          <div>
            <span>当前库位</span>
            <strong>{display(current.currentLocation)}</strong>
          </div>
          <div>
            <span>保税相关</span>
            <strong>{yesNo(current.bondedFlag)}</strong>
          </div>
        </div>
      </div>

      <div className="detail-note">
        <span>边界提示</span>
        <p>{current.boundaryNote}</p>
      </div>
      {current.voidReason ? (
        <div className="detail-note">
          <span>作废原因</span>
          <p>{current.voidReason}</p>
        </div>
      ) : null}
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

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildInternalQrCodeCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function InternalQrCodeManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    objectTypeCode: "",
    status: "",
    printStatus: "",
    importBatchId: "",
    materialId: "",
    productItemId: "",
    supplierLabelRecordId: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const viewer = useFieldRecordDialog("/internal-qr-codes", "二维码详情加载失败");
  const { detail, loading: detailLoading, selectedItem } = viewer;
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [objectTypeOptions, setObjectTypeOptions] = useState([]);
  const [packageRuleOptions, setPackageRuleOptions] = useState([]);
  const [supplierLabelOptions, setSupplierLabelOptions] = useState([]);
  const [importBatchOptions, setImportBatchOptions] = useState([]);
  const [materialOptions, setMaterialOptions] = useState([]);
  const [productItemOptions, setProductItemOptions] = useState([]);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadReferenceOptions() {
    try {
      const [objectTypes, packageRules, supplierLabels, importBatches, materials, productItems] = await Promise.all([
        apiRequest("/qr-object-codes/options"),
        apiRequest("/package-rules/options"),
        apiRequest("/supplier-label-records/options"),
        apiRequest("/p1/import-batches?page=1&pageSize=100"),
        apiRequest("/materials?page=1&pageSize=100&status=启用"),
        apiRequest("/product-items?page=1&pageSize=100&status=启用"),
      ]);
      setObjectTypeOptions(objectTypes.items || []);
      setPackageRuleOptions(packageRules.items || []);
      setSupplierLabelOptions(supplierLabels.items || []);
      setImportBatchOptions(importBatches.items || []);
      setMaterialOptions(materials.items || []);
      setProductItemOptions(productItems.items || []);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  async function loadRecords(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...filters });
      const data = await apiRequest(`/internal-qr-codes${query}`);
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
  }, [page, filters.objectTypeCode, filters.status, filters.printStatus, filters.importBatchId, filters.materialId, filters.productItemId, filters.supplierLabelRecordId]);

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

  function openCreateModal() {
    resetMessages();
    setFormErrors({});
    setModal({ mode: "create", form: createEmptyInternalQrForm() });
  }

  function openBatchModal() {
    resetMessages();
    setFormErrors({});
    setModal({ mode: "batch", form: createEmptyInternalQrBatchForm() });
  }

  function openEditModal(item) {
    resetMessages();
    setFormErrors({});
    setModal({ mode: "edit", item, form: internalQrCodeToForm(item) });
  }

  function openVoidModal(item) {
    resetMessages();
    setFormErrors({});
    setModal({ mode: "void", item, form: { voidReason: "" } });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors =
      modal.mode === "batch"
        ? validateInternalQrBatchForm(modal.form)
        : modal.mode === "void"
          ? validateInternalQrVoidForm(modal.form)
          : validateInternalQrForm(modal.form);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      if (modal.mode === "create") {
        await apiRequest("/internal-qr-codes", { method: "POST", body: internalQrCodeToPayload(modal.form) });
        setMessage("内部二维码台账已生成");
      } else if (modal.mode === "batch") {
        const result = await apiRequest("/internal-qr-codes/batch-generate", { method: "POST", body: internalQrBatchToPayload(modal.form) });
        setMessage(`已批量生成 ${result.total || result.items?.length || 0} 条内部二维码台账`);
      } else if (modal.mode === "edit") {
        const patchPayload = {
          itemNameSnapshot: modal.form.itemNameSnapshot || null,
          batchNoSnapshot: modal.form.batchNoSnapshot || null,
          supplierBatchNoSnapshot: modal.form.supplierBatchNoSnapshot || null,
          supplierPackageNoSnapshot: modal.form.supplierPackageNoSnapshot || null,
          packageType: modal.form.packageType || null,
          packageUnit: modal.form.packageUnit || null,
          netWeight: modal.form.netWeight === "" ? null : Number(modal.form.netWeight),
          grossWeight: modal.form.grossWeight === "" ? null : Number(modal.form.grossWeight),
          weightUnit: modal.form.weightUnit || "kg",
          currentLocation: modal.form.currentLocation || null,
          bondedFlag: Boolean(modal.form.bondedFlag),
          remark: modal.form.remark || null,
        };
        await apiRequest(`/internal-qr-codes/${modal.item.id}`, { method: "PATCH", body: patchPayload });
        setMessage("二维码台账基础信息已更新");
      } else if (modal.mode === "void") {
        await apiRequest(`/internal-qr-codes/${modal.item.id}/void`, { method: "POST", body: { voidReason: modal.form.voidReason.trim() } });
        setMessage("二维码台账已作废");
      }
      setModal(null);
      await loadRecords(page);
      if (selectedItem) await viewer.load(selectedItem);
    } catch (error) {
      setFormErrors({ general: normalizeApiError(error) });
    } finally {
      setSaving(false);
    }
  }

  async function loadFilteredRecordsForExport() {
    return readFilteredCsvPages(page => {
      const query = buildQueryString({ ...filters, page, pageSize: EXPORT_PAGE_SIZE });
      return apiRequest(`/internal-qr-codes${query}`);
    });
  }

  async function exportCsv() {
    setExporting(true);
    resetMessages();
    try {
      const exportItems = await loadFilteredRecordsForExport();
      triggerCsvDownload(buildInternalQrCodeCsv(exportItems));
      setMessage(`已导出 ${exportItems.length} 条二维码台账`);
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
          <h2>二维码台账</h2>
          <p>
            这里生成和维护运营工厂内部二维码编号。当前页面只生成二维码台账，不生成二维码图片、不打印标签、不执行扫码、不改变库存。后续标签打印、PDA 扫码和库存流水会单独实现。
          </p>
        </div>
        <div className="detail-actions">
          <button className="ghost-button compact" disabled={exporting} onClick={exportCsv} type="button">
            {exporting ? "导出中" : "导出二维码台账"}
          </button>
          <button className="ghost-button compact" onClick={openBatchModal} type="button">
            批量生成
          </button>
          <button className="primary-button compact" onClick={openCreateModal} type="button">
            单个生成
          </button>
        </div>
      </div>

      <PageGuide {...pageGuideContent.internalQrCodes} />
      <BoundaryCard />
      <RelationCard />
      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-grid" onSubmit={applySearch}>
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => changeFilter("keyword", event.target.value)} placeholder="二维码 / 批号 / 包装号" />
          </label>
          <label>
            对象类型
            <select value={filters.objectTypeCode} onChange={(event) => changeFilter("objectTypeCode", event.target.value)}>
              <option value="">全部</option>
              {objectTypeOptions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} / {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={INTERNAL_QR_STATUS_OPTIONS} />
            </select>
          </label>
          <label>
            打印状态
            <select value={filters.printStatus} onChange={(event) => changeFilter("printStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={INTERNAL_QR_PRINT_STATUS_OPTIONS} />
            </select>
          </label>
          <label>
            进口批次
            <select value={filters.importBatchId} onChange={(event) => changeFilter("importBatchId", event.target.value)}>
              <option value="">全部</option>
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
              <option value="">全部</option>
              {materialOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} / {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            成品/中间品
            <select value={filters.productItemId} onChange={(event) => changeFilter("productItemId", event.target.value)}>
              <option value="">全部</option>
              {productItemOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} / {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            供应商原标签
            <select value={filters.supplierLabelRecordId} onChange={(event) => changeFilter("supplierLabelRecordId", event.target.value)}>
              <option value="">全部</option>
              {supplierLabelOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.recordCode}
                </option>
              ))}
            </select>
          </label>
          <div className="filter-actions">
            <button className="primary-button compact" type="submit">查询</button>
          </div>
        </form>
      </section>

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h3>二维码台账列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
        </div>
        {listLoading ? (
          <div className="empty-panel">加载中...</div>
        ) : items.length ? (
          <BusinessRecordList label="内部二维码台账列表" role="region" aria-label="内部二维码台账列表" tabIndex={0}>
            <table className="data-table wide-table">
              <thead>
                <tr>
                  <th>内部二维码编号</th>
                  <th>对象</th>
                  <th>状态</th>
                  <th>打印</th>
                  <th>包装</th>
                  <th>重量</th>
                  <th>料件/成品</th>
                  <th>供应商批号</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.qrCode}</strong></td>
                    <td>{item.objectTypeCode} / {item.objectTypeName}</td>
                    <td><span className="status-badge">{item.status}</span></td>
                    <td>{item.printStatus} / {item.printCount || 0}</td>
                    <td>{display(item.packageType)} / {display(item.packageUnit)}</td>
                    <td>{formatWeight(item.netWeight, item.weightUnit)}</td>
                    <td>{item.material?.name || item.productItem?.name || item.itemNameSnapshot || "-"}</td>
                    <td>{display(item.supplierBatchNoSnapshot)}</td>
                    <td className="table-actions">
                      <button className="ghost-button compact" onClick={() => viewer.show(item)} type="button">详情</button>
                      {item.status !== "已作废" ? <button className="ghost-button compact" onClick={() => openEditModal(item)} type="button">编辑</button> : null}
                      {item.status !== "已作废" ? <button className="danger-button compact" onClick={() => openVoidModal(item)} type="button">作废</button> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </BusinessRecordList>
        ) : (
          <div className="empty-panel">暂无二维码台账。可以先单个生成或批量生成内部二维码编号。</div>
        )}
        <div className="pagination-row">
          <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">上一页</button>
          <span>第 {page} / {totalPages} 页</span>
          <button className="ghost-button compact" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button">下一页</button>
        </div>
      </section>

      <FieldRecordDialog viewer={viewer} title="二维码台账详情">
        <DetailPanel detail={detail} loading={detailLoading} onEdit={openEditModal} onVoid={openVoidModal} />
      </FieldRecordDialog>

      {modal ? (
        <Modal
          title={modal.mode === "create" ? "单个生成内部二维码" : modal.mode === "batch" ? "批量生成内部二维码" : modal.mode === "void" ? "作废二维码台账" : "编辑二维码台账基础信息"}
          onClose={() => setModal(null)}
        >
          <form className="modal-form" onSubmit={submitModal}>
            {modal.mode === "void" ? (
              <div className="form-grid">
                <label className="form-full">
                  作废原因
                  <textarea rows={3} value={modal.form.voidReason} onChange={(event) => setModal({ ...modal, form: { voidReason: event.target.value } })} />
                  <ErrorText errors={formErrors} field="voidReason" />
                </label>
                <div className="action-danger-warning form-full">作废只更新二维码台账状态，不删除历史记录，不冲正库存，也不执行扫码或标签补打。</div>
              </div>
            ) : (
              <>
                <InternalQrForm
                  batchMode={modal.mode === "batch"}
                  editMode={modal.mode === "edit"}
                  errors={formErrors}
                  form={modal.form}
                  importBatchOptions={importBatchOptions}
                  materialOptions={materialOptions}
                  objectTypeOptions={objectTypeOptions}
                  packageRuleOptions={packageRuleOptions}
                  productItemOptions={productItemOptions}
                  setForm={(form) => setModal({ ...modal, form })}
                  supplierLabelOptions={supplierLabelOptions}
                />
                <div className="action-boundary-note form-full">
                  提交后只生成或更新二维码台账，不生成二维码图片、不打印标签、不执行扫码、不改变库存、不代表货物已入库。
                </div>
              </>
            )}
            {formErrors.general ? <div className="form-error">{formErrors.general}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className={modal.mode === "void" ? "danger-button" : "primary-button"} disabled={saving} type="submit">
                {saving ? "处理中" : modal.mode === "void" ? "确认作废" : modal.mode === "batch" ? "批量生成" : modal.mode === "edit" ? "保存" : "生成"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
