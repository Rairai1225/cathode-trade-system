import RecordDialog from "../components/RecordDialog.jsx";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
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
  copyRiskAsDraft,
  getBusinessTemplates,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  buildRiskBusinessTips,
  createEmptyRiskForm,
  formatUserOption,
  formatWorkItemDate,
  getEntityTypeLabel,
  isRiskOverdue,
  mapRiskFormToPayload,
  riskToForm,
  validateRiskForm,
  workItemEntityTypeOptions,
} from "./work-item-utils.mjs";
import { applyRiskTemplate, getRiskTemplates, riskTemplateOptions } from "./risk-template-utils.mjs";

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

function mergeOptionValues(options, values) {
  const existing = new Set(options.map((option) => option.value));
  return [
    ...options,
    ...values
      .filter((value) => value && !existing.has(value))
      .map((value) => ({
        label: value,
        value,
      })),
  ];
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

function BusinessTips({ tips }) {
  if (!tips.length) return null;
  return (
    <div className="risk-panel">
      <strong>风险提示</strong>
      <ul>
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}

function RiskForm({ errors, form, levelOptions, ownerOptions, riskTypeOptions, setForm, statusOptions }) {
  const formTips = buildRiskBusinessTips(form);

  function updateField(field, value) {
    if (field === "riskTemplateKey") {
      if (!value) {
        setForm({ ...form, riskTemplateKey: "" });
        return;
      }
      setForm({ ...applyRiskTemplate(value, form), riskTemplateKey: value });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label className="wide-field">
        常见风险模板
        <select value={form.riskTemplateKey || ""} onChange={(event) => updateField("riskTemplateKey", event.target.value)}>
          <option value="">不使用模板</option>
          <OptionList options={riskTemplateOptions} />
        </select>
        <FieldHint>{formHelpText.riskTemplateNotice}</FieldHint>
      </label>
      {form.riskTemplateKey ? (
        <div className="field-help wide-field">已根据模板填充，可继续修改。模板仅用于辅助填写，不会自动保存或替代人工判断。</div>
      ) : null}
      <label>
        风险标题
        <input
          placeholder={fieldPlaceholders.riskTitle}
          value={form.title}
          onChange={(event) => updateField("title", event.target.value)}
        />
        <FieldHint>{formHelpText.riskTitle}</FieldHint>
      </label>
      <label>
        关联对象类型
        <select value={form.relatedEntityType} onChange={(event) => updateField("relatedEntityType", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={workItemEntityTypeOptions} />
        </select>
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
        风险类型
        <select value={form.riskType} onChange={(event) => updateField("riskType", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={riskTypeOptions} />
        </select>
      </label>
      <label>
        风险等级
        <select value={form.riskLevel} onChange={(event) => updateField("riskLevel", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={levelOptions} />
        </select>
        <FieldHint>{formHelpText.riskLevel}</FieldHint>
      </label>
      <label>
        责任人
        <select value={form.ownerId} onChange={(event) => updateField("ownerId", event.target.value)}>
          <option value="">请选择</option>
          {ownerOptions.map((user) => (
            <option key={user.id} value={user.id}>
              {formatUserOption(user)}
            </option>
          ))}
        </select>
      </label>
      <label>
        发现日期
        <input type="date" value={form.discoveredAt} onChange={(event) => updateField("discoveredAt", event.target.value)} />
      </label>
      <label>
        要求解决日期
        <input
          type="date"
          value={form.requiredResolutionDate}
          onChange={(event) => updateField("requiredResolutionDate", event.target.value)}
        />
        <FieldHint>{formHelpText.riskResolutionDate}</FieldHint>
      </label>
      <label>
        风险状态
        <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label className="wide-field">
        风险描述
        <textarea
          placeholder="例如 单耗依据不完整，可能影响海关备案或后续核销"
          value={form.description}
          onChange={(event) => updateField("description", event.target.value)}
        />
        <FieldHint>{formHelpText.riskDescription}</FieldHint>
      </label>
      <label className="wide-field">
        处理措施
        <textarea
          placeholder="例如 由工艺补充测算依据，关务复核后提交补正"
          value={form.mitigationAction}
          onChange={(event) => updateField("mitigationAction", event.target.value)}
        />
        <FieldHint>{formHelpText.mitigationAction}</FieldHint>
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => updateField("remark", event.target.value)} />
      </label>
      <div className="wide-field">
        <BusinessTips tips={formTips} />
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

function RiskTable({ loading, onClose, onCopy, onDelete, onEdit, onSelect, risks, selectedId }) {
  if (loading) return <div className="section-state">正在加载风险列表</div>;
  if (!risks.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="风险事项列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>风险标题</th>
            <th>关联对象类型</th>
            <th>关联对象 ID</th>
            <th>风险类型</th>
            <th>风险等级</th>
            <th>责任人</th>
            <th>要求解决日期</th>
            <th>风险状态</th>
            <th>是否逾期</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {risks.map((risk) => {
            const overdue = isRiskOverdue(risk);
            return (
              <tr className={risk.id === selectedId ? "selected-row" : ""} key={risk.id}>
                <td>{risk.title}</td>
                <td>{getEntityTypeLabel(risk.relatedEntityType)}</td>
                <td>{risk.relatedEntityId}</td>
                <td>{risk.riskType}</td>
                <td>
                  <span className={risk.riskLevel === "高" ? "status-badge danger" : "status-badge"}>{risk.riskLevel}</span>
                </td>
                <td>{risk.owner?.name || display(risk.ownerId)}</td>
                <td>{formatWorkItemDate(risk.requiredResolutionDate)}</td>
                <td>{risk.status}</td>
                <td>
                  <span className={overdue ? "status-badge danger" : "status-badge"}>{overdue ? "已逾期" : "未逾期"}</span>
                </td>
                <td>
                  <div className="action-row">
                    <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(risk)} type="button">
                      详情
                    </button>
                    {onEdit ? <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(risk)} type="button">
                      编辑
                    </button> : null}
                    {onCopy ? <button className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(risk)} type="button">
                      复制
                    </button> : null}
                    {onClose ? <button className={`link-button ${getActionButtonClassName("closeRisk")}`} onClick={() => onClose(risk)} type="button">
                      关闭
                    </button> : null}
                    {onDelete ? <button className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(risk)} type="button">
                      停用
                    </button> : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function RiskDetail({ detail, loading, onCopy, risk }) {
  if (!risk) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条风险查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载风险详情</div>
      </section>
    );
  }

  const current = detail || risk;
  const tips = buildRiskBusinessTips(current);

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3 id="risk-detail-heading" tabIndex={-1}>{current.title}</h3>
        </div>
        <div className="detail-actions">
          {onCopy ? <button className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(current)} type="button">
            复制为新风险
          </button> : null}
          <span className={current.riskLevel === "高" || isRiskOverdue(current) ? "status-badge danger" : "status-badge"}>
            {current.status}
          </span>
        </div>
      </div>
      <BusinessTips tips={tips} />
      <div className="detail-grid">
        <div>
          <span>关联对象</span>
          <strong>
            {getEntityTypeLabel(current.relatedEntityType)} / {current.relatedEntityId}
          </strong>
        </div>
        <div>
          <span>风险类型</span>
          <strong>{current.riskType}</strong>
        </div>
        <div>
          <span>风险等级</span>
          <strong>{current.riskLevel}</strong>
        </div>
        <div>
          <span>责任人</span>
          <strong>{current.owner?.name || display(current.ownerId)}</strong>
        </div>
        <div>
          <span>发现日期</span>
          <strong>{formatWorkItemDate(current.discoveredAt)}</strong>
        </div>
        <div>
          <span>要求解决日期</span>
          <strong>{formatWorkItemDate(current.requiredResolutionDate)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>风险描述</span>
        <p>{display(current.description)}</p>
      </div>
      <div className="detail-note">
        <span>处理措施</span>
        <p>{display(current.mitigationAction)}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function RiskManagementPage() {
  const [detailOpen, setDetailOpen] = useState(false);
  const { canDo } = usePermissions();
  const canCreate = canDo("action.risk.create");
  const canEdit = canDo("action.risk.edit");
  const canCopy = canDo("action.common.copyDraft");
  const canClose = canDo("action.risk.close");
  const canDisable = canDo("action.risk.disable");
  const [filters, setFilters] = useState({
    keyword: "",
    entityType: "",
    entityId: "",
    type: "",
    level: "",
    ownerId: "",
    status: "",
    overdue: "",
  });
  const [page, setPage] = useState(1);
  const [risks, setRisks] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [riskTypeOptions, setRiskTypeOptions] = useState([]);
  const [levelOptions, setLevelOptions] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const [selectedRisk, setSelectedRisk] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const riskTemplateTypes = getRiskTemplates().map((template) => template.riskType);
  const riskTypeOptionsForForm = mergeOptionValues(riskTypeOptions, riskTemplateTypes);

  async function loadOptions() {
    try {
      const [riskTypes, riskLevels, riskStatuses] = await Promise.all([
        apiRequest("/dictionaries/by-type/风险类型"),
        apiRequest("/dictionaries/by-type/风险等级"),
        apiRequest("/dictionaries/by-type/风险状态"),
      ]);
      setRiskTypeOptions(normalizeDictionaryItems(riskTypes));
      setLevelOptions(normalizeDictionaryItems(riskLevels));
      setStatusOptions(normalizeDictionaryItems(riskStatuses));
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadRisks(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        entityType: filters.entityType,
        entityId: filters.entityId,
        type: filters.type,
        level: filters.level,
        ownerId: filters.ownerId,
        status: filters.status,
        overdue: filters.overdue,
      });
      const data = await apiRequest(`/risks${query}`);
      setRisks(data.items || []);
      mergeContextUsers((data.items || []).flatMap((item) => [item.owner, item.createdBy, item.updatedBy]));
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "风险列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadRiskDetail(risk) {
    if (!risk) return;
    setSelectedRisk(risk);
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const item = await apiRequest(`/risks/${risk.id}`);
      setDetail(item);
      mergeContextUsers(item.owner, item.createdBy, item.updatedBy);
    } catch (error) {
      setDetailError(error.message || "风险详情加载失败");
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadRisks(page);
  }, [page, filters.entityType, filters.type, filters.level, filters.ownerId, filters.status, filters.overdue]);

  function resetMessage() {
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
    loadRisks(1);
  }

  function openRiskModal(risk) {
    if (risk ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [risk?.owner] });
    setModal({ mode: risk ? "edit" : "create", item: risk, form: risk ? riskToForm(risk) : createEmptyRiskForm() });
  }

  function openRiskTemplate(templateKey) {
    if (!canCreate) return;
    if (!templateKey) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true });
    setModal({
      mode: "create",
      item: null,
      form: { ...createEmptyRiskForm(), ...applyBusinessTemplate("risk", templateKey) },
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("risk"),
    });
  }

  function openCopyRiskModal(risk) {
    if (!canCopy) return;
    if (!risk) return;
    if (!window.confirm(buildTemplateConfirmText("risk"))) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [risk.owner] });
    setModal({
      mode: "create",
      item: null,
      form: copyRiskAsDraft(risk),
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("risk"),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors = validateRiskForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/risks/${modal.item.id}` : "/risks";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapRiskFormToPayload(modal.form),
      });
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "保存成功" : "新增成功"));
      setModal(null);
      await loadRisks(page);
      if (selectedRisk) await loadRiskDetail(selectedRisk);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function closeRisk(risk) {
    if (!window.confirm(`${getActionConfirmText("closeRisk")}风险关闭不代表问题本身自动消失，请确认处理措施已记录。`)) return;
    const note = window.prompt(`请输入风险“${risk.title}”的处理措施或关闭说明`, risk.mitigationAction || "");
    if (note === null) return;
    resetMessage();
    try {
      await apiRequest(`/risks/${risk.id}/close`, { method: "POST", body: { mitigationAction: note.trim() || null } });
      setMessage("风险已关闭");
      await loadRisks(page);
      if (selectedRisk?.id === risk.id) await loadRiskDetail(risk);
    } catch (error) {
      setListError(error.message || "关闭风险失败");
    }
  }

  async function deleteRisk(risk) {
    if (!window.confirm(`确认停用风险 ${risk.title} 吗？停用后列表将不再显示。${getActionConfirmText("disableRecord")}`)) return;
    resetMessage();
    try {
      await apiRequest(`/risks/${risk.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedRisk?.id === risk.id) {
        setSelectedRisk(null);
        setDetail(null);
      }
      await loadRisks(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 风险登记</p>
          <h2>风险事项</h2>
        </div>
        {canCreate ? <div className="action-row">
          <select
            aria-label="使用风险模板"
            className="template-select"
            defaultValue=""
            onChange={(event) => {
              openRiskTemplate(event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">使用风险模板</option>
            {getBusinessTemplates("risk").map((template) => (
              <option key={template.key} value={template.key}>
                {template.label}
              </option>
            ))}
          </select>
          <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openRiskModal()} type="button">
            新增风险
          </button>
        </div> : null}
      </div>

      <PageGuide {...pageGuideContent.risks} />
      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form risk-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="标题、对象、类型、描述"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            关联对象类型
            <select value={filters.entityType} onChange={(event) => changeFilter("entityType", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={workItemEntityTypeOptions} />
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
            风险类型
            <select value={filters.type} onChange={(event) => changeFilter("type", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={riskTypeOptionsForForm} />
            </select>
          </label>
          <label>
            风险等级
            <select value={filters.level} onChange={(event) => changeFilter("level", event.target.value)}>
              <option value="">全部等级</option>
              <OptionList options={levelOptions} />
            </select>
          </label>
          <label>
            责任人
            <select value={filters.ownerId} onChange={(event) => changeFilter("ownerId", event.target.value)}>
              <option value="">全部责任人</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {formatUserOption(user)}
                </option>
              ))}
            </select>
          </label>
          <label>
            风险状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            是否逾期
            <select value={filters.overdue} onChange={(event) => changeFilter("overdue", event.target.value)}>
              <option value="">全部</option>
              <option value="true">已逾期</option>
              <option value="false">未逾期</option>
            </select>
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </section>

      <section>
        <div className="list-panel">
          <div className="subsection-header">
            <h3>风险列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <RiskTable
            loading={listLoading}
            onClose={canClose ? closeRisk : null}
            onCopy={canCopy ? openCopyRiskModal : null}
            onDelete={canDisable ? deleteRisk : null}
            onEdit={canEdit ? openRiskModal : null}
            onSelect={risk => { setDetailOpen(true); loadRiskDetail(risk); }}
            risks={risks}
            selectedId={selectedRisk?.id}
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

        <RecordDialog open={detailOpen} title="风险详情" onClose={() => setDetailOpen(false)}>
          {detailError && <p role="alert">{detailError}</p>}
          <RiskDetail detail={detail} loading={detailLoading} onCopy={canCopy ? openCopyRiskModal : null} risk={selectedRisk} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑风险" : "新增风险"}>
          <form className="modal-form" onSubmit={submitModal}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <RiskForm
              errors={formErrors}
              form={modal.form}
              levelOptions={levelOptions}
              ownerOptions={users}
              riskTypeOptions={riskTypeOptionsForForm}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={statusOptions}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("saveRisk")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
