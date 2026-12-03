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
  OBJECT_STATE_RULE_ACTIONS,
  OBJECT_STATE_RULE_BOUNDARY_TIPS,
  OBJECT_STATE_RULE_STATUSES,
  OBJECT_STATE_RULE_USAGE_EXAMPLES,
  activeLabel,
  buildObjectStateRuleCsv,
  buildObjectStateRuleCsvFilename,
  createEmptyObjectStateRuleForm,
  mapObjectStateRuleFormToPayload,
  objectStateRuleToForm,
  transitionLabel,
  validateObjectStateRuleForm,
  yesNo,
} from "./object-state-rule-utils.mjs";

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

function OptionList({ options, valueField = "value", labelField = "label" }) {
  return options.map((option) => (
    <option key={option[valueField] || option.code || option} value={option[valueField] || option.code || option}>
      {option[labelField] || option.name || option}
    </option>
  ));
}

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">规则边界</p>
        <h3>状态流转规则不是扫码动作，也不是库存流水</h3>
        <p>
          这里维护的是后续二维码、PDA 扫码和包装单元流转时要用的状态规则。它不会执行扫码，也不会改变库存，只是告诉系统某类对象在什么状态下可以做什么动作，动作成功后应该变成什么状态。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {OBJECT_STATE_RULE_BOUNDARY_TIPS.map((tip) => (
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
        <span className="record-count">这些只是判断规则，不会直接执行扫码或库存动作</span>
      </div>
      <div className="qr-object-usage-grid">
        {OBJECT_STATE_RULE_USAGE_EXAMPLES.map((item) => (
          <div className="qr-object-usage-card" key={item.title}>
            <strong>{item.title}</strong>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function ObjectStateRuleForm({ errors, form, qrObjectCodeOptions, setForm }) {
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
      objectCategory: item?.category || "",
    });
  }

  function selectAction(value) {
    const item = OBJECT_STATE_RULE_ACTIONS.find((option) => option.code === value);
    setForm({
      ...form,
      actionCode: value,
      actionName: item?.name || form.actionName,
    });
  }

  return (
    <div className="form-grid">
      <label>
        规则编号
        <input
          value={form.ruleCode}
          onChange={(event) => updateField("ruleCode", event.target.value)}
          placeholder="例如 STATE-YL-INBOUND-001"
        />
      </label>
      <label>
        对象类型编码
        <select value={form.objectTypeCode} onChange={(event) => selectQrObjectCode(event.target.value)}>
          <option value="">请选择对象类型</option>
          {qrObjectCodeOptions.map((item) => (
            <option key={item.id} value={item.code}>
              {item.code} - {item.name} / {item.category}
            </option>
          ))}
        </select>
      </label>
      <label>
        动作编码
        <select value={form.actionCode} onChange={(event) => selectAction(event.target.value)}>
          <option value="">请选择动作</option>
          {OBJECT_STATE_RULE_ACTIONS.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} - {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        动作名称
        <input value={form.actionName} onChange={(event) => updateField("actionName", event.target.value)} />
      </label>
      <label>
        前置状态
        <select value={form.fromStatus} onChange={(event) => updateField("fromStatus", event.target.value)}>
          <option value="">请选择前置状态</option>
          <OptionList options={OBJECT_STATE_RULE_STATUSES} />
        </select>
      </label>
      <label>
        目标状态
        <select value={form.toStatus} onChange={(event) => updateField("toStatus", event.target.value)}>
          <option value="">请选择目标状态</option>
          <OptionList options={OBJECT_STATE_RULE_STATUSES} />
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
        <input
          checked={form.isInventoryImpact}
          onChange={(event) => updateField("isInventoryImpact", event.target.checked)}
          type="checkbox"
        />
        是否影响库存
      </label>
      <label className="checkbox-field">
        <input checked={form.isPdaEnabled} onChange={(event) => updateField("isPdaEnabled", event.target.checked)} type="checkbox" />
        是否 PDA 可用
      </label>
      <label className="checkbox-field">
        <input checked={form.isReadOnly} onChange={(event) => updateField("isReadOnly", event.target.checked)} type="checkbox" />
        是否只读查询
      </label>
      <label className="checkbox-field">
        <input
          checked={form.requiresConfirmation}
          onChange={(event) => updateField("requiresConfirmation", event.target.checked)}
          type="checkbox"
        />
        是否需要二次确认
      </label>
      <label className="checkbox-field">
        <input
          checked={form.requiresRemark}
          onChange={(event) => updateField("requiresRemark", event.target.checked)}
          type="checkbox"
        />
        是否需要备注
      </label>
      <label className="checkbox-field">
        <input checked={form.isActive} onChange={(event) => updateField("isActive", event.target.checked)} type="checkbox" />
        是否启用
      </label>
      <label className="wide-field">
        大白话说明
        <textarea
          value={form.description}
          onChange={(event) => updateField("description", event.target.value)}
          placeholder="说明这条规则允许什么动作，以及动作成功后状态如何变化"
        />
      </label>
      <label className="wide-field">
        风险提示
        <textarea
          value={form.riskNote}
          onChange={(event) => updateField("riskNote", event.target.value)}
          placeholder="例如 已出口对象不得再次出库"
        />
      </label>
      <div className="action-warning-box action-boundary-note wide-field">
        规则只作为后续系统判断依据，不会在本页执行扫码、生成库存流水或自动创建风险。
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

function ObjectStateRuleTable({ items, loading, onEdit, onSelect, onToggleActive, selectedId }) {
  if (loading) return <div className="section-state">正在加载状态流转规则</div>;
  if (!items.length) return <div className="section-empty">暂无状态流转规则</div>;

  return (
    <BusinessRecordList label="状态流转规则列表" role="region" aria-label="状态流转规则列表" tabIndex={0}>
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>规则编号</th>
            <th>对象类型</th>
            <th>动作</th>
            <th>状态流转</th>
            <th>库存影响</th>
            <th>PDA</th>
            <th>只读</th>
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
              <td>
                {item.actionName}
                <div className="muted-text">{item.actionCode}</div>
              </td>
              <td>{transitionLabel(item)}</td>
              <td>{yesNo(item.isInventoryImpact)}</td>
              <td>{yesNo(item.isPdaEnabled)}</td>
              <td>{yesNo(item.isReadOnly)}</td>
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

function ObjectStateRuleDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条状态流转规则查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载状态流转规则详情</div>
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
        这是对象状态规则，不是实际扫码动作。库存流水、扫码流水和风险事项应由后续独立模块按规则判断后生成。
      </div>

      <div className="detail-grid">
        <div>
          <span>对象类型</span>
          <strong>
            {current.objectTypeCode} - {current.objectTypeName}
          </strong>
        </div>
        <div>
          <span>对象分类</span>
          <strong>{current.objectCategory}</strong>
        </div>
        <div>
          <span>动作</span>
          <strong>
            {current.actionCode} - {current.actionName}
          </strong>
        </div>
        <div>
          <span>状态流转</span>
          <strong>{transitionLabel(current)}</strong>
        </div>
        <div>
          <span>是否影响库存</span>
          <strong>{yesNo(current.isInventoryImpact)}</strong>
        </div>
        <div>
          <span>是否 PDA 可用</span>
          <strong>{yesNo(current.isPdaEnabled)}</strong>
        </div>
        <div>
          <span>是否只读</span>
          <strong>{yesNo(current.isReadOnly)}</strong>
        </div>
        <div>
          <span>需要二次确认</span>
          <strong>{yesNo(current.requiresConfirmation)}</strong>
        </div>
        <div>
          <span>需要备注</span>
          <strong>{yesNo(current.requiresRemark)}</strong>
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
        <span>说明</span>
        <p>{display(current.description)}</p>
      </div>
      <div className="detail-note">
        <span>风险提示</span>
        <p>{display(current.riskNote)}</p>
      </div>
    </section>
  );
}

function normalizeApiError(error) {
  if (error?.code === "DUPLICATE_RULE_CODE" || /规则编号已存在/.test(error?.message || "")) {
    return "规则编号已存在，请换一个编号";
  }
  if (error?.code === "QR_OBJECT_CODE_NOT_FOUND") {
    return "对象类型编码不存在，请先在标签扫码编码库中维护";
  }
  return error?.message || "操作失败";
}

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildObjectStateRuleCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function ObjectStateRuleManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    objectTypeCode: "",
    actionCode: "",
    fromStatus: "",
    toStatus: "",
    isInventoryImpact: "",
    isPdaEnabled: "",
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

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadReferenceOptions() {
    try {
      const qrCodes = await apiRequest("/qr-object-codes/options");
      setQrObjectCodeOptions(qrCodes.items || qrCodes || []);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  function buildListQuery(nextPage, pageSize) {
    return buildQueryString({
      page: nextPage,
      pageSize,
      keyword: filters.keyword,
      objectTypeCode: filters.objectTypeCode,
      actionCode: filters.actionCode,
      fromStatus: filters.fromStatus,
      toStatus: filters.toStatus,
      isInventoryImpact: filters.isInventoryImpact,
      isPdaEnabled: filters.isPdaEnabled,
      active: filters.active,
    });
  }

  async function loadRules(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const data = await apiRequest(`/object-state-rules${buildListQuery(nextPage, PAGE_SIZE)}`);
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
      const data = await apiRequest(`/object-state-rules/${item.id}`);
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
  }, [
    page,
    filters.objectTypeCode,
    filters.actionCode,
    filters.fromStatus,
    filters.toStatus,
    filters.isInventoryImpact,
    filters.isPdaEnabled,
    filters.active,
  ]);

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
      form: item ? objectStateRuleToForm(item) : createEmptyObjectStateRuleForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateObjectStateRuleForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/object-state-rules/${modal.item.id}` : "/object-state-rules";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapObjectStateRuleFormToPayload(modal.form),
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
        ? `确认停用状态流转规则 ${item.ruleCode} 吗？停用后后续扫码判断不应再使用这条规则，但历史记录仍应保留可查。`
        : `确认启用状态流转规则 ${item.ruleCode} 吗？启用后，后续 PDA 扫码和扫码流水可重新读取这条规则。`,
    );
    if (!confirmed) return;

    resetMessages();
    try {
      if (item.isActive) {
        await apiRequest(`/object-state-rules/${item.id}`, { method: "DELETE" });
        setMessage("停用成功");
      } else {
        await apiRequest(`/object-state-rules/${item.id}`, {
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
    return readFilteredCsvPages(page => apiRequest(`/object-state-rules${buildListQuery(page, EXPORT_PAGE_SIZE)}`));
  }

  async function exportCsv() {
    setExporting(true);
    resetMessages();
    try {
      const exportItems = await loadFilteredRulesForExport();
      triggerCsvDownload(buildObjectStateRuleCsv(exportItems));
      setMessage(`已导出 ${exportItems.length} 条状态流转规则对照表`);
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
          <h2>状态流转规则</h2>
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

      <PageGuide {...pageGuideContent.objectStateRules} />
      <BoundaryCard />
      <UsageCard />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form dictionary-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="规则编号、对象类型、动作、说明"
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
            动作
            <select value={filters.actionCode} onChange={(event) => changeFilter("actionCode", event.target.value)}>
              <option value="">全部动作</option>
              {OBJECT_STATE_RULE_ACTIONS.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            前置状态
            <select value={filters.fromStatus} onChange={(event) => changeFilter("fromStatus", event.target.value)}>
              <option value="">全部前置状态</option>
              <OptionList options={OBJECT_STATE_RULE_STATUSES} />
            </select>
          </label>
          <label>
            目标状态
            <select value={filters.toStatus} onChange={(event) => changeFilter("toStatus", event.target.value)}>
              <option value="">全部目标状态</option>
              <OptionList options={OBJECT_STATE_RULE_STATUSES} />
            </select>
          </label>
          <label>
            是否影响库存
            <select value={filters.isInventoryImpact} onChange={(event) => changeFilter("isInventoryImpact", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            PDA 可用
            <select value={filters.isPdaEnabled} onChange={(event) => changeFilter("isPdaEnabled", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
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
            <h3>状态流转规则列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ObjectStateRuleTable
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
        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="状态流转规则详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <ObjectStateRuleDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => setModal(null)} title={modal.mode === "edit" ? "编辑状态流转规则" : "新增状态流转规则"}>
          <form className="modal-form" onSubmit={submitModal}>
            <ObjectStateRuleForm
              errors={formErrors}
              form={modal.form}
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
