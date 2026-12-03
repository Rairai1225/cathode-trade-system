import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import AutoCodeInput from "../components/AutoCodeInput";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import UserOptionsNotice from "../users/UserOptionsNotice";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import {
  buildQueryString,
  contactToForm,
  createEmptyContactForm,
  createEmptyCustomerForm,
  createEmptyEntityForm,
  customerToForm,
  entityToForm,
  mapContactFormToPayload,
  mapCustomerFormToPayload,
  mapEntityFormToPayload,
  normalizeDictionaryItems,
  validateContactForm,
  validateCustomerForm,
  validateEntityForm,
} from "./customer-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function yesNo(value) {
  return value ? "是" : "否";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function OptionList({ options }) {
  return options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));
}

function Modal({ title, children, onClose }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel" role="dialog" aria-modal="true" aria-label={title}>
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

function CustomerForm({ existingCodes, form, setForm, errors, typeOptions, statusOptions, users }) {
  return (
    <div className="form-grid">
      <AutoCodeInput
        existingCodes={existingCodes}
        hint={formHelpText.internalCode}
        label="客户编号"
        onChange={(code) => setForm({ ...form, code })}
        placeholder={fieldPlaceholders.customerCode}
        prefix="CUS"
        value={form.code}
      />
      <label>
        客户名称
        <input
          placeholder={fieldPlaceholders.customerName}
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </label>
      <label>
        国家/地区
        <input
          placeholder={fieldPlaceholders.countryOrRegion}
          value={form.countryOrRegion}
          onChange={(event) => setForm({ ...form, countryOrRegion: event.target.value })}
        />
      </label>
      <label>
        客户类型
        <select
          value={form.customerType}
          onChange={(event) => setForm({ ...form, customerType: event.target.value })}
        >
          <option value="">请选择</option>
          <OptionList options={typeOptions} />
        </select>
        <FieldHint>{formHelpText.customerType}</FieldHint>
      </label>
      <label>
        负责人员
        <select value={form.ownerId} onChange={(event) => setForm({ ...form, ownerId: event.target.value })}>
          <option value="">未指定</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}（{user.role}）
            </option>
          ))}
        </select>
        <FieldHint>{formHelpText.customerOwner}</FieldHint>
      </label>
      <label>
        客户状态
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

function ContactForm({ form, setForm, errors, selectedCustomerName }) {
  return (
    <div className="form-grid">
      <label>
        所属客户/主体
        <input disabled value={selectedCustomerName || form.customerId} />
      </label>
      <label>
        联系人姓名
        <input placeholder="例如 Kim Minho" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
      </label>
      <label>
        角色
        <input placeholder="例如 采购经理、关务联系人" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} />
      </label>
      <label>
        电话
        <input placeholder="例如 +82-10-0000-0000" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
      </label>
      <label>
        邮箱
        <input placeholder="例如 name@example.test" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
      </label>
      <label>
        状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="启用">启用</option>
          <option value="停用">停用</option>
        </select>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isPrimary}
          onChange={(event) => setForm({ ...form, isPrimary: event.target.checked })}
          type="checkbox"
        />
        是否主要联系人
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

function EntityForm({ form, setForm, errors, selectedCustomerName, typeOptions }) {
  return (
    <div className="form-grid">
      <label>
        主客户
        <input disabled value={selectedCustomerName || form.mainCustomerId} />
      </label>
      <label>
        关联主体名称
        <input
          placeholder="例如 委外工厂、境外采购主体、实际使用工厂"
          value={form.subjectName}
          onChange={(event) => setForm({ ...form, subjectName: event.target.value })}
        />
        <FieldHint>{formHelpText.relatedEntity}</FieldHint>
      </label>
      <label>
        主体国家/地区
        <input
          placeholder={fieldPlaceholders.countryOrRegion}
          value={form.subjectCountryOrRegion}
          onChange={(event) => setForm({ ...form, subjectCountryOrRegion: event.target.value })}
        />
      </label>
      <label>
        主体类型
        <select value={form.subjectType} onChange={(event) => setForm({ ...form, subjectType: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={typeOptions} />
        </select>
      </label>
      <label>
        状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="启用">启用</option>
          <option value="停用">停用</option>
        </select>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isFinalUserOrActualFactory}
          onChange={(event) => setForm({ ...form, isFinalUserOrActualFactory: event.target.checked })}
          type="checkbox"
        />
        是否最终用户/实际使用工厂
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isDomesticRelatedProcessor}
          onChange={(event) => setForm({ ...form, isDomesticRelatedProcessor: event.target.checked })}
          type="checkbox"
        />
        是否国内关联加工厂
      </label>
      <label className="wide-field">
        主体不一致原因
        <textarea
          placeholder="例如 合同主体与实际使用工厂不同，需记录业务原因"
          value={form.inconsistencyReason}
          onChange={(event) => setForm({ ...form, inconsistencyReason: event.target.value })}
        />
      </label>
      <label className="wide-field">
        风险提示
        <textarea
          placeholder="例如 主体关系复杂，后续出口订单和单证需重点核对"
          value={form.riskNote}
          onChange={(event) => setForm({ ...form, riskNote: event.target.value })}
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

function CustomerTable({ customers, loading, selectedCustomerId, onSelect, onEdit, onDelete }) {
  if (loading) return <div className="section-state">正在加载客户列表</div>;
  if (!customers.length) return <div className="section-empty">暂无数据</div>;

  return (
    <ResponsiveRecordTable
      label="客户列表"
      columns={["客户编号", "客户名称", "国家/地区", "客户类型", "负责人员", "客户状态", "备注", "操作"]}
    >
      {customers.map((customer) => (
        <tr role="row" className={customer.id === selectedCustomerId ? "selected-row" : ""} key={customer.id}>
          <RecordCell label="客户编号">{customer.code}</RecordCell>
          <RecordCell label="客户名称">{customer.name}</RecordCell>
          <RecordCell label="国家/地区">{customer.countryOrRegion}</RecordCell>
          <RecordCell label="客户类型">{customer.customerType}</RecordCell>
          <RecordCell label="负责人员">{display(customer.owner?.name)}</RecordCell>
          <RecordCell label="客户状态">{customer.status}</RecordCell>
          <RecordCell label="备注">{display(customer.remark)}</RecordCell>
          <RecordCell actions>
            <div className="table-actions">
              <button className="ghost-button compact" onClick={() => onSelect(customer)} type="button">
                详情
              </button>
              {onEdit ? <button className="link-button" onClick={() => onEdit(customer)} type="button">
                编辑
              </button> : null}
              {onDelete ? <button className="link-button danger" onClick={() => onDelete(customer)} type="button">
                停用
              </button> : null}
            </div>
          </RecordCell>
        </tr>
      ))}
    </ResponsiveRecordTable>
  );
}

function CustomerDetail({
  customer,
  detail,
  contacts,
  entities,
  loading,
  onAddContact,
  onEditContact,
  onDeleteContact,
  onAddEntity,
  onEditEntity,
  onDeleteEntity,
}) {
  if (!customer) {
    return (
      <section className="detail-panel" aria-label="客户详情">
        <div className="section-empty">请选择一个客户查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel" aria-label="客户详情">
        <div className="section-state">正在加载客户详情</div>
      </section>
    );
  }

  const current = detail || customer;

  return (
    <section className="detail-panel" aria-label="客户详情">
      <div className="detail-header">
        <div>
          <p className="eyebrow">客户详情</p>
          <h3>{current.name}</h3>
        </div>
        <span className="status-badge">{current.status}</span>
      </div>

      <div className="detail-grid">
        <div>
          <span>客户编号</span>
          <strong>{current.code}</strong>
        </div>
        <div>
          <span>国家/地区</span>
          <strong>{current.countryOrRegion}</strong>
        </div>
        <div>
          <span>客户类型</span>
          <strong>{current.customerType}</strong>
        </div>
        <div>
          <span>负责人员</span>
          <strong>{display(current.owner?.name)}</strong>
        </div>
      </div>

      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>

      <div className="subsection-card">
        <div className="subsection-header">
          <h4>联系人</h4>
          {onAddContact ? <button className="ghost-button compact" onClick={onAddContact} type="button">
            新增联系人
          </button> : null}
        </div>
        {contacts.length ? (
          <div className="mini-table-wrap">
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>姓名</th>
                  <th>角色</th>
                  <th>电话</th>
                  <th>邮箱</th>
                  <th>主要</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((contact) => (
                  <tr key={contact.id}>
                    <td>{contact.name}</td>
                    <td>{contact.role}</td>
                    <td>{display(contact.phone)}</td>
                    <td>{display(contact.email)}</td>
                    <td>{yesNo(contact.isPrimary)}</td>
                    <td>
                      <div className="action-row">
                        {onEditContact ? <button className="link-button" onClick={() => onEditContact(contact)} type="button">
                          编辑
                        </button> : null}
                        {onDeleteContact ? <button className="link-button danger" onClick={() => onDeleteContact(contact)} type="button">
                          停用
                        </button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="section-empty compact-empty">暂无联系人</div>
        )}
      </div>

      <div className="subsection-card">
        <div className="subsection-header">
          <h4>客户主体关系</h4>
          {onAddEntity ? <button className="ghost-button compact" onClick={onAddEntity} type="button">
            新增主体关系
          </button> : null}
        </div>
        {entities.length ? (
          <div className="mini-table-wrap">
            <table className="data-table compact-table">
              <thead>
                <tr>
                  <th>关联主体</th>
                  <th>国家/地区</th>
                  <th>主体类型</th>
                  <th>最终用户</th>
                  <th>国内加工厂</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {entities.map((entity) => (
                  <tr key={entity.id}>
                    <td>{entity.subjectName}</td>
                    <td>{entity.subjectCountryOrRegion}</td>
                    <td>{entity.subjectType}</td>
                    <td>{yesNo(entity.isFinalUserOrActualFactory)}</td>
                    <td>{yesNo(entity.isDomesticRelatedProcessor)}</td>
                    <td>
                      <div className="action-row">
                        {onEditEntity ? <button className="link-button" onClick={() => onEditEntity(entity)} type="button">
                          编辑
                        </button> : null}
                        {onDeleteEntity ? <button className="link-button danger" onClick={() => onDeleteEntity(entity)} type="button">
                          停用
                        </button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="section-empty compact-empty">暂无主体关系</div>
        )}
      </div>

      <div className="subsection-card muted-card">
        <h4>后续业务入口</h4>
        <p>项目、手册和出口订单入口将在后续任务接入。</p>
      </div>
    </section>
  );
}

export default function CustomerManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo("action.common.create");
  const canEdit = canDo("action.common.edit");
  const canDisable = canDo("action.common.disable");
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [filters, setFilters] = useState({ keyword: "", customerType: "", status: "" });
  const [page, setPage] = useState(1);
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [customerTypeOptions, setCustomerTypeOptions] = useState([]);
  const [customerStatusOptions, setCustomerStatusOptions] = useState([]);
  const { ensureUserOptions, error: userOptionsError, loading: userOptionsLoading, mergeContextUsers, users } = useLazyUserOptions();
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [detail, setDetail] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [entities, setEntities] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const selectedCustomerName = detail?.name || selectedCustomer?.name || "";

  async function loadDictionaries() {
    try {
      const [types, statuses] = await Promise.all([
        apiRequest("/dictionaries/by-type/客户类型"),
        apiRequest("/dictionaries/by-type/客户状态"),
      ]);
      setCustomerTypeOptions(normalizeDictionaryItems(types));
      setCustomerStatusOptions(normalizeDictionaryItems(statuses));
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadCustomers(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        customerType: filters.customerType,
        status: filters.status,
      });
      const data = await apiRequest(`/customers${query}`);
      setCustomers(data.items || []);
      mergeContextUsers((data.items || []).map((item) => item.owner));
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "客户列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadCustomerDetail(customer) {
    if (!customer) return;
    const request = ++detailRequest.current;
    setDetail(null);
    setSelectedCustomer(customer);
    setDetailLoading(true);
    setDetailError("");
    try {
      const [customerDetail, contactData, entityData] = await Promise.all([
        apiRequest(`/customers/${customer.id}`),
        apiRequest(`/contacts${buildQueryString({ customerId: customer.id, page: 1, pageSize: 100 })}`),
        apiRequest(`/customer-entities${buildQueryString({ mainCustomerId: customer.id, page: 1, pageSize: 100 })}`),
      ]);
      if (request !== detailRequest.current) return;
      setDetail(customerDetail);
      mergeContextUsers(customerDetail.owner);
      setContacts(contactData.items || []);
      setEntities(entityData.items || []);
    } catch (error) {
      if (request === detailRequest.current) setDetailError(error.message || "客户详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadDictionaries();
  }, []);

  useEffect(() => {
    loadCustomers(page);
  }, [page, filters.customerType, filters.status]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function openCustomerModal(customer) {
    if (customer ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [customer?.owner] });
    setModal({
      type: "customer",
      mode: customer ? "edit" : "create",
      item: customer,
      form: customer ? customerToForm(customer) : createEmptyCustomerForm(),
    });
  }

  function openContactModal(contact) {
    if (contact ? !canEdit : !canCreate) return;
    if (!selectedCustomer) return;
    resetMessage();
    setFormErrors([]);
    setModal({
      type: "contact",
      mode: contact ? "edit" : "create",
      item: contact,
      form: contact ? contactToForm(contact, selectedCustomer.id) : createEmptyContactForm(selectedCustomer.id),
    });
  }

  function openEntityModal(entity) {
    if (entity ? !canEdit : !canCreate) return;
    if (!selectedCustomer) return;
    resetMessage();
    setFormErrors([]);
    setModal({
      type: "entity",
      mode: entity ? "edit" : "create",
      item: entity,
      form: entity ? entityToForm(entity, selectedCustomer.id) : createEmptyEntityForm(selectedCustomer.id),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const validators = {
      customer: validateCustomerForm,
      contact: validateContactForm,
      entity: validateEntityForm,
    };
    const mappers = {
      customer: mapCustomerFormToPayload,
      contact: mapContactFormToPayload,
      entity: mapEntityFormToPayload,
    };
    const endpoints = {
      customer: "/customers",
      contact: "/contacts",
      entity: "/customer-entities",
    };

    const errors = validators[modal.type](modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const body = mappers[modal.type](modal.form);
      const path =
        modal.mode === "edit" ? `${endpoints[modal.type]}/${modal.item.id}` : endpoints[modal.type];
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body,
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadCustomers(page);
      if (selectedCustomer) await loadCustomerDetail(selectedCustomer);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(type, item) {
    const labels = {
      customer: `客户 ${item.name}`,
      contact: `联系人 ${item.name}`,
      entity: `主体关系 ${item.subjectName}`,
    };
    if (!window.confirm(`确认停用${labels[type]}吗？停用后列表将不再显示。`)) return;

    const endpoints = {
      customer: "/customers",
      contact: "/contacts",
      entity: "/customer-entities",
    };

    resetMessage();
    try {
      await apiRequest(`${endpoints[type]}/${item.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (type === "customer" && selectedCustomer?.id === item.id) {
        setSelectedCustomer(null);
        setDetail(null);
        setContacts([]);
        setEntities([]);
      }
      await loadCustomers(page);
      if (type !== "customer" && selectedCustomer) await loadCustomerDetail(selectedCustomer);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadCustomers(1);
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 客户基础资料</p>
          <h2>客户管理</h2>
        </div>
        {canCreate ? <button className="primary-button compact" onClick={() => openCustomerModal()} type="button">
          新增客户
        </button> : null}
      </div>

      <PageGuide {...pageGuideContent.customers} />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="客户编号、名称、国家/地区"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            客户类型
            <select value={filters.customerType} onChange={(event) => changeFilter("customerType", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={customerTypeOptions} />
            </select>
          </label>
          <label>
            客户状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={customerStatusOptions} />
            </select>
          </label>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <section>
        <div className="list-panel">
          <div className="subsection-header">
            <h3>客户列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <CustomerTable
            customers={customers}
            loading={listLoading}
            onDelete={canDisable ? (customer) => deleteItem("customer", customer) : null}
            onEdit={canEdit ? openCustomerModal : null}
            onSelect={(customer) => {
              setDetailOpen(true);
              loadCustomerDetail(customer);
            }}
            selectedCustomerId={selectedCustomer?.id}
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

        <RecordDialog open={detailOpen} title="客户详情" onClose={() => setDetailOpen(false)}>
          {detailError ? <div className="section-error" role="alert">{detailError} <button className="ghost-button compact" type="button" onClick={() => loadCustomerDetail(selectedCustomer)}>重试</button></div> : (
            <CustomerDetail
              contacts={contacts}
              customer={selectedCustomer}
             detail={detail}
              entities={entities}
              loading={detailLoading}
              onAddContact={canCreate ? () => openContactModal() : null}
              onAddEntity={canCreate ? () => openEntityModal() : null}
              onDeleteContact={canDisable ? (contact) => deleteItem("contact", contact) : null}
              onDeleteEntity={canDisable ? (entity) => deleteItem("entity", entity) : null}
              onEditContact={canEdit ? openContactModal : null}
              onEditEntity={canEdit ? openEntityModal : null}
            />
          )}
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => {
            if (!saving) setModal(null);
          }}
          title={
            modal.type === "customer"
              ? modal.mode === "edit"
                ? "编辑客户"
                : "新增客户"
              : modal.type === "contact"
                ? modal.mode === "edit"
                  ? "编辑联系人"
                  : "新增联系人"
                : modal.mode === "edit"
                  ? "编辑客户主体关系"
                  : "新增客户主体关系"
          }
        >
          <form className="modal-form" onSubmit={submitModal}>
            {modal.type === "customer" ? (
              <><UserOptionsNotice error={userOptionsError} loading={userOptionsLoading} /><CustomerForm
                errors={formErrors}
                existingCodes={customers.map((customer) => customer.code)}
                form={modal.form}
                setForm={(form) => setModal({ ...modal, form })}
                statusOptions={customerStatusOptions}
                typeOptions={customerTypeOptions}
                users={users}
              /></>
            ) : null}
            {modal.type === "contact" ? (
              <ContactForm
                errors={formErrors}
                form={modal.form}
                selectedCustomerName={selectedCustomerName}
                setForm={(form) => setModal({ ...modal, form })}
              />
            ) : null}
            {modal.type === "entity" ? (
              <EntityForm
                errors={formErrors}
                form={modal.form}
                selectedCustomerName={selectedCustomerName}
                setForm={(form) => setModal({ ...modal, form })}
                typeOptions={customerTypeOptions}
              />
            ) : null}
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
    </div>
  );
}
