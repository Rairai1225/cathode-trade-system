import RecordDialog from "../components/RecordDialog.jsx";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import { apiRequest } from "../api";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { getManualLabel } from "../p1/manual-balance-utils.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import {
  PROJECT_MATERIAL_BONDED_OPTIONS,
  PROJECT_MATERIAL_BOUNDARY_TEXT,
  PROJECT_MATERIAL_CONTROL_OPTIONS,
  PROJECT_MATERIAL_PAGE_CONFIG,
  PROJECT_MATERIAL_ROLE_OPTIONS,
  PROJECT_MATERIAL_SOURCE_OPTIONS,
  createProjectMaterialForm,
  createProjectMaterialFormFromItem,
  formatDomesticProjectMaterialQuantity,
  getProjectMaterialActionPermission,
  getProjectMaterialBadgeClass,
  mapProjectMaterialFormToPayload,
  validateProjectMaterialForm,
  yesNo,
} from "./project-material-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function OptionList({ items = [], label }) {
  return items.map((item) => (
    <option key={item.id} value={item.id}>
      {label(item)}
    </option>
  ));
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

function ProjectMaterialForm({ errors, form, options, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  function checkbox(field, label) {
    return (
      <label className="checkbox-row">
        <input checked={Boolean(form[field])} type="checkbox" onChange={(event) => update(field, event.target.checked)} />
        <span>{label}</span>
      </label>
    );
  }

  return (
    <div className="form-grid">
      <label>
        项目 <span className="required-mark">*</span>
        <select value={form.projectId} onChange={(event) => update("projectId", event.target.value)}>
          <option value="">请选择项目</option>
          <OptionList items={options.projects} label={(item) => `${item.code} / ${item.name}`} />
        </select>
      </label>
      <label>
        手册
        <select value={form.manualId} onChange={(event) => update("manualId", event.target.value)}>
          <option value="">不关联手册</option>
          <OptionList items={options.manuals} label={getManualLabel} />
        </select>
      </label>
      <label>
        销售订单
        <select value={form.salesOrderId} onChange={(event) => update("salesOrderId", event.target.value)}>
          <option value="">不关联销售订单</option>
          <OptionList items={options.salesOrders} label={(item) => `${item.orderNo} / ${item.customer?.name || item.buyerName || "订单"}`} />
        </select>
      </label>
      <label>
        目标成品 / 中间品
        <select value={form.productItemId} onChange={(event) => update("productItemId", event.target.value)}>
          <option value="">不关联成品 / 中间品</option>
          <OptionList items={options.productItems} label={(item) => `${item.code} / ${item.name}`} />
        </select>
      </label>
      <label>
        料件 <span className="required-mark">*</span>
        <select value={form.materialId} onChange={(event) => update("materialId", event.target.value)}>
          <option value="">请选择料件</option>
          <OptionList items={options.materials} label={(item) => `${item.code} / ${item.name} / ${item.materialSource || "-"}`} />
        </select>
      </label>
      <label>
        物料角色
        <select value={form.materialRole} onChange={(event) => update("materialRole", event.target.value)}>
          {PROJECT_MATERIAL_ROLE_OPTIONS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>
        管控属性
        <select value={form.materialControlType} onChange={(event) => update("materialControlType", event.target.value)}>
          {PROJECT_MATERIAL_CONTROL_OPTIONS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>
        保税属性
        <select value={form.bondedAttribute} onChange={(event) => update("bondedAttribute", event.target.value)}>
          {PROJECT_MATERIAL_BONDED_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label>
        来源类型
        <select value={form.sourceType} onChange={(event) => update("sourceType", event.target.value)}>
          {PROJECT_MATERIAL_SOURCE_OPTIONS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>
        预计单位用量
        <input value={form.estimatedUnitConsumption} onChange={(event) => update("estimatedUnitConsumption", event.target.value)} />
      </label>
      <label>
        预计损耗率
        <input value={form.estimatedLossRate} onChange={(event) => update("estimatedLossRate", event.target.value)} />
      </label>
      <label>
        安全余量
        <input value={form.safetyBufferQuantity} onChange={(event) => update("safetyBufferQuantity", event.target.value)} />
      </label>
      <label>
        计划项目用量
        <input value={form.plannedQuantity} onChange={(event) => update("plannedQuantity", event.target.value)} />
      </label>
      <label>
        单位
        <input value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <div className="wide-field checkbox-grid">
        {checkbox("includedInManual", "纳入手册")}
        {checkbox("affectsManualBalance", "影响手册余额")}
        {checkbox("affectsBondedDeduction", "影响保税扣减")}
        {checkbox("participatesInProcurementCalculation", "参与采购测算")}
        {checkbox("participatesInProductionInput", "参与生产投入")}
        {checkbox("participatesInQualityInspection", "参与质检")}
        {checkbox("participatesInLabelTrace", "参与标签/PDA")}
      </div>
      <label>
        状态
        <select value={form.status} onChange={(event) => update("status", event.target.value)}>
          <option>启用</option>
          <option>停用</option>
        </select>
      </label>
      <label className="wide-field">
        合规说明
        <textarea value={form.complianceNote} onChange={(event) => update("complianceNote", event.target.value)} />
      </label>
      <label className="wide-field">
        用途说明
        <textarea value={form.usageNote} onChange={(event) => update("usageNote", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {errors.length ? (
        <div className="form-error wide-field">
          {errors.map((error) => <div key={error}>{error}</div>)}
        </div>
      ) : null}
    </div>
  );
}

export default function ProjectMaterialManagementPage() {
  const { canDo } = usePermissions();
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filters, setFilters] = useState({ keyword: "", bondedAttribute: "", participatesInProcurementCalculation: "", status: "" });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const listRequest = useRef(0);
  const [detailOpen, setDetailOpen] = useState(false);

  function openDetail(item) {
    setSelected(item);
    setDetailOpen(true);
  }

  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(createProjectMaterialForm());
  const [formErrors, setFormErrors] = useState([]);
  const [options, setOptions] = useState({ projects: [], manuals: [], salesOrders: [], productItems: [], materials: [] });

  const canCreate = canDo(getProjectMaterialActionPermission("create"));
  const canEdit = canDo(getProjectMaterialActionPermission("edit"));
  const canDisable = canDo(getProjectMaterialActionPermission("disable"));
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    setOptionsError("");
    const [projects, manuals, salesOrders, productItems, materials] = await Promise.all([
      apiRequest("/projects?pageSize=200"),
      apiRequest("/manuals?pageSize=200"),
      apiRequest("/sales-orders?pageSize=200"),
      apiRequest("/product-items?pageSize=200"),
      apiRequest("/materials?pageSize=200"),
    ]);
    setOptions({
      projects: projects.items || [],
      manuals: manuals.items || [],
      salesOrders: salesOrders.items || [],
      productItems: productItems.items || [],
      materials: materials.items || [],
    });
  }

  async function loadItems() {
    const request = ++listRequest.current;
    setLoading(true);
    setListError("");
    try {
      const query = buildQueryString({ ...filters, page, pageSize: PAGE_SIZE });
      const data = await apiRequest(`${PROJECT_MATERIAL_PAGE_CONFIG.endpoint}${query}`);
      if (request !== listRequest.current) return;
      if (!Array.isArray(data?.items)) throw new Error("列表响应缺少物料记录。");
      setItems(data.items);
      setTotal(data.total || 0);
      setSelected((current) => {
        if (!current) return data.items?.[0] || null;
        return data.items?.find((item) => item.id === current.id) || data.items?.[0] || null;
      });
    } catch (loadError) {
      if (request !== listRequest.current) return;
      setItems([]);
      setTotal(0);
      setSelected(null);
      setListError(loadError.message || "请检查连接后重试。");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (modalOpen) refreshOptions();
  }, [modalOpen]);

  function refreshOptions() {
    loadOptions().catch((loadError) => setOptionsError(loadError.message || "加载选项失败"));
  }

  useEffect(() => {
    loadItems();
    return () => { listRequest.current += 1; };
  }, [page, filters.keyword, filters.bondedAttribute, filters.participatesInProcurementCalculation, filters.status]);

  function openCreate() {
    setEditing(null);
    setForm(createProjectMaterialForm());
    setFormErrors([]);
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm(createProjectMaterialFormFromItem(item));
    setFormErrors([]);
    setModalOpen(true);
  }

  async function saveForm(event) {
    event.preventDefault();
    const errors = validateProjectMaterialForm(form);
    setFormErrors(errors);
    if (errors.length) return;
    try {
      const payload = mapProjectMaterialFormToPayload(form);
      const saved = editing
        ? await apiRequest(`${PROJECT_MATERIAL_PAGE_CONFIG.endpoint}/${editing.id}`, { method: "PATCH", body: payload })
        : await apiRequest(PROJECT_MATERIAL_PAGE_CONFIG.endpoint, { method: "POST", body: payload });
      setMessage(editing ? "项目物料已更新" : "项目物料已创建");
      setModalOpen(false);
      setSelected(saved);
      await loadItems();
    } catch (saveError) {
      setFormErrors([saveError.message || "保存失败"]);
    }
  }

  async function disableItem(item) {
    if (!window.confirm(`确认停用项目物料 ${item.material?.name || item.materialId}？停用不会删除历史记录。`)) return;
    try {
      await apiRequest(`${PROJECT_MATERIAL_PAGE_CONFIG.endpoint}/${item.id}`, { method: "DELETE" });
      setMessage("项目物料已停用");
      await loadItems();
    } catch (disableError) {
      setError(disableError.message || "停用失败");
    }
  }

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  const selectedFacts = useMemo(() => {
    if (!selected) return [];
    return [
      ["项目", selected.project ? `${selected.project.code} / ${selected.project.name}` : "-"],
      ["手册", selected.manual ? selected.manual.manualNo : "未关联"],
      ["销售订单", selected.salesOrder ? selected.salesOrder.orderNo : "未关联"],
      ["目标成品", selected.productItem ? `${selected.productItem.code} / ${selected.productItem.name}` : "未关联"],
      ["料件", selected.material ? `${selected.material.code} / ${selected.material.name}` : "-"],
      ["物料角色", selected.materialRole],
      ["管控属性", selected.materialControlType],
      ["来源类型", selected.sourceType],
      ["预计单位用量", formatDomesticProjectMaterialQuantity(selected.estimatedUnitConsumption)],
      ["预计损耗率", formatDomesticProjectMaterialQuantity(selected.estimatedLossRate, 4)],
      ["安全余量", formatDomesticProjectMaterialQuantity(selected.safetyBufferQuantity)],
      ["计划用量", formatDomesticProjectMaterialQuantity(selected.plannedQuantity)],
    ];
  }, [selected]);

  return (
    <section className="management-page page-stack">
      <div className="page-heading">
        <p className="eyebrow">业务主线</p>
        <h2>项目物料清单</h2>
        <p>按项目核对料件、保税属性和采购测算设置。国产非保税料可用于采购和投料参考，登记时不扣减手册余额。</p>
      </div>

      <PageGuide {...pageGuideContent.projectMaterials} title="国产料的用途与保税口径" />

      <section className="module-surface" aria-labelledby="project-material-filters">
        <div className="section-heading-row">
          <h3 id="project-material-filters">筛选</h3>
          <button className="primary-button" disabled={!canCreate} onClick={openCreate} title={canCreate ? "" : "当前角色无权执行该操作"} type="button">
            新增项目物料
          </button>
        </div>
        <div className="filters-grid">
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => updateFilter("keyword", event.target.value)} placeholder="搜索项目、料件、说明" />
          </label>
          <label>
            保税属性
            <select value={filters.bondedAttribute} onChange={(event) => updateFilter("bondedAttribute", event.target.value)}>
              <option value="">全部保税属性</option>
              {PROJECT_MATERIAL_BONDED_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>
            采购测算
            <select value={filters.participatesInProcurementCalculation} onChange={(event) => updateFilter("participatesInProcurementCalculation", event.target.value)}>
              <option value="">全部</option>
              <option value="true">参与</option>
              <option value="false">不参与</option>
            </select>
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <option value="启用">启用</option>
              <option value="停用">停用</option>
            </select>
          </label>
        </div>
      </section>

      {error ? <div className="section-error">{error}</div> : null}
      {message ? <div className="section-success">{message}</div> : null}

      <div className="module-grid">
        <div className="module-surface">
          {loading ? <div className="section-state" role="status">正在加载项目物料</div> : null}
          {listError ? (
            <div role="alert" className="section-error">
              <p>项目物料加载失败：{listError}</p>
              <button className="ghost-button" type="button" onClick={loadItems}>重试</button>
            </div>
          ) : null}
          {!loading && !listError && !items.length ? (
            <div className="section-empty" role="status">
              {Object.values(filters).some(Boolean) ? "没有符合筛选条件的项目物料。" : "暂无项目物料。"}
            </div>
          ) : null}
          {!loading && !listError && items.length > 0 ? (
            <ResponsiveRecordTable
              label="项目物料列表"
              columns={["项目", "料件", "角色", "保税属性", "影响手册余额", "采购测算", "操作"]}
            >
              {items.map((item) => (
                <tr role="row" className={selected?.id === item.id ? "selected-row" : ""} key={item.id} onClick={event => event.currentTarget.querySelector("[data-record-view]")?.click()}>
                  <RecordCell label="项目">{display(item.project?.name)}</RecordCell>
                  <RecordCell label="料件">{display(item.material?.name)}</RecordCell>
                  <RecordCell label="角色">{display(item.materialRole)}</RecordCell>
                  <RecordCell label="保税属性"><span className={getProjectMaterialBadgeClass(item)}>{display(item.bondedAttribute)}</span></RecordCell>
                  <RecordCell label="影响手册余额">{yesNo(item.affectsManualBalance)}</RecordCell>
                  <RecordCell label="采购测算">{yesNo(item.participatesInProcurementCalculation)}</RecordCell>
                  <RecordCell actions>
                    <div className="table-actions">
                      <button data-record-view aria-haspopup="dialog" className="ghost-button compact" type="button" onClick={(event) => {
                        event.stopPropagation();
                        openDetail(item);
                      }}>查看</button>
                      <button className="text-button" disabled={!canEdit} onClick={(event) => { event.stopPropagation(); openEdit(item); }} type="button">编辑</button>
                      <button className="text-button danger-text" disabled={!canDisable} onClick={(event) => { event.stopPropagation(); disableItem(item); }} type="button">停用</button>
                    </div>
                  </RecordCell>
                </tr>
              ))}
            </ResponsiveRecordTable>
          ) : null}
          {!loading && !listError && totalPages > 1 && <div className="pagination-row">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage((value) => Math.max(value - 1, 1))} type="button">
              上一页
            </button>
            <span>第 {page} / {totalPages} 页</span>
            <button className="ghost-button compact" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} type="button">
              下一页
            </button>
          </div>}
        </div>

        <RecordDialog open={detailOpen} title="物料详情" onClose={() => setDetailOpen(false)}>
          {!loading && !listError && selected && <aside className="detail-panel">
            <h3>物料详情</h3>
            {selected ? (
              <>
                <div className="status-grid">
                  {selectedFacts.map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <strong>{display(value)}</strong>
                    </div>
                  ))}
                </div>
                <div className="tag-row">
                  <span className="status-badge">纳入手册：{yesNo(selected.includedInManual)}</span>
                  <span className="status-badge">影响手册余额：{yesNo(selected.affectsManualBalance)}</span>
                  <span className="status-badge">保税扣减：{yesNo(selected.affectsBondedDeduction)}</span>
                  <span className="status-badge">生产投入参考：{yesNo(selected.participatesInProductionInput)}</span>
                  <span className="status-badge">质检：{yesNo(selected.participatesInQualityInspection)}</span>
                  <span className="status-badge">标签/PDA：{yesNo(selected.participatesInLabelTrace)}</span>
                </div>
                <div className="info-block">
                  <strong>合规说明</strong>
                  <p>{display(selected.complianceNote)}</p>
                </div>
                <div className="info-block">
                  <strong>用途说明</strong>
                  <p>{display(selected.usageNote)}</p>
                </div>
              </>
            ) : null}
          </aside>}
        </RecordDialog>
      </div>

      {modalOpen ? (
        <Modal title={editing ? "编辑项目物料" : "新增项目物料"} onClose={() => setModalOpen(false)}>
          <form className="modal-form" onSubmit={saveForm}>
            {optionsError && (
              <div role="alert" className="form-error">
                <p>表单选项加载失败：{optionsError}</p>
                <button type="button" className="ghost-button" onClick={refreshOptions}>重新加载选项</button>
              </div>
            )}
            <ProjectMaterialForm errors={formErrors} form={form} options={options} setForm={setForm} />
            <div className="action-boundary-note">{PROJECT_MATERIAL_BOUNDARY_TEXT}</div>
            <div className="modal-actions">
              <button className="ghost-button" onClick={() => setModalOpen(false)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
