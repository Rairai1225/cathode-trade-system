import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import "../components/record-table-workspace.css";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  PACKAGE_RULE_BOUNDARY_TIPS,
  PACKAGE_RULE_PACKAGE_TYPES,
  PACKAGE_RULE_PACKAGE_UNITS,
  PACKAGE_RULE_QUANTITY_UNITS,
  PACKAGE_RULE_USAGE_EXAMPLES,
  PACKAGE_RULE_WEIGHT_UNITS,
  activeLabel,
  buildPackageRuleCsv,
  buildPackageRuleCsvFilename,
  createEmptyPackageRuleForm,
  formatWeightLabel,
  mapPackageRuleFormToPayload,
  packageRuleToForm,
  validatePackageRuleForm,
  yesNo,
} from "./package-rule-utils.mjs";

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

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">规则边界</p>
        <h3>包装规则不是二维码，也不是库存动作</h3>
        <p>
          这里维护的是后续一托一码、一吨袋一码生成时要用的包装规则。它不会生成二维码，也不会改变库存，只是告诉系统某类物料通常用什么包装、每托或每袋默认多少重量。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {PACKAGE_RULE_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function UsageCard() {
  return (
    <section className="filter-panel">
      <div className="subsection-header">
        <h3>规则怎么用</h3>
        <span className="record-count">这些只是包装建议，不是实际称重结果</span>
      </div>
      <div className="qr-object-usage-grid">
        {PACKAGE_RULE_USAGE_EXAMPLES.map((item) => (
          <div className="qr-object-usage-card" key={item.title}>
            <strong>{item.title}</strong>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function OptionList({ options, valueField = "value", labelField = "label" }) {
  return options.map((option) => (
    <option key={option[valueField] || option.id || option.code || option} value={option[valueField] || option.id || option}>
      {option[labelField] || option.name || option}
    </option>
  ));
}

function PackageRuleForm({ errors, form, materialOptions, productItemOptions, qrObjectCodeOptions, setForm }) {
  function updateField(field, value) {
    setForm({
      ...form,
      [field]: field === "ruleCode" || field === "objectTypeCode" ? value.toUpperCase() : value,
    });
  }

  function selectQrObjectCode(value) {
    const item = qrObjectCodeOptions.find((option) => option.code === value);
    setForm({
      ...form,
      objectTypeCode: value,
      objectTypeName: item?.name || "",
    });
  }

  function selectMaterial(value) {
    const item = materialOptions.find((option) => option.id === value);
    setForm({
      ...form,
      materialId: value,
      productItemId: "",
      itemNameSnapshot: item?.name || form.itemNameSnapshot,
    });
  }

  function selectProductItem(value) {
    const item = productItemOptions.find((option) => option.id === value);
    setForm({
      ...form,
      materialId: "",
      productItemId: value,
      itemNameSnapshot: item?.name || form.itemNameSnapshot,
    });
  }

  return (
    <div className="form-grid">
      <label>
        规则编号
        <input
          value={form.ruleCode}
          onChange={(event) => updateField("ruleCode", event.target.value)}
          placeholder="例如 PACK-YL-001"
        />
      </label>
      <label>
        对象类型编码
        <select value={form.objectTypeCode} onChange={(event) => selectQrObjectCode(event.target.value)}>
          <option value="">请选择对象类型</option>
          {qrObjectCodeOptions.map((item) => (
            <option key={item.id} value={item.code}>
              {item.code} - {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        关联料件
        <select value={form.materialId} onChange={(event) => selectMaterial(event.target.value)}>
          <option value="">不关联料件</option>
          {materialOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} - {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        关联成品/中间品
        <select value={form.productItemId} onChange={(event) => selectProductItem(event.target.value)}>
          <option value="">不关联成品/中间品</option>
          {productItemOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} - {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="wide-field">
        物料名称快照
        <input
          value={form.itemNameSnapshot}
          onChange={(event) => updateField("itemNameSnapshot", event.target.value)}
          placeholder="例如 硫酸钴；基础档案缺失时先保留名称快照"
        />
      </label>
      <label>
        包装类型
        <select value={form.packageType} onChange={(event) => updateField("packageType", event.target.value)}>
          <option value="">请选择包装类型</option>
          <OptionList options={PACKAGE_RULE_PACKAGE_TYPES} />
        </select>
      </label>
      <label>
        包装单位
        <select value={form.packageUnit} onChange={(event) => updateField("packageUnit", event.target.value)}>
          <option value="">请选择包装单位</option>
          <OptionList options={PACKAGE_RULE_PACKAGE_UNITS} />
        </select>
      </label>
      <label>
        默认净重
        <input
          inputMode="decimal"
          value={form.defaultNetWeight}
          onChange={(event) => updateField("defaultNetWeight", event.target.value)}
          placeholder="留空表示待确认"
        />
      </label>
      <label>
        默认毛重
        <input
          inputMode="decimal"
          value={form.defaultGrossWeight}
          onChange={(event) => updateField("defaultGrossWeight", event.target.value)}
          placeholder="留空表示待确认"
        />
      </label>
      <label>
        重量单位
        <select value={form.weightUnit} onChange={(event) => updateField("weightUnit", event.target.value)}>
          <OptionList options={PACKAGE_RULE_WEIGHT_UNITS} />
        </select>
      </label>
      <label>
        每包装默认数量
        <input
          inputMode="decimal"
          value={form.quantityPerPackage}
          onChange={(event) => updateField("quantityPerPackage", event.target.value)}
          placeholder="可留空"
        />
      </label>
      <label>
        数量单位
        <select value={form.quantityUnit} onChange={(event) => updateField("quantityUnit", event.target.value)}>
          <OptionList options={PACKAGE_RULE_QUANTITY_UNITS} />
        </select>
      </label>
      <label>
        排序
        <input
          inputMode="numeric"
          value={form.sortOrder}
          onChange={(event) => updateField("sortOrder", event.target.value)}
          placeholder="数字越小越靠前"
        />
      </label>
      <label className="checkbox-field">
        <input checked={form.isDefault} onChange={(event) => updateField("isDefault", event.target.checked)} type="checkbox" />
        是否默认规则
      </label>
      <label className="checkbox-field">
        <input
          checked={form.allowWeightOverride}
          onChange={(event) => updateField("allowWeightOverride", event.target.checked)}
          type="checkbox"
        />
        生成二维码时允许修改重量
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isBondedRelated}
          onChange={(event) => updateField("isBondedRelated", event.target.checked)}
          type="checkbox"
        />
        是否保税相关
      </label>
      <label className="checkbox-field">
        <input checked={form.isActive} onChange={(event) => updateField("isActive", event.target.checked)} type="checkbox" />
        是否启用
      </label>
      <label className="wide-field">
        备注
        <textarea
          value={form.remark}
          onChange={(event) => updateField("remark", event.target.value)}
          placeholder="例如 默认净重待现场确认"
        />
      </label>
      <div className="action-warning-box action-boundary-note wide-field">
        默认重量只是建议值，后续二维码生成时可以带出；正式数量仍应以实际称重或单据为准。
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

function PackageRuleTable({ items, loading, onEdit, onSelect, onToggleActive, selectedId }) {
  if (loading) return <div className="section-state">正在加载物料包装规则</div>;
  if (!items.length) return <div className="section-empty">暂无包装规则</div>;

  return (
    <BusinessRecordList label="物料包装规则列表" role="region" aria-label="物料包装规则列表" tabIndex={0}>
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>规则编号</th>
            <th>对象类型</th>
            <th>关联物料 / 成品</th>
            <th>包装</th>
            <th>默认净重</th>
            <th>允许改重量</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{item.ruleCode}</td>
              <td>
                <span className="qr-code-token">{item.objectTypeCode}</span> {item.objectTypeName}
              </td>
              <td>{item.itemSummary || item.itemNameSnapshot}</td>
              <td>
                {item.packageType} / {item.packageUnit}
              </td>
              <td>{formatWeightLabel(item.defaultNetWeight, item.weightUnit)}</td>
              <td>{yesNo(item.allowWeightOverride)}</td>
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

function PackageRuleDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条包装规则查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载包装规则详情</div>
      </section>
    );
  }

  const current = detail || item;
  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>{current.ruleCode}</h3>
        </div>
        <span className={current.isActive ? "status-badge success" : "status-badge warning"}>
          {activeLabel(current.isActive)}
        </span>
      </div>

      <div className="action-warning-box action-boundary-note">
        这是包装规则基础资料，不是实际二维码、标签模板或库存流水。默认重量为空时代表待确认。
      </div>

      <div className="detail-grid">
        <div>
          <span>对象类型</span>
          <strong>
            {current.objectTypeCode} - {current.objectTypeName}
          </strong>
        </div>
        <div>
          <span>关联物料 / 成品</span>
          <strong>{current.itemSummary || current.itemNameSnapshot}</strong>
        </div>
        <div>
          <span>包装类型</span>
          <strong>{current.packageType}</strong>
        </div>
        <div>
          <span>包装单位</span>
          <strong>{current.packageUnit}</strong>
        </div>
        <div>
          <span>默认净重</span>
          <strong>{formatWeightLabel(current.defaultNetWeight, current.weightUnit)}</strong>
        </div>
        <div>
          <span>默认毛重</span>
          <strong>{formatWeightLabel(current.defaultGrossWeight, current.weightUnit)}</strong>
        </div>
        <div>
          <span>每包装默认数量</span>
          <strong>
            {current.quantityPerPackage === undefined || current.quantityPerPackage === null
              ? "-"
              : `${current.quantityPerPackage} ${current.quantityUnit || ""}`.trim()}
          </strong>
        </div>
        <div>
          <span>是否默认</span>
          <strong>{yesNo(current.isDefault)}</strong>
        </div>
        <div>
          <span>允许修改重量</span>
          <strong>{yesNo(current.allowWeightOverride)}</strong>
        </div>
        <div>
          <span>是否保税相关</span>
          <strong>{yesNo(current.isBondedRelated)}</strong>
        </div>
        <div>
          <span>排序</span>
          <strong>{current.sortOrder}</strong>
        </div>
        <div>
          <span>创建时间</span>
          <strong>{formatDateTime(current.createdAt)}</strong>
        </div>
        <div>
          <span>更新时间</span>
          <strong>{formatDateTime(current.updatedAt)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

function normalizeApiError(error) {
  if (error?.code === "DUPLICATE_PACKAGE_RULE" || /规则编号已存在/.test(error?.message || "")) {
    return "规则编号已存在，请换一个编号";
  }
  if (error?.code === "DUPLICATE_DEFAULT_PACKAGE_RULE") {
    return "同一物料或成品只能保留一个启用默认包装规则";
  }
  return error?.message || "操作失败";
}

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildPackageRuleCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function PackageRuleManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    objectTypeCode: "",
    packageType: "",
    active: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [qrObjectCodeOptions, setQrObjectCodeOptions] = useState([]);
  const [materialOptions, setMaterialOptions] = useState([]);
  const [productItemOptions, setProductItemOptions] = useState([]);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadReferenceOptions() {
    try {
      const [qrCodes, materials, productItems] = await Promise.all([
        apiRequest("/qr-object-codes/options"),
        apiRequest("/materials?page=1&pageSize=100&status=启用"),
        apiRequest("/product-items?page=1&pageSize=100&status=启用"),
      ]);
      setQrObjectCodeOptions(qrCodes.items || []);
      setMaterialOptions(materials.items || []);
      setProductItemOptions(productItems.items || []);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  async function loadRules(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        objectTypeCode: filters.objectTypeCode,
        packageType: filters.packageType,
        active: filters.active,
      });
      const data = await apiRequest(`/package-rules${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(normalizeApiError(error));
    } finally {
      setListLoading(false);
    }
  }

  const inspection = useRecordInspection(loadDetail);

  async function loadDetail(item) {
    if (!item) return;
    setSelectedItem(item);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const data = await apiRequest(`/package-rules/${item.id}`);
      if (!isCurrent()) return;
      setDetail(data);
    } catch (error) {
      if (isCurrent()) setDetailError(normalizeApiError(error));
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadReferenceOptions();
  }, []);

  useEffect(() => {
    loadRules(page);
  }, [page, filters.objectTypeCode, filters.packageType, filters.active]);

  function resetMessages() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadRules(1);
  }

  function openModal(item) {
    resetMessages();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? packageRuleToForm(item) : createEmptyPackageRuleForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validatePackageRuleForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/package-rules/${modal.item.id}` : "/package-rules";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapPackageRuleFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadRules(page);
      if (selectedItem) await loadDetail(selectedItem);
    } catch (error) {
      setFormErrors([normalizeApiError(error)]);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item) {
    const confirmed = window.confirm(
      item.isActive
        ? `确认停用包装规则 ${item.ruleCode} 吗？停用后不建议用于新建二维码，但历史记录仍应保留可查。`
        : `确认启用包装规则 ${item.ruleCode} 吗？启用后，后续二维码生成可重新读取这条包装规则。`,
    );
    if (!confirmed) return;

    resetMessages();
    try {
      if (item.isActive) {
        await apiRequest(`/package-rules/${item.id}`, { method: "DELETE" });
        setMessage("停用成功");
      } else {
        await apiRequest(`/package-rules/${item.id}`, {
          method: "PATCH",
          body: { isActive: true },
        });
        setMessage("启用成功");
      }
      await loadRules(page);
      if (selectedItem?.id === item.id) await loadDetail(item);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  async function loadFilteredRulesForExport() {
    return readFilteredCsvPages(page => {
      const query = buildQueryString({ keyword: filters.keyword, objectTypeCode: filters.objectTypeCode, packageType: filters.packageType, active: filters.active, page, pageSize: EXPORT_PAGE_SIZE });
      return apiRequest(`/package-rules${query}`);
    });
  }

  async function exportCsv() {
    setExporting(true);
    resetMessages();
    try {
      const exportItems = await loadFilteredRulesForExport();
      triggerCsvDownload(buildPackageRuleCsv(exportItems));
      setMessage(`已导出 ${exportItems.length} 条包装规则对照表`);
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
          <p className="eyebrow">基础档案</p>
          <h2>物料包装规则</h2>
        </div>
        <div className="detail-actions">
          <button className="ghost-button compact" disabled={exporting} onClick={exportCsv} type="button">
            {exporting ? "导出中" : "导出对照表"}
          </button>
          <button className="primary-button compact" onClick={() => openModal()} type="button">
            新增规则
          </button>
        </div>
      </div>

      <PageGuide {...pageGuideContent.packageRules} />
      <BoundaryCard />
      <UsageCard />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form dictionary-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="规则编号、对象类型、物料名称、包装类型"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            对象类型
            <select value={filters.objectTypeCode} onChange={(event) => changeFilter("objectTypeCode", event.target.value)}>
              <option value="">全部对象类型</option>
              {qrObjectCodeOptions.map((item) => (
                <option key={item.id} value={item.code}>
                  {item.code} - {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            包装类型
            <select value={filters.packageType} onChange={(event) => changeFilter("packageType", event.target.value)}>
              <option value="">全部包装类型</option>
              <OptionList options={PACKAGE_RULE_PACKAGE_TYPES} />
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

      <section className="split-layout record-list-only">
        <section className="list-panel">
          <div className="section-title-row">
            <h3>包装规则列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <PackageRuleTable
            items={items}
            loading={listLoading}
            onEdit={openModal}
            onSelect={inspection.inspect}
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
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
              type="button"
            >
              下一页
            </button>
          </div>
        </section>
        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="包装规则详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <PackageRuleDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => setModal(null)} title={modal.mode === "edit" ? "编辑包装规则" : "新增包装规则"}>
          <form className="modal-form" onSubmit={submitModal}>
            <PackageRuleForm
              errors={formErrors}
              form={modal.form}
              materialOptions={materialOptions}
              productItemOptions={productItemOptions}
              qrObjectCodeOptions={qrObjectCodeOptions}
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
