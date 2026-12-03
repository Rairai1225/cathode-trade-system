import RecordDialog from "../components/RecordDialog.jsx";
import ReturnPlanSection from "./ReturnPlanSection";
import BusinessRecordList from "../components/BusinessRecordList";
import { LedgerOptionsNotice, useLedgerOptions } from "../options/useLedgerOptions";
import WriteActionButton from "../permissions/WriteActionButton";
import "./issue-origin.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import {
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyOutsourcingOrderAsDraft,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  canDeleteIssueItem,
  canDeleteReturnItem,
  canEditIssueItemKeyFields,
  canEditReturnItemKeyFields,
  collectOutsourcingInventoryMovements,
  createAbnormalCloseForm,
  createConfirmIssueForm,
  createConfirmLossForm,
  createConfirmReturnForm,
  createEmptyIssueItemForm,
  createEmptyOutsourcingOrderForm,
  createEmptyReturnItemForm,
  formatDate,
  formatDateTime,
  formatQuantity,
  generateNextOutsourcingNo,
  getManualLabel,
  getMaterialLabel,
  getProductItemLabel,
  getInventoryLockLabel,
  getRouteTemplateLabel,
  getStatusClass,
  issueItemToForm,
  mapAbnormalCloseFormToPayload,
  mapConfirmIssueFormToPayload,
  mapConfirmLossFormToPayload,
  mapConfirmReturnFormToPayload,
  mapIssueItemFormToPayload,
  mapOutsourcingOrderFormToPayload,
  mapReturnItemFormToPayload,
  outsourcingActionHelpText,
  outsourcingBoundaryText,
  outsourcingInventoryEmptyText,
  outsourcingInventoryHelpText,
  outsourcingLockHelpText,
  outsourcingOrderToForm,
  returnItemToForm,
  validateAbnormalCloseForm,
  validateConfirmIssueForm,
  validateConfirmLossForm,
  validateConfirmReturnForm,
  validateIssueItemForm,
  validateOutsourcingOrderForm,
  validateReturnItemForm,
} from "./outsourcing-utils.mjs";

const PAGE_SIZE = 10;

const pageGuide = {
  tag: "业务动作",
  purpose: "用于记录运营工厂将保税料件外发给委外工厂加工，以及委外工厂返还前驱体/中间品的过程。",
  owner: "关务、仓库、委外工厂对接人和工艺人员协同维护。",
  impact: "确认外发出库会生成“外发出库”库存流水；确认返还入库会生成“外发返还入库”库存流水，并重算手册余额。",
  limitations: "不做委外工厂独立门户、加工费结算、复杂审批、自动风险判断或自动海关申报。",
};

function display(value) {
  return value || "-";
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

function ManualSelect({ manuals, value, onChange, placeholder = "请选择手册" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {manuals.map((manual) => (
        <option key={manual.id} value={manual.id}>
          {getManualLabel(manual)}
        </option>
      ))}
    </select>
  );
}

function RouteTemplateSelect({ routeTemplates, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">不关联路径模板</option>
      {routeTemplates.map((routeTemplate) => (
        <option key={routeTemplate.id} value={routeTemplate.id}>
          {getRouteTemplateLabel(routeTemplate)}
        </option>
      ))}
    </select>
  );
}

function MaterialSelect({ materials, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">请选择料件</option>
      {materials.map((material) => (
        <option key={material.id} value={material.id}>
          {getMaterialLabel(material)}
        </option>
      ))}
    </select>
  );
}

function ProductItemSelect({ productItems, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">请选择返还物料</option>
      {productItems.map((productItem) => (
        <option key={productItem.id} value={productItem.id}>
          {getProductItemLabel(productItem)}
        </option>
      ))}
    </select>
  );
}

function UserSelect({ users, value, onChange, placeholder = "可选确认人" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {users.map((user) => (
        <option key={user.id} value={user.id}>
          {user.name} / {user.department || user.role}
        </option>
      ))}
    </select>
  );
}

function OutsourcingOrderForm({
  errors,
  filingStatusOptions,
  form,
  manuals,
  onGenerateNo,
  processStatusOptions,
  routeTemplates,
  setForm,
  statusOptions,
  customsStatusOptions,
}) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        外发单号
        <div className="inline-input-action">
          <input
            placeholder="例如 OUT-202606-001"
            value={form.outsourcingNo}
            onChange={(event) => update("outsourcingNo", event.target.value)}
          />
          <button className="ghost-button compact" onClick={onGenerateNo} type="button">
            自动生成
          </button>
        </div>
      </label>
      <label>
        所属手册
        <ManualSelect manuals={manuals} value={form.manualId} onChange={(value) => update("manualId", value)} />
      </label>
      <label>
        路径模板
        <RouteTemplateSelect
          routeTemplates={routeTemplates}
          value={form.routeTemplateId}
          onChange={(value) => update("routeTemplateId", value)}
        />
      </label>
      <label>
        外发单位
        <input value={form.outsourcingCompanyName} onChange={(event) => update("outsourcingCompanyName", event.target.value)} />
      </label>
      <label>
        外发备案状态
        <select value={form.outsourcingFilingStatus} onChange={(event) => update("outsourcingFilingStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={filingStatusOptions} />
        </select>
      </label>
      <label>
        外发日期
        <input type="date" value={form.issueDate} onChange={(event) => update("issueDate", event.target.value)} />
      </label>
      <label>
        预计返还日期
        <input
          type="date"
          value={form.expectedReturnDate}
          onChange={(event) => update("expectedReturnDate", event.target.value)}
        />
      </label>
      <label>
        外发状态
        <select value={form.status} onChange={(event) => update("status", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label>
        工艺确认状态
        <select value={form.processConfirmStatus} onChange={(event) => update("processConfirmStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={processStatusOptions} />
        </select>
      </label>
      <label>
        关务确认状态
        <select value={form.customsConfirmStatus} onChange={(event) => update("customsConfirmStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={customsStatusOptions} />
        </select>
      </label>
      <label className="wide-field">
        损耗/差异原因
        <textarea value={form.lossReason} onChange={(event) => update("lossReason", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      <div className="field-help wide-field">{outsourcingBoundaryText}</div>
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

function IssueItemForm({ errors, form, item, materials, setForm }) {
  const locked = Boolean(item?.inventoryMovementId);
  const selectedMaterial = materials.find((material) => material.id === form.materialId);
  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "materialId") {
      const material = materials.find((candidate) => candidate.id === value);
      if (material?.unit) nextForm.unit = material.unit;
      if (!nextForm.stockLocation) nextForm.stockLocation = "运营工厂保税仓";
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      {locked ? <div className="field-help wide-field">已生成库存流水，料件和数量不可修改，只允许补充备注。</div> : null}
      <label>
        料件
        {locked ? <input readOnly value={getMaterialLabel(item.material)} /> : <MaterialSelect materials={materials} value={form.materialId} onChange={(value) => update("materialId", value)} />}
      </label>
      <label>
        外发数量
        <input
          min="0"
          readOnly={locked}
          type="number"
          value={form.issueQuantity}
          onChange={(event) => update("issueQuantity", event.target.value)}
        />
      </label>
      {selectedMaterial ? (
        <div className="field-help wide-field">
          已带出料件信息：{[selectedMaterial.name, selectedMaterial.hsCode, selectedMaterial.itemType || selectedMaterial.materialType, selectedMaterial.source]
            .filter(Boolean)
            .join(" / ") || "暂无扩展信息"}
        </div>
      ) : null}
      <label>
        单位
        <input readOnly={locked} value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        外发前库存地点
        <input
          readOnly={locked}
          value={form.stockLocation}
          onChange={(event) => update("stockLocation", event.target.value)}
        />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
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

function ReturnItemForm({ errors, form, item, productItems, setForm }) {
  const locked = Boolean(item?.inventoryMovementId);
  const selectedProduct = productItems.find((product) => product.id === form.productItemId);
  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "productItemId") {
      const product = productItems.find((candidate) => candidate.id === value);
      if (product?.unit) nextForm.unit = product.unit;
      if (!nextForm.inboundLocation) nextForm.inboundLocation = "运营工厂中间品仓";
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      {locked ? (
        <div className="field-help wide-field">已生成库存流水，返还物料和返还数量不可修改；仍可维护损耗、差异和备注。</div>
      ) : null}
      <label>
        返还物料
        {locked ? (
          <input readOnly value={getProductItemLabel(item.productItem)} />
        ) : (
          <ProductItemSelect productItems={productItems} value={form.productItemId} onChange={(value) => update("productItemId", value)} />
        )}
      </label>
      <label>
        返还数量
        <input
          min="0"
          readOnly={locked}
          type="number"
          value={form.returnQuantity}
          onChange={(event) => update("returnQuantity", event.target.value)}
        />
      </label>
      {selectedProduct ? (
        <div className="field-help wide-field">
          已带出返还物料信息：{[selectedProduct.name, selectedProduct.hsCode, selectedProduct.itemType || selectedProduct.productType]
            .filter(Boolean)
            .join(" / ") || "暂无扩展信息"}
        </div>
      ) : null}
      <label>
        已确认损耗数量
        <input
          min="0"
          type="number"
          value={form.confirmedLossQuantity}
          onChange={(event) => update("confirmedLossQuantity", event.target.value)}
        />
      </label>
      <label>
        待核对差异数量
        <input
          min="0"
          type="number"
          value={form.pendingDifferenceQuantity}
          onChange={(event) => update("pendingDifferenceQuantity", event.target.value)}
        />
      </label>
      <label>
        单位
        <input readOnly={locked} value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        返还日期
        <input readOnly={locked} type="date" value={form.returnDate} onChange={(event) => update("returnDate", event.target.value)} />
      </label>
      <label>
        入库地点
        <input readOnly={locked} value={form.inboundLocation} onChange={(event) => update("inboundLocation", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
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

function ConfirmIssueForm({ errors, form, setForm, users }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }
  return (
    <div className="form-grid">
      <div className="field-help wide-field">
        {outsourcingActionHelpText.confirmIssue}
      </div>
      <label>
        外发日期
        <input type="date" value={form.issueDate} onChange={(event) => update("issueDate", event.target.value)} />
      </label>
      <label>
        出库库存地点
        <input value={form.stockLocation} onChange={(event) => update("stockLocation", event.target.value)} />
      </label>
      <label>
        确认人
        <UserSelect users={users} value={form.confirmedById} onChange={(value) => update("confirmedById", value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {errors.length ? <div className="form-error wide-field">{errors.map((error) => <div key={error}>{error}</div>)}</div> : null}
    </div>
  );
}

function ConfirmReturnForm({ errors, form, setForm, users }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }
  return (
    <div className="form-grid">
      <div className="field-help wide-field">
        {outsourcingActionHelpText.confirmReturn}
      </div>
      <label>
        返还日期
        <input type="date" value={form.returnDate} onChange={(event) => update("returnDate", event.target.value)} />
      </label>
      <label>
        入库地点
        <input value={form.inboundLocation} onChange={(event) => update("inboundLocation", event.target.value)} />
      </label>
      <label>
        确认人
        <UserSelect users={users} value={form.confirmedById} onChange={(value) => update("confirmedById", value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {errors.length ? <div className="form-error wide-field">{errors.map((error) => <div key={error}>{error}</div>)}</div> : null}
    </div>
  );
}

function ConfirmLossForm({ errors, form, setForm, users, returnItems, processStatusOptions, customsStatusOptions }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }
  function updateAdjustment(index, field, value) {
    const nextAdjustments = [...form.returnItemAdjustments];
    nextAdjustments[index] = { ...nextAdjustments[index], [field]: value };
    update("returnItemAdjustments", nextAdjustments);
  }

  return (
    <div className="form-grid">
      <div className="field-help wide-field">{outsourcingActionHelpText.confirmLoss}</div>
      <label className="wide-field">
        损耗/差异原因
        <textarea value={form.lossReason} onChange={(event) => update("lossReason", event.target.value)} />
      </label>
      <label>
        工艺确认状态
        <select value={form.processConfirmStatus} onChange={(event) => update("processConfirmStatus", event.target.value)}>
          <option value="">不更新</option>
          <OptionList options={processStatusOptions} />
        </select>
      </label>
      <label>
        工艺确认人
        <UserSelect users={users} value={form.processConfirmedById} onChange={(value) => update("processConfirmedById", value)} />
      </label>
      <label>
        工艺确认时间
        <input type="date" value={form.processConfirmedAt} onChange={(event) => update("processConfirmedAt", event.target.value)} />
      </label>
      <label>
        关务确认状态
        <select value={form.customsConfirmStatus} onChange={(event) => update("customsConfirmStatus", event.target.value)}>
          <option value="">不更新</option>
          <OptionList options={customsStatusOptions} />
        </select>
      </label>
      <label>
        关务确认人
        <UserSelect users={users} value={form.customsConfirmedById} onChange={(value) => update("customsConfirmedById", value)} />
      </label>
      <label>
        关务确认时间
        <input type="date" value={form.customsConfirmedAt} onChange={(event) => update("customsConfirmedAt", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      <BusinessRecordList label="返还物料损耗调整" className="wide-field mini-table-wrap">
        <table className="data-table compact-table">
          <thead>
            <tr>
              <th>返还物料</th>
              <th>已确认损耗</th>
              <th>待核对差异</th>
              <th>明细备注</th>
            </tr>
          </thead>
          <tbody>
            {form.returnItemAdjustments.length ? (
              form.returnItemAdjustments.map((adjustment, index) => {
                const returnItem = returnItems.find((item) => item.id === adjustment.returnItemId);
                return (
                  <tr key={adjustment.returnItemId}>
                    <td>{getProductItemLabel(returnItem?.productItem)}</td>
                    <td>
                      <input
                        min="0"
                        type="number"
                        value={adjustment.confirmedLossQuantity}
                        onChange={(event) => updateAdjustment(index, "confirmedLossQuantity", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        min="0"
                        type="number"
                        value={adjustment.pendingDifferenceQuantity}
                        onChange={(event) => updateAdjustment(index, "pendingDifferenceQuantity", event.target.value)}
                      />
                    </td>
                    <td>
                      <input value={adjustment.remark} onChange={(event) => updateAdjustment(index, "remark", event.target.value)} />
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="4">暂无返还明细，可先维护返还物料。</td>
              </tr>
            )}
          </tbody>
        </table>
      </BusinessRecordList>
      {errors.length ? <div className="form-error wide-field">{errors.map((error) => <div key={error}>{error}</div>)}</div> : null}
    </div>
  );
}

function AbnormalCloseForm({ errors, form, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }
  return (
    <div className="form-grid">
      <div className="field-help wide-field">{outsourcingActionHelpText.abnormalClose}</div>
      <label className="wide-field">
        异常关闭原因
        <textarea value={form.reason} onChange={(event) => update("reason", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {errors.length ? <div className="form-error wide-field">{errors.map((error) => <div key={error}>{error}</div>)}</div> : null}
    </div>
  );
}

function OrderTable({ items, loading, onCopy, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="empty-state">外发加工单加载中...</div>;
  if (!items.length) return <div className="empty-state">暂无外发加工单</div>;
  return (
    <BusinessRecordList label="外发加工单列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>外发单号</th>
            <th>所属手册</th>
            <th>外发单位</th>
            <th>备案状态</th>
            <th>外发日期</th>
            <th>预计返还</th>
            <th>状态</th>
            <th>外发 / 返还明细</th>
            <th>工艺确认</th>
            <th>关务确认</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className={item.id === selectedId ? "selected-row" : ""}>
              <td>{item.outsourcingNo}</td>
              <td>{getManualLabel(item.manual)}</td>
              <td>{item.outsourcingCompanyName}</td>
              <td><span className={getStatusClass(item.outsourcingFilingStatus)}>{item.outsourcingFilingStatus}</span></td>
              <td>{formatDate(item.issueDate)}</td>
              <td>{formatDate(item.expectedReturnDate)}</td>
              <td><span className={getStatusClass(item.status)}>{item.status}</span></td>
              <td>
                {item.issueItemCount} 行 / {item.returnItemCount} 行
              </td>
              <td>{display(item.processConfirmStatus)}</td>
              <td>{display(item.customsConfirmStatus)}</td>
              <td>
                <div className="action-row">
                  <button className={`ghost-button compact ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(item)} type="button">详情</button>
                  <WriteActionButton permission="action.common.edit" className={`ghost-button compact ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(item)} type="button">编辑</WriteActionButton>
                  <WriteActionButton permission="action.common.copyDraft" className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(item)} type="button">复制</WriteActionButton>
                  <WriteActionButton permission="action.common.disable" className={`danger-button compact ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(item)} type="button">停用</WriteActionButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function DetailGrid({ order, productItems, onChange }) {
  if (!order) return <div className="empty-state">请选择外发加工单查看详情</div>;
  return (
    <>
      <ReturnPlanSection key={order.id} order={order} productItems={productItems} onChange={onChange} />
      <div className="detail-grid compact-detail-grid">
        <div><span>外发单号</span><strong>{order.outsourcingNo}</strong></div>
        <div><span>所属手册</span><strong>{getManualLabel(order.manual)}</strong></div>
        <div><span>路径模板</span><strong>{getRouteTemplateLabel(order.routeTemplate)}</strong></div>
        <div><span>外发单位</span><strong>{order.outsourcingCompanyName}</strong></div>
        <div><span>备案状态</span><strong><span className={getStatusClass(order.outsourcingFilingStatus)}>{order.outsourcingFilingStatus}</span></strong></div>
        <div><span>外发日期</span><strong>{formatDate(order.issueDate)}</strong></div>
        <div><span>预计返还日期</span><strong>{formatDate(order.expectedReturnDate)}</strong></div>
        <div><span>状态</span><strong><span className={getStatusClass(order.status)}>{order.status}</span></strong></div>
        <div><span>工艺确认</span><strong><span className={getStatusClass(order.processConfirmStatus)}>{order.processConfirmStatus}</span></strong></div>
        <div><span>关务确认</span><strong><span className={getStatusClass(order.customsConfirmStatus)}>{order.customsConfirmStatus}</span></strong></div>
      </div>
      <div className="detail-note">
        <span>损耗/差异原因</span>
        <p>{display(order.lossReason)}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(order.remark)}</p>
      </div>
    </>
  );
}

function IssueOrigin({ item }) {
  const origin = item.importOrigin;
  const material = getMaterialLabel(item.material);
  if (origin?.status === "restricted") {
    return <p className="os-origin-state"><strong>{material} · 来源权限受限</strong>{origin.reason || "当前账号无权查看此笔来源台账。"}</p>;
  }
  const fields = [origin?.procurementNo, origin?.importBatchNo, origin?.lotCode, origin?.receiptMovementNo,
    origin?.issueMovementNo, origin?.unit, origin?.evidence?.id, origin?.evidence?.name, origin?.evidence?.version];
  const verified = origin?.status === "verified" && fields.every((v) => typeof v === "string" && v.trim())
    && [origin.receiptQuantity, origin.issueQuantity].every((v) => Number.isFinite(v) && v > 0);
  if (!verified) {
    return <p className="os-origin-state os-origin-pending"><strong>{material} · 领料来源待核</strong>
      {origin?.status === "pending" && origin.reason ? origin.reason : "需补齐进口批次、双端流水及对应版本的来源凭据。"}</p>;
  }
  return <details className="os-origin-record">
    <summary><strong>{material} · {origin.lotCode}</strong><span>来源已核对</span></summary>
    <dl>
      <div><dt>进口采购单</dt><dd>{origin.procurementNo}</dd></div>
      <div><dt>来源进口批次</dt><dd>{origin.importBatchNo}</dd></div>
      <div><dt>进口入库流水</dt><dd>{origin.receiptMovementNo}<small>本批入库 {formatQuantity(origin.receiptQuantity)} {origin.unit}</small></dd></div>
      <div><dt>委外发料流水</dt><dd>{origin.issueMovementNo}<small>本次发料 {formatQuantity(origin.issueQuantity)} {origin.unit}</small></dd></div>
      <div className="os-origin-proof"><dt>来源凭据</dt><dd>{origin.evidence.name} · {origin.evidence.version}</dd></div>
    </dl>
  </details>;
}

function IssueItemsSection({ items, onCreate, onDelete, onEdit }) {
  return (
    <section className="module-surface">
      <div className="subsection-header">
        <h3>外发料件</h3>
        <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={onCreate} type="button">新增外发料件</WriteActionButton>
      </div>
      <div className="field-help">{outsourcingLockHelpText} 外发料件已生成流水后，料件、数量、单位和库存地点不可修改。</div>
      <BusinessRecordList label="外发料件明细" className="mini-table-wrap">
        <table className="data-table compact-table">
          <thead>
            <tr><th>料件</th><th>外发数量</th><th>单位</th><th>库存地点</th><th>流水状态</th><th>关联库存流水</th><th>备注</th><th>操作</th></tr>
          </thead>
          <tbody>
            {items.length ? items.map((item) => (
              <tr key={item.id}>
                <td>{getMaterialLabel(item.material)}</td>
                <td>{formatQuantity(item.issueQuantity)}</td>
                <td>{item.unit}</td>
                <td>{display(item.stockLocation)}</td>
                <td><span className={item.inventoryMovementId ? "status-badge" : "status-badge warning"}>{getInventoryLockLabel(item)}</span></td>
                <td>{item.inventoryMovement?.movementNo || "未生成"}</td>
                <td>{display(item.remark)}</td>
                <td>
                  <div className="action-row">
                    <WriteActionButton permission="action.common.edit" className="ghost-button compact" onClick={() => onEdit(item)} type="button">编辑</WriteActionButton>
                    <WriteActionButton permission="action.common.disable"
                      className="danger-button compact"
                      disabled={!canDeleteIssueItem(item)}
                      onClick={() => onDelete(item)}
                      title={!canDeleteIssueItem(item) ? "已生成库存流水，不能删除" : ""}
                      type="button"
                    >
                      停用
                    </WriteActionButton>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan="8">暂无外发料件明细</td></tr>
            )}
          </tbody>
        </table>
      </BusinessRecordList>
      {items.length > 0 && <section className="os-origin"><h4>领料来源</h4>
        {items.map((item) => <IssueOrigin key={item.id} item={item} />)}
      </section>}
    </section>
  );
}

function ReturnItemsSection({ items, onCreate, onDelete, onEdit }) {
  return (
    <section className="module-surface">
      <div className="subsection-header">
        <h3>返还物料</h3>
        <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={onCreate} type="button">新增返还物料</WriteActionButton>
      </div>
      <div className="field-help">返还登记通过新增或编辑返还物料明细完成；确认返还入库时才生成库存流水。{outsourcingLockHelpText} 返还物料已生成流水后，返还物料、返还数量、单位、返还日期和入库地点不可修改。</div>
      <BusinessRecordList label="返还物料明细" className="mini-table-wrap">
        <table className="data-table compact-table">
          <thead>
            <tr><th>返还物料</th><th>返还数量</th><th>损耗</th><th>差异</th><th>单位</th><th>返还日期</th><th>入库地点</th><th>流水状态</th><th>关联流水</th><th>操作</th></tr>
          </thead>
          <tbody>
            {items.length ? items.map((item) => (
              <tr key={item.id}>
                <td>{getProductItemLabel(item.productItem)}</td>
                <td>{formatQuantity(item.returnQuantity)}</td>
                <td>{formatQuantity(item.confirmedLossQuantity)}</td>
                <td>{formatQuantity(item.pendingDifferenceQuantity)}</td>
                <td>{item.unit}</td>
                <td>{formatDate(item.returnDate)}</td>
                <td>{display(item.inboundLocation)}</td>
                <td><span className={item.inventoryMovementId ? "status-badge" : "status-badge warning"}>{getInventoryLockLabel(item)}</span></td>
                <td>{item.inventoryMovement?.movementNo || "未生成"}</td>
                <td>
                  <div className="action-row">
                    <WriteActionButton permission="action.common.edit" className="ghost-button compact" onClick={() => onEdit(item)} type="button">编辑</WriteActionButton>
                    <WriteActionButton permission="action.common.disable"
                      className="danger-button compact"
                      disabled={!canDeleteReturnItem(item)}
                      onClick={() => onDelete(item)}
                      title={!canDeleteReturnItem(item) ? "已生成库存流水，不能删除" : ""}
                      type="button"
                    >
                      停用
                    </WriteActionButton>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan="10">暂无返还物料明细</td></tr>
            )}
          </tbody>
        </table>
      </BusinessRecordList>
    </section>
  );
}

function InventoryMovementsSection({ order }) {
  const rows = collectOutsourcingInventoryMovements(order);
  return (
    <section className="module-surface">
      <div className="subsection-header">
        <h3>库存流水</h3>
        <span className="record-count">共 {rows.length} 条</span>
      </div>
      <div className="field-help">{outsourcingInventoryHelpText}</div>
      <BusinessRecordList label="外发库存流水" className="mini-table-wrap">
        <table className="data-table compact-table">
          <thead>
            <tr><th>流水号</th><th>来源明细</th><th>动作类型</th><th>方向</th><th>物料</th><th>数量</th><th>单位</th><th>库存地点</th><th>状态</th><th>动作时间</th></tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((row) => (
              <tr key={row.id}>
                <td>{row.movementNo}</td>
                <td>{row.sourceItemType}</td>
                <td><span className={getStatusClass(row.movementType)}>{row.movementType}</span></td>
                <td><span className={getStatusClass(row.direction)}>{row.direction}</span></td>
                <td>{row.itemName}</td>
                <td>{formatQuantity(row.quantity)}</td>
                <td>{row.unit}</td>
                <td>{display(row.stockLocation)}</td>
                <td><span className={getStatusClass(row.status)}>{row.status}</span></td>
                <td>{formatDateTime(row.movementAt)}</td>
              </tr>
            )) : (
              <tr><td colSpan="10">{outsourcingInventoryEmptyText}</td></tr>
            )}
          </tbody>
        </table>
      </BusinessRecordList>
    </section>
  );
}

function LossSection({ order }) {
  return (
    <section className="module-surface">
      <div className="subsection-header">
        <h3>损耗/差异</h3>
      </div>
      <div className="detail-grid compact-detail-grid">
        {(order?.returnItems || []).map(item => (
          <div key={item.id}><span>{getProductItemLabel(item.productItem)}</span>
            <strong>确认损耗 {formatQuantity(item.confirmedLossQuantity)} {item.unit}</strong>
            <small>待核差异 {formatQuantity(item.pendingDifferenceQuantity)} {item.unit}</small>
          </div>
        ))}
        <div><span>工艺确认人</span><strong>{display(order?.processConfirmedBy?.name)}</strong></div>
        <div><span>关务确认人</span><strong>{display(order?.customsConfirmedBy?.name)}</strong></div>
        <div><span>工艺确认时间</span><strong>{formatDateTime(order?.processConfirmedAt)}</strong></div>
        <div><span>关务确认时间</span><strong>{formatDateTime(order?.customsConfirmedAt)}</strong></div>
      </div>
      <div className="detail-note">
        <span>边界提示</span>
        <p>{outsourcingActionHelpText.confirmLoss} 如需风险跟进，请在风险事项中人工登记。</p>
      </div>
    </section>
  );
}

function OutsourcingOperationGuide() {
  return (
    <section className="module-surface">
      <div className="subsection-header">
        <h3>库存联动操作</h3>
      </div>
      <div className="field-help">
        {outsourcingActionHelpText.confirmIssue} {outsourcingActionHelpText.confirmReturn} {outsourcingActionHelpText.confirmLoss} {outsourcingActionHelpText.abnormalClose}
      </div>
    </section>
  );
}

const optionSources = {
  manuals: { label: "手册", path: "/manuals?page=1&pageSize=100" },
  materials: { label: "料件", path: "/materials?page=1&pageSize=100" },
  productItems: { label: "成品", path: "/product-items?page=1&pageSize=100" },
  routeTemplates: { label: "加工路径", path: "/route-templates?page=1&pageSize=100" },
  statusOptions: "外发加工单状态",
  filingStatusOptions: "外发备案状态",
  processStatusOptions: "工艺确认状态",
  customsStatusOptions: "关务确认状态",
};

export default function OutsourcingManagementPage({ initialOrderId = "" }) {
  const { options, optionError, reloadOptions } = useLedgerOptions(optionSources);
  const { manuals, materials, productItems, routeTemplates, statusOptions, filingStatusOptions, processStatusOptions, customsStatusOptions } = options;
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    outsourcingCompanyName: "",
    outsourcingFilingStatus: "",
    status: "",
    processConfirmStatus: "",
    customsConfirmStatus: "",
    issueDateFrom: "",
    issueDateTo: "",
    expectedReturnDateFrom: "",
    expectedReturnDateTo: "",
  });
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("issue");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);


  async function loadOrders(targetPage = page) {
    setLoading(true);
    setError("");
    try {
      if (initialOrderId) {
        const order = await loadDetail({ id: initialOrderId }, true);
        if (order !== undefined) {
          setOrders(order ? [order] : []);
          setTotal(order ? 1 : 0);
        }
        return;
      }
      const data = await apiRequest(`/p1/outsourcing-orders${buildQueryString({ page: targetPage, pageSize: PAGE_SIZE, ...filters })}`);
      setOrders(data.items || []);
      mergeContextUsers((data.items || []).flatMap((item) => [item.issueConfirmedBy, item.returnConfirmedBy, item.processConfirmedBy, item.customsConfirmedBy]));
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError.message || "外发加工单列表加载失败");
    } finally {
      setLoading(false);
    }
  }


  async function loadDetail(order, focus = false) {
    if (focus) setDetailOpen(true);
    if (!order) return;
    const request = ++detailRequest.current;
    setSelected(order);
    setDetail(null);
    setDetailLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/p1/outsourcing-orders/${encodeURIComponent(order.id)}`);
      if (request !== detailRequest.current) return;
      setDetail(data);
      mergeContextUsers(data.issueConfirmedBy, data.returnConfirmedBy, data.processConfirmedBy, data.customsConfirmedBy);
      return data;
    } catch (loadError) {
      if (request !== detailRequest.current) return;
      setSelected(null);
      setDetail(null);
      setError(loadError.message || "外发加工单详情加载失败");
      return null;
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  async function refreshAfterChange(successMessage, nextOrderId = selected?.id) {
    setMessage(successMessage);
    await loadOrders(page);
    if (!initialOrderId && nextOrderId) {
      await loadDetail({ id: nextOrderId });
    }
  }


  useEffect(() => {
    loadOrders(page);
  }, [
    page,
    filters.manualId,
    filters.outsourcingFilingStatus,
    filters.status,
    filters.processConfirmStatus,
    filters.customsConfirmStatus,
    filters.issueDateFrom,
    filters.issueDateTo,
    filters.expectedReturnDateFrom,
    filters.expectedReturnDateTo,
  ]);

  const orderFormNo = useMemo(() => generateNextOutsourcingNo(orders), [orders]);

  function setFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function clearNotices() {
    setError("");
    setMessage("");
    setFormErrors([]);
  }

  function openOrderModal(order) {
    clearNotices();
    setModal({
      type: "order",
      mode: order ? "edit" : "create",
      item: order,
      form: order ? outsourcingOrderToForm(order) : createEmptyOutsourcingOrderForm(),
    });
  }

  async function openCopyOrderModal(order = detail) {
    if (!order?.id) return;
    if (!window.confirm(buildTemplateConfirmText("outsourcing"))) return;
    clearNotices();
    try {
      const source = order.issueItems || order.returnItems ? order : await apiRequest(`/p1/outsourcing-orders/${encodeURIComponent(order.id)}`);
      const draft = copyOutsourcingOrderAsDraft(source);
      setModal({
        type: "order",
        mode: "create",
        item: null,
        form: draft.order,
        copyItems: {
          issueItems: draft.issueItems,
          returnItems: draft.returnItems,
        },
        templateNotice: TEMPLATE_DRAFT_NOTICE,
        draftMessage: buildTemplateDraftMessage("outsourcing"),
      });
    } catch (copyError) {
      setError(copyError.message || "复制外发加工单失败");
    }
  }

  function openIssueModal(item) {
    if (!detail) return;
    clearNotices();
    setModal({
      type: "issue",
      mode: item ? "edit" : "create",
      item,
      form: item ? issueItemToForm(item) : createEmptyIssueItemForm(),
    });
  }

  function openReturnModal(item) {
    if (!detail) return;
    clearNotices();
    setModal({
      type: "return",
      mode: item ? "edit" : "create",
      item,
      form: item ? returnItemToForm(item) : createEmptyReturnItemForm(),
    });
  }

  async function openActionModal(type, order = detail) {
    const targetOrder = order?.issueItems || order?.returnItems ? order : await apiRequest(`/p1/outsourcing-orders/${encodeURIComponent(order.id)}`);
    clearNotices();
    setSelected(targetOrder);
    setDetail(targetOrder);
    void ensureUserOptions({
      allowed: true,
      preservedUsers: [targetOrder.issueConfirmedBy, targetOrder.returnConfirmedBy, targetOrder.processConfirmedBy, targetOrder.customsConfirmedBy],
    });
    const formByType = {
      confirmIssue: createConfirmIssueForm(targetOrder),
      confirmReturn: createConfirmReturnForm(targetOrder),
      confirmLoss: createConfirmLossForm(targetOrder),
      abnormalClose: createAbnormalCloseForm(),
    };
    setModal({ type, item: targetOrder, form: formByType[type] });
  }

  async function handleSubmitOrder(event) {
    event.preventDefault();
    const errors = validateOutsourcingOrderForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;
    setSubmitting(true);
    try {
      const payload = mapOutsourcingOrderFormToPayload(modal.form);
      const data = await apiRequest(modal.mode === "edit" ? `/p1/outsourcing-orders/${modal.item.id}` : "/p1/outsourcing-orders", {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: payload,
      });
      if (modal.mode === "create" && modal.copyItems) {
        for (const item of modal.copyItems.issueItems || []) {
          await apiRequest(`/p1/outsourcing-orders/${data.id}/issue-items`, {
            method: "POST",
            body: mapIssueItemFormToPayload(item, false),
          });
        }
        for (const item of modal.copyItems.returnItems || []) {
          await apiRequest(`/p1/outsourcing-orders/${data.id}/return-items`, {
            method: "POST",
            body: mapReturnItemFormToPayload(item, false),
          });
        }
      }
      setModal(null);
      await refreshAfterChange(modal.draftMessage || (modal.mode === "edit" ? "外发加工单已保存" : "外发加工单已新增"), data.id);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存失败"]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitIssue(event) {
    event.preventDefault();
    const locked = Boolean(modal.item?.inventoryMovementId);
    const errors = validateIssueItemForm(modal.form, locked);
    setFormErrors(errors);
    if (errors.length || !detail) return;
    setSubmitting(true);
    try {
      await apiRequest(
        modal.mode === "edit"
          ? `/p1/outsourcing-issue-items/${modal.item.id}`
          : `/p1/outsourcing-orders/${detail.id}/issue-items`,
        {
          method: modal.mode === "edit" ? "PATCH" : "POST",
          body: mapIssueItemFormToPayload(modal.form, locked),
        },
      );
      setModal(null);
      await refreshAfterChange(modal.mode === "edit" ? "外发料件明细已保存" : "外发料件明细已新增", detail.id);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存失败"]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitReturn(event) {
    event.preventDefault();
    const locked = Boolean(modal.item?.inventoryMovementId);
    const errors = validateReturnItemForm(modal.form, locked);
    setFormErrors(errors);
    if (errors.length || !detail) return;
    setSubmitting(true);
    try {
      await apiRequest(
        modal.mode === "edit"
          ? `/p1/outsourcing-return-items/${modal.item.id}`
          : `/p1/outsourcing-orders/${detail.id}/return-items`,
        {
          method: modal.mode === "edit" ? "PATCH" : "POST",
          body: mapReturnItemFormToPayload(modal.form, locked),
        },
      );
      setModal(null);
      await refreshAfterChange(modal.mode === "edit" ? "返还物料明细已保存" : "返还物料明细已新增", detail.id);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存失败"]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitAction(event) {
    event.preventDefault();
    const validators = {
      confirmIssue: validateConfirmIssueForm,
      confirmReturn: validateConfirmReturnForm,
      confirmLoss: validateConfirmLossForm,
      abnormalClose: validateAbnormalCloseForm,
    };
    const mappers = {
      confirmIssue: mapConfirmIssueFormToPayload,
      confirmReturn: mapConfirmReturnFormToPayload,
      confirmLoss: mapConfirmLossFormToPayload,
      abnormalClose: mapAbnormalCloseFormToPayload,
    };
    const paths = {
      confirmIssue: "confirm-issue",
      confirmReturn: "confirm-return",
      confirmLoss: "confirm-loss",
      abnormalClose: "abnormal-close",
    };
    const successMessages = {
      confirmIssue: "已确认外发出库，库存流水和手册余额已刷新",
      confirmReturn: "已确认返还入库，库存流水和手册余额已刷新",
      confirmLoss: "损耗/差异已确认",
      abnormalClose: "外发加工单已异常关闭",
    };
    const errors = validators[modal.type](modal.form, {
      issueItemCount: modal.item?.issueItems?.length ?? 0,
      returnItemCount: modal.item?.returnItems?.length ?? 0,
    });
    setFormErrors(errors);
    if (errors.length) return;
    setSubmitting(true);
    try {
      const data = await apiRequest(`/p1/outsourcing-orders/${modal.item.id}/${paths[modal.type]}`, {
        method: "POST",
        body: mappers[modal.type](modal.form),
      });
      setModal(null);
      const nextId = data.outsourcingOrder?.id || data.id || modal.item.id;
      await refreshAfterChange(successMessages[modal.type], nextId);
      setActiveTab(modal.type === "confirmIssue" || modal.type === "confirmReturn" ? "movements" : activeTab);
    } catch (submitError) {
      setFormErrors([submitError.message || "操作失败"]);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteOrder(order) {
    if (!window.confirm(`确认停用外发加工单 ${order.outsourcingNo} 吗？${getActionConfirmText("disableRecord")}`)) return;
    clearNotices();
    try {
      await apiRequest(`/p1/outsourcing-orders/${order.id}`, { method: "DELETE" });
      if (selected?.id === order.id) {
        setSelected(null);
        setDetail(null);
      }
      await loadOrders(page);
      setMessage("外发加工单已停用");
    } catch (deleteError) {
      setError(deleteError.message || "停用失败");
    }
  }

  async function handleDeleteIssue(item) {
    if (!canDeleteIssueItem(item)) return;
    if (!window.confirm("确认停用该外发料件明细吗？")) return;
    try {
      await apiRequest(`/p1/outsourcing-issue-items/${item.id}`, { method: "DELETE" });
      await refreshAfterChange("外发料件明细已停用", detail.id);
    } catch (deleteError) {
      setError(deleteError.message || "停用失败");
    }
  }

  async function handleDeleteReturn(item) {
    if (!canDeleteReturnItem(item)) return;
    if (!window.confirm("确认停用该返还物料明细吗？")) return;
    try {
      await apiRequest(`/p1/outsourcing-return-items/${item.id}`, { method: "DELETE" });
      await refreshAfterChange("返还物料明细已停用", detail.id);
    } catch (deleteError) {
      setError(deleteError.message || "停用失败");
    }
  }

  function handleSearch(event) {
    event.preventDefault();
    setPage(1);
    loadOrders(1);
  }

  return (
    <div className="customer-page os-ledger">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P1 保税闭环管理</p>
          <h2>外发加工</h2>
        </div>
        <WriteActionButton permission="action.common.create" className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openOrderModal()} type="button">
          新增外发单
        </WriteActionButton>
      </div>

      <PageGuide {...pageGuide} limitationLabel="P1 当前暂不支持" />
      <StatusText error={error} message={message} />
      <LedgerOptionsNotice error={optionError} onRetry={reloadOptions} />

      {initialOrderId ? <div className="section-title-row">
        <strong>当前关联委外单{detail?.outsourcingNo ? ` · ${detail.outsourcingNo}` : ""}</strong>
        <a className="ghost-button compact" href="#/p1-outsourcing-orders">查看全部委外单</a>
      </div> : <section className="filter-panel">
        <form className="filter-form" onSubmit={handleSearch}>
          <label>
            关键词
            <input
              placeholder="单号、外发单位、备注"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            所属手册
            <ManualSelect manuals={manuals} value={filters.manualId} onChange={(value) => setFilter("manualId", value)} placeholder="全部手册" />
          </label>
          <label>
            外发单位
            <input
              placeholder="例如 委外工厂"
              value={filters.outsourcingCompanyName}
              onChange={(event) => setFilters({ ...filters, outsourcingCompanyName: event.target.value })}
            />
          </label>
          <label>
            备案状态
            <select value={filters.outsourcingFilingStatus} onChange={(event) => setFilter("outsourcingFilingStatus", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={filingStatusOptions} />
            </select>
          </label>
          <label>
            外发状态
            <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            工艺确认
            <select value={filters.processConfirmStatus} onChange={(event) => setFilter("processConfirmStatus", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={processStatusOptions} />
            </select>
          </label>
          <label>
            关务确认
            <select value={filters.customsConfirmStatus} onChange={(event) => setFilter("customsConfirmStatus", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={customsStatusOptions} />
            </select>
          </label>
          <label>
            外发日期起
            <input type="date" value={filters.issueDateFrom} onChange={(event) => setFilter("issueDateFrom", event.target.value)} />
          </label>
          <label>
            外发日期止
            <input type="date" value={filters.issueDateTo} onChange={(event) => setFilter("issueDateTo", event.target.value)} />
          </label>
          <label>
            预计返还起
            <input
              type="date"
              value={filters.expectedReturnDateFrom}
              onChange={(event) => setFilter("expectedReturnDateFrom", event.target.value)}
            />
          </label>
          <label>
            预计返还止
            <input
              type="date"
              value={filters.expectedReturnDateTo}
              onChange={(event) => setFilter("expectedReturnDateTo", event.target.value)}
            />
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">搜索</button>
        </form>
      </section>}

      <section>
        <div className="list-panel">
          <div className="subsection-header">
            <h3 >外发加工单列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <OrderTable
            items={orders}
            loading={loading}
            onCopy={openCopyOrderModal}
            onDelete={handleDeleteOrder}
            onEdit={openOrderModal}
            onSelect={order => loadDetail(order, true)}
            selectedId={selected?.id}
          />
          <div className="pagination-bar">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">上一页</button>
            <span>第 {page} / {totalPages} 页</span>
            <button className="ghost-button compact" disabled={page >= totalPages} onClick={() => setPage(page + 1)} type="button">下一页</button>
          </div>
        </div>

        <RecordDialog open={detailOpen} title="外发加工单详情" onClose={() => setDetailOpen(false)}>
        <section className="detail-panel" aria-busy={detailLoading}>
          <div className="subsection-header">
            <h3>{detail?.outsourcingNo || selected?.outsourcingNo}</h3>
            {detail ? (
              <div className="action-row">
                <button className="ghost-button compact" onClick={() => setDetailOpen(false)} type="button">回到列表</button>
                <WriteActionButton permission="action.outsourcing.confirmIssue" className={`ghost-button compact ${getActionButtonClassName("confirmOutsourcingIssue")}`} onClick={() => openActionModal("confirmIssue", detail)} type="button">确认外发出库并生成库存流水</WriteActionButton>
                <WriteActionButton permission="action.outsourcing.confirmReturn" className={`ghost-button compact ${getActionButtonClassName("confirmOutsourcingReturn")}`} onClick={() => openActionModal("confirmReturn", detail)} type="button">确认返还入库并生成库存流水</WriteActionButton>
                <WriteActionButton permission="action.outsourcing.confirmLoss" className={`ghost-button compact ${getActionButtonClassName("confirmOutsourcingLoss")}`} onClick={() => openActionModal("confirmLoss", detail)} type="button">确认损耗/差异</WriteActionButton>
                <WriteActionButton permission="action.common.copyDraft" className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => openCopyOrderModal(detail)} type="button">复制为新外发单</WriteActionButton>
                <WriteActionButton permission="action.outsourcing.abnormalClose" className={`ghost-button compact ${getActionButtonClassName("abnormalClose")}`} onClick={() => openActionModal("abnormalClose", detail)} type="button">异常关闭</WriteActionButton>
              </div>
            ) : null}
          </div>
          {detailLoading && selected?.id !== detail?.id ? <div className="empty-state">详情加载中...</div> : <DetailGrid order={detail} productItems={productItems} onChange={refreshAfterChange} />}
          {detail ? (
            <>
              <OutsourcingOperationGuide />
              <div className="route-tabs outsourcing-tabs" role="tablist" aria-label="外发详情分区">
                {[
                  ["issue", "外发料件"],
                  ["return", "返还物料"],
                  ["movements", "库存流水"],
                  ["loss", "损耗/差异"],
                ].map(([key, label]) => (
                  <button
                    className={activeTab === key ? "route-tab active" : "route-tab"}
                    key={key}
                    onClick={() => setActiveTab(key)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {activeTab === "issue" ? (
                <IssueItemsSection items={detail.issueItems || []} onCreate={() => openIssueModal()} onDelete={handleDeleteIssue} onEdit={openIssueModal} />
              ) : null}
              {activeTab === "return" ? (
                <ReturnItemsSection items={detail.returnItems || []} onCreate={() => openReturnModal()} onDelete={handleDeleteReturn} onEdit={openReturnModal} />
              ) : null}
              {activeTab === "movements" ? <InventoryMovementsSection order={detail} /> : null}
              {activeTab === "loss" ? <LossSection order={detail} /> : null}
            </>
          ) : null}
        </section>
        </RecordDialog>
      </section>

      <section className="module-surface">
        <div className="subsection-header">
          <h3>风险与边界提示</h3>
        </div>
        <div className="field-help">
          当前页面不处理加工费结算，不代表已完成海关外发加工申报；确认损耗/差异不自动生成库存流水，不自动生成风险事项；生产投入产出、出口批次和业务异常提醒已在独立页面开放。
        </div>
      </section>

      {modal?.type === "order" ? (
        <Modal title={modal.mode === "edit" ? "编辑外发加工单" : "新增外发加工单"} onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitOrder}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <OutsourcingOrderForm
              customsStatusOptions={customsStatusOptions}
              errors={formErrors}
              filingStatusOptions={filingStatusOptions}
              form={modal.form}
              manuals={manuals}
              onGenerateNo={() => setModal({ ...modal, form: { ...modal.form, outsourcingNo: orderFormNo } })}
              processStatusOptions={processStatusOptions}
              routeTemplates={routeTemplates}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={statusOptions}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" disabled={submitting} type="submit">{submitting ? "保存中" : "保存"}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "issue" ? (
        <Modal title={modal.mode === "edit" ? "编辑外发料件" : "新增外发料件"} onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitIssue}>
            <IssueItemForm
              errors={formErrors}
              form={modal.form}
              item={modal.item}
              materials={materials}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" disabled={submitting} type="submit">{submitting ? "保存中" : "保存"}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "return" ? (
        <Modal title={modal.mode === "edit" ? "编辑返还物料" : "新增返还物料"} onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitReturn}>
            <ReturnItemForm
              errors={formErrors}
              form={modal.form}
              item={modal.item}
              productItems={productItems}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" disabled={submitting} type="submit">{submitting ? "保存中" : "保存"}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "confirmIssue" ? (
        <Modal title="确认外发出库" onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitAction}>
            <div className="action-warning-box action-inventory-warning">
              本操作会生成外发出库 / 减少库存流水，并重算手册余额。提交前请确认外发日期、出库地点和业务事实无误。
            </div>
            <ConfirmIssueForm errors={formErrors} form={modal.form} setForm={(form) => setModal({ ...modal, form })} users={users} />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmOutsourcingIssue")}`} disabled={submitting} type="submit">
                {submitting ? "确认中" : "确认外发出库并生成库存流水"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "confirmReturn" ? (
        <Modal title="确认返还入库" onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitAction}>
            <div className="action-warning-box action-inventory-warning">
              本操作会生成外发返还入库 / 增加库存流水，并重算手册余额。提交前请确认返还日期、入库地点和业务事实无误。
            </div>
            <ConfirmReturnForm errors={formErrors} form={modal.form} setForm={(form) => setModal({ ...modal, form })} users={users} />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmOutsourcingReturn")}`} disabled={submitting} type="submit">
                {submitting ? "确认中" : "确认返还入库并生成库存流水"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "confirmLoss" ? (
        <Modal title="确认损耗/差异" onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitAction}>
            <div className="action-warning-box action-boundary-note">{getActionConfirmText("confirmOutsourcingLoss")}</div>
            <ConfirmLossForm
              customsStatusOptions={customsStatusOptions}
              errors={formErrors}
              form={modal.form}
              processStatusOptions={processStatusOptions}
              returnItems={detail?.returnItems || []}
              setForm={(form) => setModal({ ...modal, form })}
              users={users}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmOutsourcingLoss")}`} disabled={submitting} type="submit">{submitting ? "确认中" : "确认损耗/差异（不生成库存流水）"}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "abnormalClose" ? (
        <Modal title="异常关闭外发单" onClose={() => !submitting && setModal(null)}>
          <form className="modal-form" onSubmit={handleSubmitAction}>
            <div className="action-warning-box action-danger-warning">{getActionConfirmText("abnormalClose")}</div>
            <AbnormalCloseForm errors={formErrors} form={modal.form} setForm={(form) => setModal({ ...modal, form })} />
            <div className="modal-actions">
              <button className="ghost-button" disabled={submitting} onClick={() => setModal(null)} type="button">取消</button>
              <button className={`primary-button danger ${getActionButtonClassName("abnormalClose")}`} disabled={submitting} type="submit">{submitting ? "关闭中" : "异常关闭"}</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
