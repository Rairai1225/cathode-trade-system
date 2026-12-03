import RecordDialog from "../components/RecordDialog.jsx";
import BusinessRecordList from "../components/BusinessRecordList";
import { readRecordWorkspace, rememberRecordWorkspace } from "../navigation/record-workspace.mjs";
import { useEffect, useRef, useState } from "react";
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
  copyTaskAsDraft,
  getBusinessTemplates,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  buildTaskBusinessTips,
  createEmptyTaskForm,
  formatAttachmentOption,
  formatUserOption,
  formatWorkItemDate,
  getEntityTypeLabel,
  isTaskOverdue,
  mapTaskFormToPayload,
  taskToForm,
  taskSourceTarget,
  validateTaskForm,
  workItemEntityTypeOptions,
} from "./work-item-utils.mjs";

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

function BusinessTips({ tips }) {
  if (!tips.length) return null;
  return (
    <div className="risk-panel">
      <strong>任务提示</strong>
      <ul>
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}

function TaskForm({ attachments, errors, form, priorityOptions, setForm, statusOptions, taskTypeOptions, users }) {
  const selectedAttachment = attachments.find((attachment) => attachment.id === form.attachmentId);
  const formTips = buildTaskBusinessTips(form);

  function updateField(field, value) {
    if (field === "attachmentId") {
      const attachment = attachments.find((item) => item.id === value);
      setForm({
        ...form,
        attachmentId: value,
        attachmentNote: attachment ? formatAttachmentOption(attachment) : form.attachmentNote,
      });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        任务标题
        <input
          placeholder={fieldPlaceholders.taskTitle}
          value={form.title}
          onChange={(event) => updateField("title", event.target.value)}
        />
        <FieldHint>{formHelpText.taskTitle}</FieldHint>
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
        任务类型
        <select value={form.taskType} onChange={(event) => updateField("taskType", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={taskTypeOptions} />
        </select>
      </label>
      <label>
        负责人
        <select value={form.assigneeId} onChange={(event) => updateField("assigneeId", event.target.value)}>
          <option value="">请选择</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {formatUserOption(user)}
            </option>
          ))}
        </select>
      </label>
      <label>
        截止日期
        <input type="date" value={form.dueDate} onChange={(event) => updateField("dueDate", event.target.value)} />
        <FieldHint>{formHelpText.taskDueDate}</FieldHint>
      </label>
      <label>
        优先级
        <select value={form.priority} onChange={(event) => updateField("priority", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={priorityOptions} />
        </select>
      </label>
      <label>
        任务状态
        <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label className="wide-field">
        关联附件
        <select value={form.attachmentId} onChange={(event) => updateField("attachmentId", event.target.value)}>
          <option value="">不选择附件</option>
          {attachments.map((attachment) => (
            <option key={attachment.id} value={attachment.id}>
              {formatAttachmentOption(attachment)}
            </option>
          ))}
        </select>
      </label>
      <label className="wide-field">
        附件说明
        <input
          placeholder={selectedAttachment ? "已自动带入所选附件" : "可填写附件名称、版本或路径说明"}
          value={form.attachmentNote}
          onChange={(event) => updateField("attachmentNote", event.target.value)}
        />
      </label>
      <label className="wide-field">
        完成说明
        <textarea
          placeholder="例如 已补充单耗测算表 V2，并提交关务复核"
          value={form.completionNote}
          onChange={(event) => updateField("completionNote", event.target.value)}
        />
        <FieldHint>{formHelpText.completionNote}</FieldHint>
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

function TaskTable({ loading, onComplete, onCopy, onDelete, onEdit, onSelect, selectedId, tasks }) {
  if (loading) return <div className="section-state">正在加载任务列表</div>;
  if (!tasks.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="任务列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>任务标题</th>
            <th>关联对象类型</th>
            <th>关联对象 ID</th>
            <th>任务类型</th>
            <th>负责人</th>
            <th>截止日期</th>
            <th>优先级</th>
            <th>任务状态</th>
            <th>是否逾期</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const overdue = isTaskOverdue(task);
            return (
              <tr className={task.id === selectedId ? "selected-row" : ""} key={task.id}>
                <td>{task.title}</td>
                <td>{getEntityTypeLabel(task.relatedEntityType)}</td>
                <td>{task.relatedEntityId}</td>
                <td>{task.taskType}</td>
                <td>{task.assignee?.name || display(task.assigneeId)}</td>
                <td>{formatWorkItemDate(task.dueDate)}</td>
                <td>
                  <span className={task.priority === "高" ? "status-badge warning" : "status-badge"}>{task.priority}</span>
                </td>
                <td>{task.status}</td>
                <td>
                  <span className={overdue ? "status-badge danger" : "status-badge"}>{overdue ? "已逾期" : "未逾期"}</span>
                </td>
                <td>
                  <div className="action-row">
                    <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(task)} type="button">
                      详情
                    </button>
                    {onEdit ? <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(task)} type="button">
                      编辑
                    </button> : null}
                    {onCopy ? <button className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(task)} type="button">
                      复制
                    </button> : null}
                    {onComplete ? <button className={`link-button ${getActionButtonClassName("completeTask")}`} onClick={() => onComplete(task)} type="button">
                      完成
                    </button> : null}
                    {onDelete ? <button className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(task)} type="button">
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

function TaskSource({ task }) {
  const { canViewPage } = usePermissions();
  const target = taskSourceTarget(task.relatedEntityType, task.relatedEntityId);
  const canOpen = Boolean(target && canViewPage(target.page));
  const endpoint = canOpen ? target.endpoint : "";
  const [source, setSource] = useState(null);
  useEffect(() => {
    if (!endpoint) return;
    let active = true;
    apiRequest(endpoint).then(record => { if (active) setSource({ endpoint, record }); })
      .catch(error => { if (active) setSource({ endpoint, error: error.message || "关联记录不可用" }); });
    return () => { active = false; };
  }, [endpoint]);
  if (!target) return <strong>{getEntityTypeLabel(task.relatedEntityType)} / {task.relatedEntityId || "未登记"}</strong>;
  if (!canOpen) return <strong>{target.label} · 当前角色无查看权限</strong>;
  if (source?.endpoint !== endpoint) return <span role="status">正在读取关联{target.label}…</span>;
  if (!source.record?.[target.field]) return <span role="status">{target.label} · {source.error || "关联记录不可用"}</span>;
  return <a className="link-button" href={`#/${target.route}`}>{target.label} · {source.record[target.field]}</a>;
}

function TaskDetail({ detail, loading, onCopy, task }) {
  if (!task) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条任务查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载任务详情</div>
      </section>
    );
  }

  const current = detail || task;
  const tips = buildTaskBusinessTips(current);

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>{current.title}</h3>
        </div>
        <div className="detail-actions">
          {onCopy ? <button className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(current)} type="button">
            复制为新任务
          </button> : null}
          <span className={isTaskOverdue(current) ? "status-badge danger" : "status-badge"}>{current.status}</span>
        </div>
      </div>
      <BusinessTips tips={tips} />
      <div className="detail-grid">
        <div>
          <span>关联对象</span>
          <TaskSource task={current} />
        </div>
        <div>
          <span>任务类型</span>
          <strong>{current.taskType}</strong>
        </div>
        <div>
          <span>负责人</span>
          <strong>{current.assignee?.name || display(current.assigneeId)}</strong>
        </div>
        <div>
          <span>截止日期</span>
          <strong>{formatWorkItemDate(current.dueDate)}</strong>
        </div>
        <div>
          <span>优先级</span>
          <strong>{current.priority}</strong>
        </div>
        <div>
          <span>任务状态</span>
          <strong>{current.status}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>完成说明</span>
        <p>{display(current.completionNote)}</p>
      </div>
      <div className="detail-note">
        <span>附件说明</span>
        <p>{display(current.attachmentNote)}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function TaskManagementPage({ initialTaskId = "" }) {
  const { access, canDo } = usePermissions();
  const [saved] = useState(() => readRecordWorkspace("tasks", access.user?.id));
  const detailRequest = useRef(0);
  const listRequest = useRef(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const canCreate = canDo("action.task.create");
  const canEdit = canDo("action.task.edit");
  const canCopy = canDo("action.common.copyDraft");
  const canComplete = canDo("action.task.complete");
  const canDisable = canDo("action.task.cancel");
  const [filters, setFilters] = useState(saved.filters || {
    keyword: "",
    entityType: "",
    entityId: "",
    type: "",
    ownerId: "",
    status: "",
    priority: "",
    overdue: "",
  });
  const [page, setPage] = useState(saved.page || 1);
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [taskTypeOptions, setTaskTypeOptions] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [priorityOptions, setPriorityOptions] = useState([]);
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const [attachments, setAttachments] = useState([]);
  const [selectedTask, setSelectedTask] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    try {
      const [taskTypes, taskStatuses, priorities, attachmentData] = await Promise.all([
        apiRequest("/dictionaries/by-type/任务类型"),
        apiRequest("/dictionaries/by-type/任务状态"),
        apiRequest("/dictionaries/by-type/任务优先级"),
        apiRequest("/attachments?page=1&pageSize=100"),
      ]);
      setTaskTypeOptions(normalizeDictionaryItems(taskTypes));
      setStatusOptions(normalizeDictionaryItems(taskStatuses));
      setPriorityOptions(normalizeDictionaryItems(priorities));
      setAttachments(attachmentData.items || []);
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadTasks(nextPage = page) {
    const request = ++listRequest.current;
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
        ownerId: filters.ownerId,
        status: filters.status,
        priority: filters.priority,
        overdue: filters.overdue,
      });
      const data = await apiRequest(`/tasks${query}`);
      if (request !== listRequest.current) return;
      setTasks(data.items || []);
      mergeContextUsers((data.items || []).flatMap((item) => [item.owner, item.assignee, item.createdBy, item.updatedBy]));
      setTotal(data.total || 0);
    } catch (error) {
      if (request === listRequest.current) setListError(error.message || "任务列表加载失败");
    } finally {
      if (request === listRequest.current) setListLoading(false);
    }
  }

  async function loadTaskDetail(task, showDialog = false) {
    if (!task?.id) return;
    if (showDialog) setDetailOpen(true);
    const request = ++detailRequest.current;
    setSelectedTask(task);
    setDetail(null);
    rememberRecordWorkspace("tasks", access.user?.id, { taskId: task.id });
    setDetailLoading(true);
    setDetailError("");
    try {
      const item = await apiRequest(`/tasks/${encodeURIComponent(task.id)}`);
      if (request !== detailRequest.current) return;
      setSelectedTask(item);
      setDetail(item);
      mergeContextUsers(item.owner, item.assignee, item.createdBy, item.updatedBy);
    } catch (error) {
      if (request !== detailRequest.current) return;
      setSelectedTask(null);
      setDetailError(error.message || "原任务不可用，请在列表核对。");
    } finally {
      if (request === detailRequest.current) {
        setDetailLoading(false);
      }
    }
  }

  useEffect(() => {
    loadOptions();
    const id = initialTaskId || saved.taskId;
    if (id) loadTaskDetail({ id }, Boolean(initialTaskId));
    return () => { detailRequest.current += 1; listRequest.current += 1; };
  }, []);

  useEffect(() => {
    rememberRecordWorkspace("tasks", access.user?.id, { filters, page });
  }, [filters, page, access.user?.id]);

  useEffect(() => {
    loadTasks(page);
  }, [page, filters.entityType, filters.type, filters.ownerId, filters.status, filters.priority, filters.overdue]);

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
    loadTasks(1);
  }

  function openTaskModal(task) {
    if (task ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [task?.owner, task?.assignee] });
    setModal({ mode: task ? "edit" : "create", item: task, form: task ? taskToForm(task) : createEmptyTaskForm() });
  }

  function openTaskTemplate(templateKey) {
    if (!canCreate) return;
    if (!templateKey) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true });
    setModal({
      mode: "create",
      item: null,
      form: { ...createEmptyTaskForm(), ...applyBusinessTemplate("task", templateKey) },
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("task"),
    });
  }

  function openCopyTaskModal(task) {
    if (!canCopy) return;
    if (!task) return;
    if (!window.confirm(buildTemplateConfirmText("task"))) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [task.owner, task.assignee] });
    setModal({
      mode: "create",
      item: null,
      form: copyTaskAsDraft(task),
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("task"),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors = validateTaskForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/tasks/${modal.item.id}` : "/tasks";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapTaskFormToPayload(modal.form, attachments),
      });
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "保存成功" : "新增成功"));
      setModal(null);
      await loadTasks(page);
      if (selectedTask) await loadTaskDetail(selectedTask);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function completeTask(task) {
    if (!window.confirm(`${getActionConfirmText("completeTask")}确认继续完成任务吗？`)) return;
    const completionNote = window.prompt(`请输入任务“${task.title}”的完成说明`);
    if (completionNote === null) return;
    if (!completionNote.trim()) {
      setListError("完成任务需要填写完成说明");
      return;
    }
    resetMessage();
    try {
      await apiRequest(`/tasks/${task.id}/complete`, { method: "POST", body: { completionNote: completionNote.trim() } });
      setMessage("任务已完成");
      await loadTasks(page);
      if (selectedTask?.id === task.id) await loadTaskDetail(task);
    } catch (error) {
      setListError(error.message || "完成任务失败");
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`确认停用任务 ${task.title} 吗？停用后列表将不再显示。${getActionConfirmText("disableRecord")}`)) return;
    resetMessage();
    try {
      await apiRequest(`/tasks/${task.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedTask?.id === task.id) {
        setSelectedTask(null);
        setDetail(null);
      }
      await loadTasks(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 待办协同</p>
          <h2>任务管理</h2>
        </div>
        {canCreate ? <div className="action-row">
          <select
            aria-label="使用任务模板"
            className="template-select"
            defaultValue=""
            onChange={(event) => {
              openTaskTemplate(event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">使用任务模板</option>
            {getBusinessTemplates("task").map((template) => (
              <option key={template.key} value={template.key}>
                {template.label}
              </option>
            ))}
          </select>
          <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openTaskModal()} type="button">
            新增任务
          </button>
        </div> : null}
      </div>

      <PageGuide {...pageGuideContent.tasks} />
      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form task-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="标题、对象、类型、说明"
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
            任务类型
            <select value={filters.type} onChange={(event) => changeFilter("type", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={taskTypeOptions} />
            </select>
          </label>
          <label>
            负责人
            <select value={filters.ownerId} onChange={(event) => changeFilter("ownerId", event.target.value)}>
              <option value="">全部负责人</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {formatUserOption(user)}
                </option>
              ))}
            </select>
          </label>
          <label>
            任务状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            优先级
            <select value={filters.priority} onChange={(event) => changeFilter("priority", event.target.value)}>
              <option value="">全部优先级</option>
              <OptionList options={priorityOptions} />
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
            <h3>任务列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <TaskTable
            loading={listLoading}
            onComplete={canComplete ? completeTask : null}
            onCopy={canCopy ? openCopyTaskModal : null}
            onDelete={canDisable ? deleteTask : null}
            onEdit={canEdit ? openTaskModal : null}
            onSelect={task => loadTaskDetail(task, true)}
            selectedId={selectedTask?.id}
            tasks={tasks}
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

        <RecordDialog open={detailOpen} title="任务详情" onClose={() => setDetailOpen(false)}>
          <div role="region" aria-label="所选任务详情">
          {detailError && <p role="status">{detailError}</p>}
          <TaskDetail detail={detail} loading={detailLoading} onCopy={canCopy ? openCopyTaskModal : null} task={selectedTask} />
          </div>
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑任务" : "新增任务"}>
          <form className="modal-form" onSubmit={submitModal}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <TaskForm
              attachments={attachments}
              errors={formErrors}
              form={modal.form}
              priorityOptions={priorityOptions}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={statusOptions}
              taskTypeOptions={taskTypeOptions}
              users={users}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("saveTask")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
