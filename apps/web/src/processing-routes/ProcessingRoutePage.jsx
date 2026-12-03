import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import WriteActionButton from "../permissions/WriteActionButton";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import FieldHint from "../components/FieldHint";
import { formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import {
  createEmptyFlowRecordForm,
  createEmptyRouteStepForm,
  createEmptyRouteTemplateForm,
  flowRecordToForm,
  formatManualOption,
  formatProductOption,
  formatRouteTemplateOption,
  mapFlowRecordFormToPayload,
  mapRouteStepFormToPayload,
  mapRouteTemplateFormToPayload,
  routeStepToForm,
  routeTemplateToForm,
  statusOptions,
  validateFlowRecordForm,
  validateRouteStepForm,
  validateRouteTemplateForm,
  yesNo,
} from "./processing-route-utils.mjs";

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

function Modal({ title, children, onClose, wide = false }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className={wide ? "modal-panel wide-modal" : "modal-panel"} role="dialog" aria-modal="true" aria-label={title}>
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

function Pagination({ page, total, onPageChange }) {
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  return (
    <div className="pagination-bar">
      <button className="ghost-button compact" disabled={page <= 1} onClick={() => onPageChange(page - 1)} type="button">
        上一页
      </button>
      <span>
        第 {page} / {totalPages} 页
      </span>
      <button
        className="ghost-button compact"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        type="button"
      >
        下一页
      </button>
    </div>
  );
}

function MaterialDatalist({ materials, productItems }) {
  const options = [
    ...materials.map((item) => `${item.code || ""} ${item.name || ""}`.trim()),
    ...productItems.map((item) => `${item.code || ""} ${item.name || ""}`.trim()),
  ].filter(Boolean);

  return (
    <datalist id="route-material-options">
      {options.map((option) => (
        <option key={option} value={option} />
      ))}
    </datalist>
  );
}

function TemplateForm({ errors, form, productItems, setForm }) {
  return (
    <div className="form-grid">
      <label>
        模板名称
        <input
          placeholder="例如 三元正极材料标准加工路径"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
        <FieldHint>{formHelpText.routeTemplate}</FieldHint>
      </label>
      <label>
        适用产品
        <select
          value={form.applicableProductId}
          onChange={(event) => setForm({ ...form, applicableProductId: event.target.value })}
        >
          <option value="">请选择</option>
          {productItems.map((item) => (
            <option key={item.id} value={item.id}>
              {formatProductOption(item)}
            </option>
          ))}
        </select>
      </label>
      <label>
        状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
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

function RouteTemplateTable({ items, loading, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载标准路径模板</div>;
  if (!items.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="标准路径模板">
      <table className="data-table">
        <thead>
          <tr>
            <th>模板名称</th>
            <th>适用产品</th>
            <th>状态</th>
            <th>备注</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{item.name}</td>
              <td>{item.applicableProduct?.name || item.applicableProductId}</td>
              <td>
                <span className="status-badge">{item.status}</span>
              </td>
              <td>{display(item.remark)}</td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable" className="link-button danger" onClick={() => onDelete(item)} type="button">
                    停用
                  </WriteActionButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function RouteTemplateDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个路径模板查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载路径模板详情</div>
      </section>
    );
  }

  const current = detail || item;
  const steps = current.steps || [];

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>{current.name}</h3>
        </div>
        <span className="status-badge">{current.status}</span>
      </div>
      <div className="detail-grid">
        <div>
          <span>适用产品</span>
          <strong>{current.applicableProduct?.name || current.applicableProductId}</strong>
        </div>
        <div>
          <span>状态</span>
          <strong>{current.status}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>

      <div className="subsection-card">
        <div className="subsection-header">
          <h4>模板下的路径步骤</h4>
          <span className="record-count">按加工顺序升序</span>
        </div>
        {steps.length ? (
          <div className="mini-table-wrap">
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>顺序</th>
                  <th>工艺阶段</th>
                  <th>加工企业</th>
                  <th>投入物料</th>
                  <th>产出物料</th>
                  <th>保税监管</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((step) => (
                  <tr key={step.id}>
                    <td>{step.sequence}</td>
                    <td>{step.processStage}</td>
                    <td>{step.processingEnterprise}</td>
                    <td>{step.inputMaterialNote}</td>
                    <td>{step.outputMaterialNote}</td>
                    <td>{yesNo(step.involvesBondedSupervision)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="section-empty compact-empty">暂无路径步骤</div>
        )}
      </div>
    </section>
  );
}

function RouteTemplateSection({ onTemplatesChanged, productItems, revision = 0 }) {
  const [filters, setFilters] = useState({ keyword: "", productId: "", status: "" });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  async function loadItems(nextPage = page) {
    setLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        productId: filters.productId,
        status: filters.status,
      });
      const data = await apiRequest(`/route-templates${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "路径模板列表加载失败");
    } finally {
      setLoading(false);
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
      const data = await apiRequest(`/route-templates/${item.id}`);
      if (!isCurrent()) return;
      setDetail(data);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "路径模板详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadItems(page);
  }, [page, filters.productId, filters.status, revision]);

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
    loadItems(1);
  }

  function openModal(item) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? routeTemplateToForm(item) : createEmptyRouteTemplateForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateRouteTemplateForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/route-templates/${modal.item.id}` : "/route-templates";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapRouteTemplateFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadItems(page);
      await onTemplatesChanged();
      if (selectedItem) await loadDetail(selectedItem);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`确认停用路径模板 ${item.name} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/route-templates/${item.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedItem?.id === item.id) {
        setSelectedItem(null);
        setDetail(null);
      }
      await loadItems(page);
      await onTemplatesChanged();
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <>
      <section className="filter-panel">
        <form className="filter-form route-template-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="模板名称、备注"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            适用产品
            <select value={filters.productId} onChange={(event) => changeFilter("productId", event.target.value)}>
              <option value="">全部产品</option>
              {productItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatProductOption(item)}
                </option>
              ))}
            </select>
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <StatusText error={listError} message={message} />

      <section className="customer-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>标准路径模板</h3>
            <div className="action-row">
              <span className="record-count">共 {total} 条</span>
              <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={() => openModal()} type="button">
                新增模板
              </WriteActionButton>
            </div>
          </div>
          <RouteTemplateTable
            items={items}
            loading={loading}
            onDelete={deleteItem}
            onEdit={openModal}
            onSelect={inspection.inspect}
            selectedId={selectedItem?.id}
          />
          <Pagination onPageChange={setPage} page={page} total={total} />
        </div>

        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="标准路径模板详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <RouteTemplateDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑路径模板" : "新增路径模板"}>
          <form className="modal-form" onSubmit={submitModal}>
            <TemplateForm
              errors={formErrors}
              form={modal.form}
              productItems={productItems}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className="primary-button" disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function RouteStepForm({
  errors,
  form,
  itemTypeOptions,
  particleTypeOptions,
  processStageOptions,
  routeTemplates,
  setForm,
}) {
  return (
    <div className="form-grid">
      <label>
        所属路径模板
        <select value={form.routeTemplateId} onChange={(event) => setForm({ ...form, routeTemplateId: event.target.value })}>
          <option value="">请选择</option>
          {routeTemplates.map((template) => (
            <option key={template.id} value={template.id}>
              {formatRouteTemplateOption(template)}
            </option>
          ))}
        </select>
      </label>
      <label>
        加工顺序
        <input
          min="1"
          placeholder="例如 1、2、3"
          type="number"
          value={form.sequence}
          onChange={(event) => setForm({ ...form, sequence: event.target.value })}
        />
        <FieldHint>{formHelpText.routeStep}</FieldHint>
      </label>
      <label>
        工艺阶段
        <select value={form.processStage} onChange={(event) => setForm({ ...form, processStage: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={processStageOptions} />
        </select>
      </label>
      <label>
        加工地点
        <input
          placeholder="例如 委外工厂、运营工厂"
          value={form.processingLocation}
          onChange={(event) => setForm({ ...form, processingLocation: event.target.value })}
        />
      </label>
      <label>
        加工企业
        <input
          placeholder="例如 委外工厂、运营工厂"
          value={form.processingEnterprise}
          onChange={(event) => setForm({ ...form, processingEnterprise: event.target.value })}
        />
      </label>
      <label>
        大小颗粒类型
        <select value={form.particleType} onChange={(event) => setForm({ ...form, particleType: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={particleTypeOptions} />
        </select>
      </label>
      <label>
        中间品类型
        <select
          value={form.intermediateItemType}
          onChange={(event) => setForm({ ...form, intermediateItemType: event.target.value })}
        >
          <option value="">不填</option>
          <OptionList options={itemTypeOptions} />
        </select>
      </label>
      <label>
        大小颗粒配比
        <input
          placeholder="例：大颗粒 70% / 小颗粒 30%"
          value={form.particleRatio}
          onChange={(event) => setForm({ ...form, particleRatio: event.target.value })}
        />
        <FieldHint>{formHelpText.physicalMixing}</FieldHint>
      </label>
      <label className="wide-field">
        投入物料
        <input
          list="route-material-options"
          placeholder="例如 氢氧化锂 + 大颗粒前驱体"
          value={form.inputMaterialNote}
          onChange={(event) => setForm({ ...form, inputMaterialNote: event.target.value })}
        />
        <FieldHint>{formHelpText.inputMaterial}</FieldHint>
      </label>
      <label className="wide-field">
        产出物料
        <input
          list="route-material-options"
          placeholder="例如 大颗粒烧结成品"
          value={form.outputMaterialNote}
          onChange={(event) => setForm({ ...form, outputMaterialNote: event.target.value })}
        />
        <FieldHint>{formHelpText.outputMaterial}</FieldHint>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isOutsourcedNode}
          onChange={(event) => setForm({ ...form, isOutsourcedNode: event.target.checked })}
          type="checkbox"
        />
        是否外发加工节点
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isPhysicalMixing}
          onChange={(event) => setForm({ ...form, isPhysicalMixing: event.target.checked })}
          type="checkbox"
        />
        是否物理混合
      </label>
      <div className="field-help wide-field">
        {formHelpText.outsourcedNode} {formHelpText.physicalMixing}
      </div>
      <label className="checkbox-field">
        <input
          checked={form.involvesBondedSupervision}
          onChange={(event) => setForm({ ...form, involvesBondedSupervision: event.target.checked })}
          type="checkbox"
        />
        是否涉及保税监管
      </label>
      <label>
        状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label className="wide-field">
        备案说明
        <textarea
          placeholder="例如 本节点涉及保税料件投入、外发加工或物理混合的备案说明"
          value={form.filingDescription}
          onChange={(event) => setForm({ ...form, filingDescription: event.target.value })}
        />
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

function RouteStepTable({ items, loading, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载路径步骤</div>;
  if (!items.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="路径步骤列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>所属路径模板</th>
            <th>加工顺序</th>
            <th>工艺阶段</th>
            <th>加工地点</th>
            <th>加工企业</th>
            <th>外发节点</th>
            <th>投入物料</th>
            <th>产出物料</th>
            <th>大小颗粒</th>
            <th>物理混合</th>
            <th>保税监管</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{item.routeTemplate?.name || item.routeTemplateId}</td>
              <td>{item.sequence}</td>
              <td>{item.processStage}</td>
              <td>{item.processingLocation}</td>
              <td>{item.processingEnterprise}</td>
              <td>
                <span className={item.isOutsourcedNode ? "status-badge warning" : "status-badge"}>
                  {yesNo(item.isOutsourcedNode)}
                </span>
              </td>
              <td>{item.inputMaterialNote}</td>
              <td>{item.outputMaterialNote}</td>
              <td>{item.particleType}</td>
              <td>{yesNo(item.isPhysicalMixing)}</td>
              <td>
                <span className={item.involvesBondedSupervision ? "status-badge warning" : "status-badge"}>
                  {yesNo(item.involvesBondedSupervision)}
                </span>
              </td>
              <td>{item.status}</td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable" className="link-button danger" onClick={() => onDelete(item)} type="button">
                    停用
                  </WriteActionButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function RouteStepDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个路径步骤查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载路径步骤详情</div>
      </section>
    );
  }

  const current = detail || item;

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>
            {current.sequence}. {current.processStage}
          </h3>
        </div>
        <span className="status-badge">{current.status}</span>
      </div>
      <div className="detail-grid">
        <div>
          <span>所属模板</span>
          <strong>{current.routeTemplate?.name || current.routeTemplateId}</strong>
        </div>
        <div>
          <span>加工企业</span>
          <strong>{current.processingEnterprise}</strong>
        </div>
        <div>
          <span>加工地点</span>
          <strong>{current.processingLocation}</strong>
        </div>
        <div>
          <span>大小颗粒类型</span>
          <strong>{current.particleType}</strong>
        </div>
        <div>
          <span>外发加工节点</span>
          <strong>{yesNo(current.isOutsourcedNode)}</strong>
        </div>
        <div>
          <span>保税监管</span>
          <strong>{yesNo(current.involvesBondedSupervision)}</strong>
        </div>
        <div>
          <span>物理混合</span>
          <strong>{yesNo(current.isPhysicalMixing)}</strong>
        </div>
        <div>
          <span>大小颗粒配比</span>
          <strong>{display(current.particleRatio)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>投入物料</span>
        <p>{current.inputMaterialNote}</p>
      </div>
      <div className="detail-note">
        <span>产出物料</span>
        <p>{current.outputMaterialNote}</p>
      </div>
      <div className="detail-note">
        <span>备案说明</span>
        <p>{current.filingDescription}</p>
      </div>
    </section>
  );
}

function RouteStepSection({
  itemTypeOptions,
  materials,
  particleTypeOptions,
  processStageOptions,
  productItems,
  routeTemplates,
}) {
  const [filters, setFilters] = useState({
    keyword: "",
    templateId: "",
    stage: "",
    processor: "",
    isOutsourced: "",
    isBonded: "",
    status: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  async function loadItems(nextPage = page) {
    setLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        templateId: filters.templateId,
        stage: filters.stage,
        processor: filters.processor,
        isOutsourced: filters.isOutsourced,
        isBonded: filters.isBonded,
        status: filters.status,
      });
      const data = await apiRequest(`/route-template-steps${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "路径步骤列表加载失败");
    } finally {
      setLoading(false);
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
      const data = await apiRequest(`/route-template-steps/${item.id}`);
      if (!isCurrent()) return;
      setDetail(data);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "路径步骤详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadItems(page);
  }, [page, filters.templateId, filters.stage, filters.isOutsourced, filters.isBonded, filters.status]);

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
    loadItems(1);
  }

  function openModal(item) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? routeStepToForm(item) : createEmptyRouteStepForm(filters.templateId),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateRouteStepForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/route-template-steps/${modal.item.id}` : "/route-template-steps";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapRouteStepFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadItems(page);
      if (selectedItem) await loadDetail(selectedItem);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`确认停用路径步骤 ${item.sequence}. ${item.processStage} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/route-template-steps/${item.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedItem?.id === item.id) {
        setSelectedItem(null);
        setDetail(null);
      }
      await loadItems(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <>
      <MaterialDatalist materials={materials} productItems={productItems} />
      <section className="filter-panel">
        <form className="filter-form route-step-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="阶段、企业、投入产出物料"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            路径模板
            <select value={filters.templateId} onChange={(event) => changeFilter("templateId", event.target.value)}>
              <option value="">全部模板</option>
              {routeTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {formatRouteTemplateOption(template)}
                </option>
              ))}
            </select>
          </label>
          <label>
            工艺阶段
            <select value={filters.stage} onChange={(event) => changeFilter("stage", event.target.value)}>
              <option value="">全部阶段</option>
              <OptionList options={processStageOptions} />
            </select>
          </label>
          <label>
            加工企业
            <input
              placeholder="委外工厂、运营工厂"
              value={filters.processor}
              onChange={(event) => setFilters({ ...filters, processor: event.target.value })}
            />
          </label>
          <label>
            外发节点
            <select value={filters.isOutsourced} onChange={(event) => changeFilter("isOutsourced", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            保税监管
            <select value={filters.isBonded} onChange={(event) => changeFilter("isBonded", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <StatusText error={listError} message={message} />

      <section className="customer-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>路径步骤</h3>
            <div className="action-row">
              <span className="record-count">共 {total} 条</span>
              <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={() => openModal()} type="button">
                新增步骤
              </WriteActionButton>
            </div>
          </div>
          <RouteStepTable
            items={items}
            loading={loading}
            onDelete={deleteItem}
            onEdit={openModal}
            onSelect={inspection.inspect}
            selectedId={selectedItem?.id}
          />
          <Pagination onPageChange={setPage} page={page} total={total} />
        </div>
        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="路径步骤详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <RouteStepDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑路径步骤" : "新增路径步骤"} wide>
          <form className="modal-form" onSubmit={submitModal}>
            <RouteStepForm
              errors={formErrors}
              form={modal.form}
              itemTypeOptions={itemTypeOptions}
              particleTypeOptions={particleTypeOptions}
              processStageOptions={processStageOptions}
              routeTemplates={routeTemplates}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className="primary-button" disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function FlowRecordForm({ errors, form, manuals, processStageOptions, routeTemplates, setForm }) {
  return (
    <div className="form-grid">
      <label>
        所属手册
        <select value={form.manualId} onChange={(event) => setForm({ ...form, manualId: event.target.value })}>
          <option value="">请选择</option>
          {manuals.map((manual) => (
            <option key={manual.id} value={manual.id}>
              {formatManualOption(manual)}
            </option>
          ))}
        </select>
      </label>
      <label>
        关联路径模板
        <select value={form.routeTemplateId} onChange={(event) => setForm({ ...form, routeTemplateId: event.target.value })}>
          <option value="">请选择</option>
          {routeTemplates.map((template) => (
            <option key={template.id} value={template.id}>
              {formatRouteTemplateOption(template)}
            </option>
          ))}
        </select>
      </label>
      <label>
        流向阶段
        <select value={form.flowStage} onChange={(event) => setForm({ ...form, flowStage: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={processStageOptions} />
        </select>
      </label>
      <label>
        加工企业
        <input
          placeholder="例如 委外工厂、运营工厂"
          value={form.processingEnterprise}
          onChange={(event) => setForm({ ...form, processingEnterprise: event.target.value })}
        />
      </label>
      <label className="wide-field">
        投入物料说明
        <textarea
          placeholder="例如 原材料进入委外工厂，投入大颗粒/小颗粒前驱体相关料件"
          value={form.inputMaterialNote}
          onChange={(event) => setForm({ ...form, inputMaterialNote: event.target.value })}
        />
        <FieldHint>{formHelpText.inputMaterial}</FieldHint>
      </label>
      <label className="wide-field">
        产出物料说明
        <textarea
          placeholder="例如 委外工厂产出大颗粒前驱体和小颗粒前驱体"
          value={form.outputMaterialNote}
          onChange={(event) => setForm({ ...form, outputMaterialNote: event.target.value })}
        />
        <FieldHint>{formHelpText.outputMaterial}</FieldHint>
      </label>
      <label>
        对应单耗版本
        <input
          placeholder="例如 V1-首次申报"
          value={form.consumptionVersion}
          onChange={(event) => setForm({ ...form, consumptionVersion: event.target.value })}
        />
        <FieldHint>{formHelpText.declarationVersion}</FieldHint>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isOutsourcedProcessing}
          onChange={(event) => setForm({ ...form, isOutsourcedProcessing: event.target.checked })}
          type="checkbox"
        />
        是否外发加工
      </label>
      <label className="checkbox-field">
        <input
          checked={form.involvesBondedSupervision}
          onChange={(event) => setForm({ ...form, involvesBondedSupervision: event.target.checked })}
          type="checkbox"
        />
        是否涉及保税监管
      </label>
      <label className="wide-field">
        简化数量说明
        <textarea
          placeholder="例如 P0 只记录简化数量说明，不做批次库存核算"
          value={form.simplifiedQuantityNote}
          onChange={(event) => setForm({ ...form, simplifiedQuantityNote: event.target.value })}
        />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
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

function FlowRecordTable({ items, loading, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载手册实际物料流向</div>;
  if (!items.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="手册实际物料流向">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>所属手册</th>
            <th>关联路径模板</th>
            <th>流向阶段</th>
            <th>加工企业</th>
            <th>投入物料说明</th>
            <th>产出物料说明</th>
            <th>外发加工</th>
            <th>保税监管</th>
            <th>单耗版本</th>
            <th>简化数量说明</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{formatManualOption(item.manual) || item.manualId}</td>
              <td>{item.routeTemplate?.name || item.routeTemplateId}</td>
              <td>{item.flowStage}</td>
              <td>{item.processingEnterprise}</td>
              <td>{item.inputMaterialNote}</td>
              <td>{item.outputMaterialNote}</td>
              <td>
                <span className={item.isOutsourcedProcessing ? "status-badge warning" : "status-badge"}>
                  {yesNo(item.isOutsourcedProcessing)}
                </span>
              </td>
              <td>
                <span className={item.involvesBondedSupervision ? "status-badge warning" : "status-badge"}>
                  {yesNo(item.involvesBondedSupervision)}
                </span>
              </td>
              <td>{display(item.consumptionVersion)}</td>
              <td>{display(item.simplifiedQuantityNote)}</td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable" className="link-button danger" onClick={() => onDelete(item)} type="button">
                    停用
                  </WriteActionButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function FlowRecordDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条手册物料流向查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载手册物料流向详情</div>
      </section>
    );
  }

  const current = detail || item;

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>{current.flowStage}</h3>
        </div>
        <span className="status-badge">{current.processingEnterprise}</span>
      </div>
      <div className="detail-grid">
        <div>
          <span>所属手册</span>
          <strong>{formatManualOption(current.manual) || current.manualId}</strong>
        </div>
        <div>
          <span>关联路径模板</span>
          <strong>{current.routeTemplate?.name || current.routeTemplateId}</strong>
        </div>
        <div>
          <span>是否外发加工</span>
          <strong>{yesNo(current.isOutsourcedProcessing)}</strong>
        </div>
        <div>
          <span>是否涉及保税监管</span>
          <strong>{yesNo(current.involvesBondedSupervision)}</strong>
        </div>
        <div>
          <span>对应单耗版本</span>
          <strong>{display(current.consumptionVersion)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>投入物料说明</span>
        <p>{current.inputMaterialNote}</p>
      </div>
      <div className="detail-note">
        <span>产出物料说明</span>
        <p>{current.outputMaterialNote}</p>
      </div>
      <div className="detail-note">
        <span>简化数量说明</span>
        <p>{display(current.simplifiedQuantityNote)}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

function FlowRecordSection({ manuals, processStageOptions, routeTemplates }) {
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    templateId: "",
    stage: "",
    processor: "",
    isOutsourced: "",
    isBonded: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  async function loadItems(nextPage = page) {
    setLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        manualId: filters.manualId,
        templateId: filters.templateId,
        stage: filters.stage,
        processor: filters.processor,
        isOutsourced: filters.isOutsourced,
        isBonded: filters.isBonded,
      });
      const data = await apiRequest(`/manual-flow-records${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "手册实际物料流向列表加载失败");
    } finally {
      setLoading(false);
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
      const data = await apiRequest(`/manual-flow-records/${item.id}`);
      if (!isCurrent()) return;
      setDetail(data);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "手册实际物料流向详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadItems(page);
  }, [page, filters.manualId, filters.templateId, filters.stage, filters.isOutsourced, filters.isBonded]);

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
    loadItems(1);
  }

  function openModal(item) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? flowRecordToForm(item) : createEmptyFlowRecordForm(filters.manualId, filters.templateId),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateFlowRecordForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/manual-flow-records/${modal.item.id}` : "/manual-flow-records";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapFlowRecordFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadItems(page);
      if (selectedItem) await loadDetail(selectedItem);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`确认停用手册物料流向 ${item.flowStage} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/manual-flow-records/${item.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedItem?.id === item.id) {
        setSelectedItem(null);
        setDetail(null);
      }
      await loadItems(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <>
      <section className="filter-panel">
        <form className="filter-form flow-record-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="阶段、企业、投入产出说明"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            所属手册
            <select value={filters.manualId} onChange={(event) => changeFilter("manualId", event.target.value)}>
              <option value="">全部手册</option>
              {manuals.map((manual) => (
                <option key={manual.id} value={manual.id}>
                  {formatManualOption(manual)}
                </option>
              ))}
            </select>
          </label>
          <label>
            路径模板
            <select value={filters.templateId} onChange={(event) => changeFilter("templateId", event.target.value)}>
              <option value="">全部模板</option>
              {routeTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {formatRouteTemplateOption(template)}
                </option>
              ))}
            </select>
          </label>
          <label>
            流向阶段
            <select value={filters.stage} onChange={(event) => changeFilter("stage", event.target.value)}>
              <option value="">全部阶段</option>
              <OptionList options={processStageOptions} />
            </select>
          </label>
          <label>
            加工企业
            <input
              placeholder="委外工厂、运营工厂"
              value={filters.processor}
              onChange={(event) => setFilters({ ...filters, processor: event.target.value })}
            />
          </label>
          <label>
            外发加工
            <select value={filters.isOutsourced} onChange={(event) => changeFilter("isOutsourced", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            保税监管
            <select value={filters.isBonded} onChange={(event) => changeFilter("isBonded", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <StatusText error={listError} message={message} />

      <section className="customer-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>手册实际物料流向</h3>
            <div className="action-row">
              <span className="record-count">共 {total} 条</span>
              <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={() => openModal()} type="button">
                新增流向记录
              </WriteActionButton>
            </div>
          </div>
          <FlowRecordTable
            items={items}
            loading={loading}
            onDelete={deleteItem}
            onEdit={openModal}
            onSelect={inspection.inspect}
            selectedId={selectedItem?.id}
          />
          <Pagination onPageChange={setPage} page={page} total={total} />
        </div>
        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="手册实际物料流向" onClose={inspection.close}>
          <StatusText error={detailError} />
          <FlowRecordDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => !saving && setModal(null)}
          title={modal.mode === "edit" ? "编辑手册物料流向" : "新增手册物料流向"}
          wide
        >
          <form className="modal-form" onSubmit={submitModal}>
            <FlowRecordForm
              errors={formErrors}
              form={modal.form}
              manuals={manuals}
              processStageOptions={processStageOptions}
              routeTemplates={routeTemplates}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className="primary-button" disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

const routeTabs = [
  { key: "templates", label: "标准路径模板" },
  { key: "steps", label: "路径步骤" },
  { key: "flows", label: "手册实际物料流向" },
];

export default function ProcessingRoutePage() {
  const [activeTab, setActiveTab] = useState(null);
  const [templateRevision, setTemplateRevision] = useState(0);
  const [productItems, setProductItems] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [manuals, setManuals] = useState([]);
  const [routeTemplates, setRouteTemplates] = useState([]);
  const [processStageOptions, setProcessStageOptions] = useState([]);
  const [particleTypeOptions, setParticleTypeOptions] = useState([]);
  const [itemTypeOptions, setItemTypeOptions] = useState([]);
  const [optionsError, setOptionsError] = useState("");

  async function loadRouteTemplatesForOptions() {
    const data = await apiRequest("/route-templates?page=1&pageSize=100&status=启用");
    setRouteTemplates(data.items || []);
  }

  async function loadOptions() {
    setOptionsError("");
    try {
      const [products, materialData, manualData, stages, particles, itemTypes] = await Promise.all([
        apiRequest("/product-items?page=1&pageSize=100&status=启用"),
        apiRequest("/materials?page=1&pageSize=100&status=启用"),
        apiRequest("/manuals?page=1&pageSize=100"),
        apiRequest("/dictionaries/by-type/工艺阶段"),
        apiRequest("/dictionaries/by-type/大小颗粒类型"),
        apiRequest("/dictionaries/by-type/物料类型"),
        loadRouteTemplatesForOptions(),
      ]);
      setProductItems(products.items || []);
      setMaterials(materialData.items || []);
      setManuals(manualData.items || []);
      setProcessStageOptions(normalizeDictionaryItems(stages));
      setParticleTypeOptions(normalizeDictionaryItems(particles));
      setItemTypeOptions(normalizeDictionaryItems(itemTypes));
    } catch (error) {
      setOptionsError(error.message || "加工路径基础选项加载失败");
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  return (
    <div className="customer-page">
      <div className="page-heading">
        <p className="eyebrow">P0 进料加工备案</p>
        <h2>加工路径</h2>
      </div>

      <PageGuide {...pageGuideContent.processingRoutes} />

      <section className="route-tabs" aria-label="加工路径功能区">
        {routeTabs.map((tab) => (
          <button
            className={activeTab === tab.key ? "route-tab active" : "route-tab"}
            key={tab.key}
            aria-haspopup="dialog"
            onClick={() => setActiveTab(tab.key)}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </section>

      <StatusText error={optionsError} />

      <RouteTemplateSection revision={templateRevision} onTemplatesChanged={loadRouteTemplatesForOptions} productItems={productItems} />

      <RecordDialog open={Boolean(activeTab)} title={routeTabs.find((tab) => tab.key === activeTab)?.label} onClose={() => setActiveTab(null)}>
        {activeTab === "templates" ? (
          <RouteTemplateSection
            productItems={productItems}
            onTemplatesChanged={() => {
              setTemplateRevision((value) => value + 1);
              return loadRouteTemplatesForOptions();
            }}
          />
        ) : null}
        {activeTab === "steps" ? (
          <RouteStepSection
            itemTypeOptions={itemTypeOptions}
            materials={materials}
            particleTypeOptions={particleTypeOptions}
            processStageOptions={processStageOptions}
            productItems={productItems}
            routeTemplates={routeTemplates}
          />
        ) : null}
        {activeTab === "flows" ? (
          <FlowRecordSection
            manuals={manuals}
            processStageOptions={processStageOptions}
            routeTemplates={routeTemplates}
          />
        ) : null}
      </RecordDialog>
    </div>
  );
}
