import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import "./attachment-layout.css";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import {
  applyBusinessTemplate,
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyAttachmentAsDraft,
  getBusinessTemplates,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  attachmentEntityTypeOptions,
  attachmentToForm,
  buildAttachmentStats,
  buildAttachmentRiskTips,
  createEmptyAttachmentForm,
  DOCUMENT_LIBRARY_BOUNDARY_NOTE,
  formatAttachmentDate,
  formatAttachmentStatus,
  formatAttachmentVersion,
  formatUserOption,
  getAttachmentQuickFilters,
  getCategoryFilterValues,
  getEntityTypeLabel,
  mapAttachmentFormToPayload,
  recommendedAttachmentCategories,
  validateAttachmentForm,
  yesNo,
} from "./attachment-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function OptionList({ options }) {
  return options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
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

function RiskTips({ tips }) {
  if (!tips.length) return null;
  return (
    <div className="risk-panel">
      <strong>附件提示</strong>
      <ul>
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}

function StatCards({ stats }) {
  const cards = [
    { label: "总资料数", value: stats.totalCount },
    { label: "正式版", value: stats.officialCount },
    { label: "已提交海关", value: stats.submittedToCustomsCount },
    { label: "非正式版", value: stats.draftCount },
    { label: "待补充资料", value: stats.incompleteCount },
    { label: "近 7 天更新", value: stats.recentUpdatedCount },
  ];

  return (
    <section className="summary-grid" aria-label="资料库统计">
      {cards.map((card) => (
        <article className="summary-card" key={card.label}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
        </article>
      ))}
    </section>
  );
}

function QuickFilters({ activeKey, onApply }) {
  const filters = getAttachmentQuickFilters();
  return (
    <section className="document-quick-filters" aria-label="资料快捷筛选">
      {filters.map((item) => (
        <button
          className={item.key === activeKey ? "filter-chip active" : "filter-chip"}
          key={item.key}
          onClick={() => onApply(item)}
          type="button"
        >
          {item.label}
        </button>
      ))}
    </section>
  );
}

function AttachmentForm({ categoryOptions, errors, form, setForm, users }) {
  const hasFormInput = Object.values(form).some((value) => Boolean(value));
  const formRiskTips = hasFormInput ? buildAttachmentRiskTips(form) : [];

  function updateField(field, value) {
    if (field === "submittedToCustoms" && !value) {
      setForm({ ...form, submittedToCustoms: false, submittedAt: "" });
      return;
    }
    if (field === "fileCategory") {
      setForm({ ...form, fileCategory: value, fileVersion: form.fileVersion || "V1.0" });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <div className="field-help wide-field">{DOCUMENT_LIBRARY_BOUNDARY_NOTE}</div>
      <label>
        文件名称
        <input
          placeholder="例如 单耗测算表 V1.0、工艺流程说明、补正回复"
          value={form.fileName}
          onChange={(event) => updateField("fileName", event.target.value)}
        />
        <FieldHint>建议填写正式资料名称，例如“单耗测算表 V1.0”。</FieldHint>
      </label>
      <label>
        文件类别
        <select value={form.fileCategory} onChange={(event) => updateField("fileCategory", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={categoryOptions} />
        </select>
        <FieldHint>用于后续按手册、单耗、外发、生产、出口、海关沟通等资料用途筛选。</FieldHint>
      </label>
      <label>
        关联对象类型
        <select
          value={form.relatedEntityType}
          onChange={(event) => updateField("relatedEntityType", event.target.value)}
        >
          <option value="">请选择</option>
          <OptionList options={attachmentEntityTypeOptions} />
        </select>
        <FieldHint>说明该资料对应手册、单耗、外发、生产、出口、任务或风险。</FieldHint>
      </label>
      <label>
        关联对象 ID
        <input
          placeholder={fieldPlaceholders.relatedEntityId}
          value={form.relatedEntityId}
          onChange={(event) => updateField("relatedEntityId", event.target.value)}
        />
        <FieldHint>{formHelpText.relatedObject}</FieldHint>
      </label>
      <label>
        文件版本
        <input
          placeholder={fieldPlaceholders.attachmentVersion}
          value={form.fileVersion}
          onChange={(event) => updateField("fileVersion", event.target.value)}
        />
        <FieldHint>{formHelpText.attachmentVersion}</FieldHint>
      </label>
      <label>
        上传人
        <select value={form.uploaderId} onChange={(event) => updateField("uploaderId", event.target.value)}>
          <option value="">请选择</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {formatUserOption(user)}
            </option>
          ))}
        </select>
      </label>
      <label>
        上传日期
        <input type="date" value={form.uploadedAt} onChange={(event) => updateField("uploadedAt", event.target.value)} />
      </label>
      <label>
        提交日期
        <input
          disabled={!form.submittedToCustoms}
          type="date"
          value={form.submittedAt}
          onChange={(event) => updateField("submittedAt", event.target.value)}
        />
        <FieldHint>{formHelpText.submittedAttachment}</FieldHint>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isOfficial}
          onChange={(event) => updateField("isOfficial", event.target.checked)}
          type="checkbox"
        />
        是否正式版
      </label>
      <label className="checkbox-field">
        <input
          checked={form.submittedToCustoms}
          onChange={(event) => updateField("submittedToCustoms", event.target.checked)}
          type="checkbox"
        />
        是否已提交海关
      </label>
      <div className="field-help wide-field">
        {formHelpText.officialAttachment} {formHelpText.submittedAttachment}
      </div>
      <label className="wide-field">
        文件路径或 URL
        <input
          placeholder={fieldPlaceholders.storagePath}
          value={form.storagePath}
          onChange={(event) => updateField("storagePath", event.target.value)}
        />
        <FieldHint>{formHelpText.storagePath}</FieldHint>
      </label>
      <label className="wide-field">
        备注 / 归档说明
        <textarea
          placeholder="例如 归档位置、资料用途、补正背景或内部复核说明"
          value={form.remark}
          onChange={(event) => updateField("remark", event.target.value)}
        />
      </label>
      <div className="wide-field">
        <RiskTips tips={formRiskTips} />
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

function AttachmentTable({ attachments, loading, onCopy, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载附件列表</div>;
  if (!attachments.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="附件列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>文件名称</th>
            <th>文件类别</th>
            <th>关联对象类型</th>
            <th>关联对象 ID</th>
            <th>文件版本</th>
            <th>资料状态</th>
            <th>正式版</th>
            <th>已提交海关</th>
            <th>提交日期</th>
            <th>上传人</th>
            <th>上传日期</th>
            <th>文件路径 / URL</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {attachments.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td translate="no">{item.fileName}</td>
              <td>{item.fileCategory}</td>
              <td>{getEntityTypeLabel(item.relatedEntityType)}</td>
              <td translate="no">{item.relatedEntityId}</td>
              <td translate={item.fileVersion ? "no" : undefined}>{formatAttachmentVersion(item.fileVersion)}</td>
              <td>
                <span className={item.isOfficial && item.submittedToCustoms ? "status-badge success" : "status-badge warning"}>
                  {formatAttachmentStatus(item)}
                </span>
              </td>
              <td>
                <span className={item.isOfficial ? "status-badge" : "status-badge warning"}>
                  {item.isOfficial ? "正式版" : "非正式版"}
                </span>
              </td>
              <td>
                <span className={item.submittedToCustoms ? "status-badge warning" : "status-badge"}>
                  {yesNo(item.submittedToCustoms)}
                </span>
              </td>
              <td>{formatAttachmentDate(item.submittedAt)}</td>
              <td translate="no">{item.uploader?.name || display(item.uploaderId)}</td>
              <td>{formatAttachmentDate(item.uploadedAt)}</td>
              <td translate="no">{display(item.storagePath)}</td>
              <td>
                <div className="action-row">
                  <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  {onEdit ? <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(item)} type="button">
                    编辑
                  </button> : null}
                  {onCopy ? <button className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(item)} type="button">
                    复制
                  </button> : null}
                  {onDelete ? <button className={`link-button danger ${getActionButtonClassName("disableAttachment")}`} onClick={() => onDelete(item)} type="button">
                    停用
                  </button> : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function AttachmentDetail({ attachment, detail, loading, onCopy }) {
  if (!attachment) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条附件记录查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载附件详情</div>
      </section>
    );
  }

  const current = detail || attachment;
  const riskTips = buildAttachmentRiskTips(current);

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3 translate="no">{current.fileName}</h3>
        </div>
        <div className="detail-actions">
          {onCopy ? <button className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(current)} type="button">
            复制为新资料台账
          </button> : null}
          <span className={current.isOfficial ? "status-badge" : "status-badge warning"}>
            {current.isOfficial ? "正式版" : "草稿/非正式版"}
          </span>
        </div>
      </div>

      <RiskTips tips={riskTips} />

      <div className="detail-grid">
        <div>
          <span>文件类别</span>
          <strong>{current.fileCategory}</strong>
        </div>
        <div>
          <span>文件版本</span>
          <strong translate={current.fileVersion ? "no" : undefined}>{formatAttachmentVersion(current.fileVersion)}</strong>
        </div>
        <div>
          <span>资料状态</span>
          <strong>{formatAttachmentStatus(current)}</strong>
        </div>
        <div>
          <span>是否正式版</span>
          <strong>{yesNo(current.isOfficial)}</strong>
        </div>
        <div>
          <span>是否已提交海关</span>
          <strong>{yesNo(current.submittedToCustoms)}</strong>
        </div>
        <div>
          <span>提交日期</span>
          <strong>{formatAttachmentDate(current.submittedAt)}</strong>
        </div>
        <div>
          <span>上传人</span>
          <strong translate="no">{current.uploader?.name || display(current.uploaderId)}</strong>
        </div>
        <div>
          <span>上传日期</span>
          <strong>{formatAttachmentDate(current.uploadedAt)}</strong>
        </div>
        <div>
          <span>关联对象</span>
          <strong>
            {getEntityTypeLabel(current.relatedEntityType)} / {current.relatedEntityId}
          </strong>
        </div>
      </div>
      <div className="detail-note">
        <span>文件路径或 URL</span>
        <p translate="no">{display(current.storagePath)}</p>
      </div>
      <div className="detail-note">
        <span>备注 / 归档说明</span>
        <p translate="no">{display(current.remark)}</p>
      </div>
      <div className="detail-note">
        <span>边界说明</span>
        <p>{DOCUMENT_LIBRARY_BOUNDARY_NOTE}</p>
      </div>
    </section>
  );
}

export default function AttachmentManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo("action.common.create");
  const canEdit = canDo("action.common.edit");
  const canCopy = canDo("action.common.copyDraft");
  const canDisable = canDo("action.common.disable");
  const [filters, setFilters] = useState({
    keyword: "",
    category: "",
    entityType: "",
    entityId: "",
    isOfficial: "",
    submittedToCustoms: "",
    uploadedBy: "",
    fileVersion: "",
    uploadedAtFrom: "",
    uploadedAtTo: "",
    categoryGroup: "",
  });
  const [page, setPage] = useState(1);
  const [attachments, setAttachments] = useState([]);
  const [stats, setStats] = useState(buildAttachmentStats([]));
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [categoryOptions, setCategoryOptions] = useState([]);
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const [selectedAttachment, setSelectedAttachment] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const activeQuickFilter = useMemo(() => {
    if (filters.category) return "";
    const quickFilters = getAttachmentQuickFilters();
    const matched = quickFilters.find((item) => {
      const quick = item.filters || {};
      return (
        (quick.categoryGroup || "") === filters.categoryGroup &&
        (quick.isOfficial || "") === filters.isOfficial &&
        (quick.submittedToCustoms || "") === filters.submittedToCustoms
      );
    });
    return matched?.key || "all";
  }, [filters.category, filters.categoryGroup, filters.isOfficial, filters.submittedToCustoms]);

  async function loadOptions() {
    try {
      const [categories] = await Promise.all([
        apiRequest("/dictionaries/by-type/文件类别"),
      ]);
      const dictionaryOptions = normalizeDictionaryItems(categories);
      const optionValues = new Set(dictionaryOptions.map((item) => item.value));
      const recommendedOptions = recommendedAttachmentCategories
        .filter((category) => !optionValues.has(category))
        .map((category) => ({ label: category, value: category }));
      setCategoryOptions([...dictionaryOptions, ...recommendedOptions]);
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadAttachments(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const categoryValues = filters.categoryGroup ? getCategoryFilterValues(filters.categoryGroup) : [];
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        category: categoryValues.length ? categoryValues.join(",") : filters.category,
        entityType: filters.entityType,
        entityId: filters.entityId,
        isOfficial: filters.isOfficial,
        submittedToCustoms: filters.submittedToCustoms,
        uploadedBy: filters.uploadedBy,
        fileVersion: filters.fileVersion,
        uploadedAtFrom: filters.uploadedAtFrom,
        uploadedAtTo: filters.uploadedAtTo,
      });
      const data = await apiRequest(`/attachments${query}`);
      setAttachments(data.items || []);
      mergeContextUsers((data.items || []).flatMap((item) => [item.uploadedByUser, item.owner, item.createdBy, item.updatedBy]));
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "附件列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadAttachmentStats() {
    try {
      const data = await apiRequest("/attachments?page=1&pageSize=100");
      const nextStats = buildAttachmentStats(data.items || []);
      setStats({ ...nextStats, totalCount: data.total || nextStats.totalCount });
    } catch {
      setStats(buildAttachmentStats([]));
    }
  }

  const inspection = useRecordInspection(loadAttachmentDetail);

  async function loadAttachmentDetail(attachment) {
    if (!attachment) return;
    setSelectedAttachment(attachment);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const item = await apiRequest(`/attachments/${attachment.id}`);
      if (!isCurrent()) return;
      setDetail(item);
      mergeContextUsers(item.uploadedByUser, item.owner, item.createdBy, item.updatedBy);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "附件详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
    loadAttachmentStats();
  }, []);

  useEffect(() => {
    loadAttachments(page);
  }, [
    page,
    filters.category,
    filters.categoryGroup,
    filters.entityType,
    filters.isOfficial,
    filters.submittedToCustoms,
    filters.uploadedBy,
    filters.fileVersion,
    filters.uploadedAtFrom,
    filters.uploadedAtTo,
  ]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function changeFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: value,
      ...(field === "category" ? { categoryGroup: "" } : {}),
    }));
    setPage(1);
  }

  function applyQuickFilter(item) {
    const quick = item.filters || {};
    setFilters((current) => ({
      ...current,
      category: "",
      categoryGroup: quick.categoryGroup || "",
      isOfficial: quick.isOfficial || "",
      submittedToCustoms: quick.submittedToCustoms || "",
    }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadAttachments(1);
  }

  function openAttachmentModal(attachment) {
    if (attachment ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [attachment?.uploadedByUser, attachment?.owner] });
    setModal({
      mode: attachment ? "edit" : "create",
      item: attachment,
      form: attachment ? attachmentToForm(attachment) : createEmptyAttachmentForm(),
    });
  }

  function openAttachmentTemplate(templateKey) {
    if (!canCreate) return;
    if (!templateKey) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true });
    setModal({
      mode: "create",
      item: null,
      form: { ...createEmptyAttachmentForm(), ...applyBusinessTemplate("attachment", templateKey) },
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("attachment"),
    });
  }

  function openCopyAttachmentModal(attachment) {
    if (!canCopy) return;
    if (!attachment) return;
    if (!window.confirm(buildTemplateConfirmText("attachment"))) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [attachment.uploadedByUser, attachment.owner] });
    setModal({
      mode: "create",
      item: null,
      form: copyAttachmentAsDraft(attachment),
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("attachment"),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateAttachmentForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/attachments/${modal.item.id}` : "/attachments";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapAttachmentFormToPayload(modal.form),
      });
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "保存成功" : "新增成功"));
      setModal(null);
      await loadAttachmentStats();
      await loadAttachments(page);
      if (selectedAttachment) await loadAttachmentDetail(selectedAttachment);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteAttachment(attachment) {
    if (!window.confirm(`确认停用附件 ${attachment.fileName} 吗？停用后列表将不再显示。${getActionConfirmText("disableAttachment")}`)) return;

    resetMessage();
    try {
      await apiRequest(`/attachments/${attachment.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedAttachment?.id === attachment.id) {
        setSelectedAttachment(null);
        setDetail(null);
      }
      await loadAttachmentStats();
      await loadAttachments(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <div className="customer-page document-template-workbench">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">资料台账 / 附件中心</p>
          <h2>资料库 / 附件中心</h2>
        </div>
        {canCreate ? <div className="action-row">
          <select
            aria-label="使用资料模板"
            className="template-select"
            defaultValue=""
            onChange={(event) => {
              openAttachmentTemplate(event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">使用资料模板</option>
            {getBusinessTemplates("attachment").map((template) => (
              <option key={template.key} value={template.key}>
                {template.label}
              </option>
            ))}
          </select>
          <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openAttachmentModal()} type="button">
            新增资料台账
          </button>
        </div> : null}
      </div>

      <PageGuide {...pageGuideContent.attachments} />

      <StatusText error={listError} message={message} />

      <StatCards stats={stats} />

      <QuickFilters activeKey={activeQuickFilter} onApply={applyQuickFilter} />

      <section className="filter-panel">
        <form className="filter-form attachment-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="文件名、版本、路径、备注"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            文件类别
            <select value={filters.category} onChange={(event) => changeFilter("category", event.target.value)}>
              <option value="">全部类别</option>
              <OptionList options={categoryOptions} />
            </select>
          </label>
          <label>
            关联对象类型
            <select value={filters.entityType} onChange={(event) => changeFilter("entityType", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={attachmentEntityTypeOptions} />
            </select>
          </label>
          <label>
            关联对象 ID
            <input
              placeholder="输入对象 ID"
              value={filters.entityId}
              onChange={(event) => setFilters({ ...filters, entityId: event.target.value })}
            />
          </label>
          <label>
            正式版
            <select value={filters.isOfficial} onChange={(event) => changeFilter("isOfficial", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            提交海关
            <select
              value={filters.submittedToCustoms}
              onChange={(event) => changeFilter("submittedToCustoms", event.target.value)}
            >
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            上传人
            <select value={filters.uploadedBy} onChange={(event) => changeFilter("uploadedBy", event.target.value)}>
              <option value="">全部上传人</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {formatUserOption(user)}
                </option>
              ))}
            </select>
          </label>
          <label>
            版本号
            <input
              placeholder="例如 V1.0、定稿版"
              value={filters.fileVersion}
              onChange={(event) => setFilters({ ...filters, fileVersion: event.target.value })}
            />
          </label>
          <label>
            上传日期起
            <input
              type="date"
              value={filters.uploadedAtFrom}
              onChange={(event) => changeFilter("uploadedAtFrom", event.target.value)}
            />
          </label>
          <label>
            上传日期止
            <input
              type="date"
              value={filters.uploadedAtTo}
              onChange={(event) => changeFilter("uploadedAtTo", event.target.value)}
            />
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </section>

      <section className="customer-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>资料列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <AttachmentTable
            attachments={attachments}
            loading={listLoading}
            onCopy={canCopy ? openCopyAttachmentModal : null}
            onDelete={canDisable ? deleteAttachment : null}
            onEdit={canEdit ? openAttachmentModal : null}
            onSelect={inspection.inspect}
            selectedId={selectedAttachment?.id}
          />
          <div className="pagination-bar">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">
              上一页
            </button>
            <span>
              第 {page} / {totalPages} 页
            </span>
            <button
              className="ghost-button compact"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              type="button"
            >
              下一页
            </button>
          </div>
        </div>

        <RecordDialog open={inspection.open && Boolean(selectedAttachment)} title="资料详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <AttachmentDetail attachment={selectedAttachment} detail={detail} loading={detailLoading} onCopy={canCopy ? openCopyAttachmentModal : null} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑资料台账" : "新增资料台账"}>
          <form className="modal-form" onSubmit={submitModal}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <AttachmentForm
              categoryOptions={categoryOptions}
              errors={formErrors}
              form={modal.form}
              setForm={(form) => setModal({ ...modal, form })}
              users={users}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("saveAttachment")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
