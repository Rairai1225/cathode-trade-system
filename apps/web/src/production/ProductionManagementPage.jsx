import RecordDialog from "../components/RecordDialog.jsx";
import { LedgerOptionsNotice, useLedgerOptions } from "../options/useLedgerOptions";
import "./production-detail.css";
import { usePermissions } from "../permissions/PermissionContext";
import WriteActionButton from "../permissions/WriteActionButton";
import { useEffect, useMemo, useRef, useState } from "react";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyProductionRecordAsDraft,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  canDeleteInputItem,
  canDeleteOutputItem,
  canEditInputItemKeyFields,
  canEditOutputItemKeyFields,
  collectProductionInventoryMovements,
  createAbnormalCloseForm,
  createConfirmCustomsForm,
  createConfirmLossForm,
  createConfirmProcessForm,
  createEmptyInputItemForm,
  createEmptyOutputItemForm,
  createEmptyProductionRecordForm,
  formatDate,
  formatDateTime,
  formatQuantity,
  generateNextProductionNo,
  getConsumptionLabel,
  getInventoryLockLabel,
  getManualLabel,
  getMaterialLabel,
  getProductItemLabel,
  getRouteTemplateLabel,
  getStatusClass,
  inputItemToForm,
  mapAbnormalCloseFormToPayload,
  mapConfirmCustomsFormToPayload,
  mapConfirmLossFormToPayload,
  mapConfirmProcessFormToPayload,
  mapInputItemFormToPayload,
  mapOutputItemFormToPayload,
  mapProductionRecordFormToPayload,
  outputItemToForm,
  productionActionHelpText,
  productionActionSuccessText,
  productionBoundaryText,
  productionCustomsRiskText,
  productionInventoryEmptyText,
  productionInventoryHelpText,
  productionLockHelpText,
  productionOperationGuideText,
  productionRecordToForm,
  validateAbnormalCloseForm,
  validateConfirmCustomsForm,
  validateConfirmLossForm,
  validateConfirmProcessForm,
  validateInputItemForm,
  validateOutputItemForm,
  validateProductionRecordForm,
} from "./production-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function recordHasInventoryMovement(record) {
  return [...(record?.inputItems || []), ...(record?.outputItems || [])].some((item) => item.inventoryMovementId);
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

function ManualSelect({ disabled = false, manuals, value, onChange, placeholder = "请选择手册" }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {manuals.map((manual) => (
        <option key={manual.id} value={manual.id}>
          {getManualLabel(manual)}
        </option>
      ))}
    </select>
  );
}

function RouteTemplateSelect({ disabled = false, routeTemplates, value, onChange }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">不关联加工路径</option>
      {routeTemplates.map((routeTemplate) => (
        <option key={routeTemplate.id} value={routeTemplate.id}>
          {getRouteTemplateLabel(routeTemplate)}
        </option>
      ))}
    </select>
  );
}

function ConsumptionSelect({ consumptions, disabled = false, value, onChange }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">不关联单耗版本</option>
      {consumptions.map((consumption) => (
        <option key={consumption.id} value={consumption.id}>
          {getConsumptionLabel(consumption)}
        </option>
      ))}
    </select>
  );
}

function MaterialSelect({ disabled = false, materials, value, onChange }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">请选择料件</option>
      {materials.map((material) => (
        <option key={material.id} value={material.id}>
          {getMaterialLabel(material)}
        </option>
      ))}
    </select>
  );
}

function ProductItemSelect({ disabled = false, productItems, value, onChange, placeholder = "请选择成品/中间品" }) {
  return (
    <select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {productItems.map((productItem) => (
        <option key={productItem.id} value={productItem.id}>
          {getProductItemLabel(productItem)}
        </option>
      ))}
    </select>
  );
}

function quantityLabel(value, unit) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) return "—";
  return `${formatQuantity(value)} ${unit || "单位待核"}`;
}

function summaryQuantity(items, value) {
  if (!items.length) return "—";
  const units = new Set(items.map(item => item.unit));
  if (units.size > 1) return "多种单位，见明细";
  return quantityLabel(value, items[0].unit);
}

function DetailSections({ sections }) {
  const [active, setActive] = useState(0);
  function handleKey(event, index) {
    const last = sections.length - 1;
    const next = { ArrowLeft: index ? index - 1 : last, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last }[event.key];
    if (next == null) return;
    event.preventDefault();
    setActive(next);
    event.currentTarget.parentElement.children[next].focus();
  }
  return (
    <>
      <div className="production-tabs" role="tablist" aria-label="生产记录详情分区">
        {sections.map(({ id, label }, index) => (
          <button key={id} type="button" role="tab" id={`production-tab-${id}`}
            aria-controls={`production-panel-${id}`} aria-selected={active === index}
            tabIndex={active === index ? 0 : -1} onClick={() => setActive(index)}
            onKeyDown={event => handleKey(event, index)}>
            {label}
          </button>
        ))}
      </div>
      {sections.map(({ id, content }, index) => (
        <div key={id} className="production-tab-panel" role="tabpanel" id={`production-panel-${id}`}
          aria-labelledby={`production-tab-${id}`} tabIndex={0} hidden={active !== index}>
          {active === index && content}
        </div>
      ))}
    </>
  );
}

function ProductionRecordForm({
  consumptions,
  customsStatusOptions,
  errors,
  form,
  locked = false,
  manuals,
  onGenerateNo,
  processStatusOptions,
  productionStageOptions,
  routeTemplates,
  setForm,
  statusOptions,
}) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        生产记录号
        <div className="inline-input-action">
          <input
            disabled={locked}
            placeholder="例如 PROD-202606-001"
            value={form.productionNo}
            onChange={(event) => update("productionNo", event.target.value)}
          />
          <button className="ghost-button compact" disabled={locked} onClick={onGenerateNo} type="button">
            自动生成
          </button>
        </div>
      </label>
      <label>
        所属手册
        <ManualSelect disabled={locked} manuals={manuals} value={form.manualId} onChange={(value) => update("manualId", value)} />
      </label>
      <label>
        加工路径
        <RouteTemplateSelect
          disabled={locked}
          routeTemplates={routeTemplates}
          value={form.routeTemplateId}
          onChange={(value) => update("routeTemplateId", value)}
        />
      </label>
      <label>
        单耗版本
        <ConsumptionSelect disabled={locked} consumptions={consumptions} value={form.consumptionId} onChange={(value) => update("consumptionId", value)} />
      </label>
      <label>
        生产阶段
        <select disabled={locked} value={form.productionStage} onChange={(event) => update("productionStage", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={productionStageOptions} />
        </select>
      </label>
      <label>
        生产日期
        <input disabled={locked} type="date" value={form.productionDate} onChange={(event) => update("productionDate", event.target.value)} />
      </label>
      <label>
        生产批次号
        <input disabled={locked} value={form.productionBatchNo} onChange={(event) => update("productionBatchNo", event.target.value)} />
      </label>
      <label>
        生产状态
        <select disabled={locked} value={form.status} onChange={(event) => update("status", event.target.value)}>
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
        损耗原因
        <textarea value={form.lossReason} onChange={(event) => update("lossReason", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      <div className="field-help wide-field">{productionBoundaryText}</div>
      {locked ? <div className="field-help wide-field">该生产记录已生成库存流水，手册、阶段、日期、单耗和状态等关键字段不可修改。</div> : null}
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

function InputItemForm({ errors, form, inputKindOptions = [], item, materials, productItems, setForm }) {
  const locked = Boolean(item?.inventoryMovementId);
  const canEditKeys = canEditInputItemKeyFields(item);
  const selectedMaterial = materials.find((material) => material.id === form.materialId);
  const selectedProduct = productItems.find((product) => product.id === form.productItemId);

  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "itemKind" && value === "material") nextForm.productItemId = "";
    if (field === "itemKind" && value === "product_item") nextForm.materialId = "";
    if (field === "materialId") {
      const material = materials.find((candidate) => candidate.id === value);
      if (material?.unit) nextForm.unit = material.unit;
      if (!nextForm.sourceStockLocation) nextForm.sourceStockLocation = "运营工厂保税仓";
    }
    if (field === "productItemId") {
      const product = productItems.find((candidate) => candidate.id === value);
      if (product?.unit) nextForm.unit = product.unit;
      if (!nextForm.sourceStockLocation) nextForm.sourceStockLocation = "运营工厂中间品仓";
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      <label>
        投入物料类型
        <select disabled={!canEditKeys} value={form.itemKind} onChange={(event) => update("itemKind", event.target.value)}>
          {inputKindOptions.length ? (
            <OptionList options={inputKindOptions} />
          ) : (
            <>
              <option value="material">material / 料件</option>
              <option value="product_item">product_item / 成品或中间品</option>
            </>
          )}
        </select>
      </label>
      {form.itemKind === "material" ? (
        <label>
          料件
          <MaterialSelect disabled={!canEditKeys} materials={materials} value={form.materialId} onChange={(value) => update("materialId", value)} />
        </label>
      ) : (
        <label>
          成品/中间品
          <ProductItemSelect
            disabled={!canEditKeys}
            productItems={productItems}
            value={form.productItemId}
            onChange={(value) => update("productItemId", value)}
          />
        </label>
      )}
      <label>
        投入数量
        <input disabled={!canEditKeys} type="number" min="0" step="0.000001" value={form.inputQuantity} onChange={(event) => update("inputQuantity", event.target.value)} />
      </label>
      {selectedMaterial || selectedProduct ? (
        <div className="field-help wide-field">
          已带出投入物料信息：{[
            selectedMaterial?.name || selectedProduct?.name,
            selectedMaterial?.hsCode || selectedProduct?.hsCode,
            selectedMaterial?.itemType || selectedMaterial?.materialType || selectedProduct?.itemType || selectedProduct?.productType,
          ]
            .filter(Boolean)
            .join(" / ") || "暂无扩展信息"}
        </div>
      ) : null}
      <label>
        单位
        <input disabled={!canEditKeys} value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        来源库存地点
        <input disabled={!canEditKeys} value={form.sourceStockLocation} onChange={(event) => update("sourceStockLocation", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {locked ? <div className="field-help wide-field">已生成库存流水，投入物料和数量不可修改，只允许维护备注。</div> : null}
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

function OutputItemForm({ errors, form, item, productItems, setForm }) {
  const locked = Boolean(item?.inventoryMovementId);
  const canEditKeys = canEditOutputItemKeyFields(item);
  const selectedProduct = productItems.find((product) => product.id === form.productItemId);

  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "productItemId") {
      const product = productItems.find((candidate) => candidate.id === value);
      if (product?.unit) nextForm.unit = product.unit;
      if (!nextForm.inboundLocation) nextForm.inboundLocation = "运营工厂成品仓";
      if (typeof product?.isFinalExportProduct === "boolean") nextForm.isFinalExportProduct = product.isFinalExportProduct;
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      <label>
        产出物料
        <ProductItemSelect
          disabled={!canEditKeys}
          productItems={productItems}
          value={form.productItemId}
          onChange={(value) => update("productItemId", value)}
          placeholder="请选择产出物料"
        />
      </label>
      <label>
        产出数量
        <input disabled={!canEditKeys} type="number" min="0" step="0.000001" value={form.outputQuantity} onChange={(event) => update("outputQuantity", event.target.value)} />
      </label>
      {selectedProduct ? (
        <div className="field-help wide-field">
          已带出产出物料信息：{[selectedProduct.name, selectedProduct.hsCode, selectedProduct.itemType || selectedProduct.productType]
            .filter(Boolean)
            .join(" / ") || "暂无扩展信息"}
          {selectedProduct.isFinalExportProduct && !selectedProduct.hsCode ? "。最终出口成品缺少 HS 编码，请补充后再用于出口追溯。" : ""}
        </div>
      ) : null}
      <label>
        单位
        <input disabled={!canEditKeys} value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        入库地点
        <input disabled={!canEditKeys} value={form.inboundLocation} onChange={(event) => update("inboundLocation", event.target.value)} />
      </label>
      <label className="checkbox-field">
        <input
          checked={Boolean(form.isFinalExportProduct)}
          disabled={!canEditKeys}
          type="checkbox"
          onChange={(event) => update("isFinalExportProduct", event.target.checked)}
        />
        是否最终出口成品
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {locked ? <div className="field-help wide-field">已生成库存流水，产出物料和数量不可修改，只允许维护备注。</div> : null}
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

function ProductionTable({ loading, onCopy, onDelete, onEdit, onSelect, records, selectedId }) {
  if (loading) return <div className="section-empty">正在加载生产记录...</div>;
  if (!records.length) return <div className="section-empty">暂无数据</div>;

  return (
    <ResponsiveRecordTable
      label="生产记录列表"
      columns={["生产记录号", "生产批次号", "生产阶段", "生产日期", "状态", "工艺确认", "关务确认", "操作"]}
    >
      {records.map((record) => (
        <tr role="row" className={selectedId === record.id ? "selected-row" : ""} key={record.id}>
          <RecordCell label="生产记录号">{record.productionNo}</RecordCell>
          <RecordCell label="生产批次号">{display(record.productionBatchNo)}</RecordCell>
          <RecordCell label="生产阶段">{display(record.productionStage)}</RecordCell>
          <RecordCell label="生产日期">{formatDate(record.productionDate)}</RecordCell>
          <RecordCell label="状态"><span className={getStatusClass(record.status)}>{record.status}</span></RecordCell>
          <RecordCell label="工艺确认"><span className={getStatusClass(record.processConfirmStatus)}>{record.processConfirmStatus}</span></RecordCell>
          <RecordCell label="关务确认"><span className={getStatusClass(record.customsConfirmStatus)}>{record.customsConfirmStatus}</span></RecordCell>
          <RecordCell actions>
            <div className="table-actions">
              <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(record)} type="button">
                详情
              </button>
              <WriteActionButton permission="action.common.edit" className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(record)} type="button">
                编辑
              </WriteActionButton>
              <WriteActionButton permission="action.common.copyDraft" className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(record)} type="button">
                复制
              </WriteActionButton>
              <WriteActionButton permission="action.common.disable" className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(record)} type="button">
                停用
              </WriteActionButton>
            </div>
          </RecordCell>
        </tr>
      ))}
    </ResponsiveRecordTable>
  );
}

function DetailGrid({ record }) {
  return (
    <div className="detail-grid">
      <div>
        <span>生产记录号</span>
        <strong>{record.productionNo}</strong>
      </div>
      <div>
        <span>所属手册</span>
        <strong>{getManualLabel(record.manual)}</strong>
      </div>
      <div>
        <span>加工路径</span>
        <strong>{getRouteTemplateLabel(record.routeTemplate)}</strong>
      </div>
      <div>
        <span>单耗版本</span>
        <strong>{getConsumptionLabel(record.consumption)}</strong>
      </div>
      <div>
        <span>生产阶段</span>
        <strong>{display(record.productionStage)}</strong>
      </div>
      <div>
        <span>生产日期</span>
        <strong>{formatDate(record.productionDate)}</strong>
      </div>
      <div>
        <span>生产批次号</span>
        <strong>{display(record.productionBatchNo)}</strong>
      </div>
      <div>
        <span>状态</span>
        <strong className={getStatusClass(record.status)}>{record.status}</strong>
      </div>
      <div>
        <span>备注</span>
        <strong>{display(record.remark)}</strong>
      </div>
    </div>
  );
}

function InputItemsSection({ items, onDelete, onEdit, onNew }) {
  const { canDo, canWriteBusiness } = usePermissions();
  const showActions = canWriteBusiness && (canDo("action.common.edit") || canDo("action.common.disable"));
  return (
    <section className="production-ledger" aria-label="生产投入">
      <div className="section-title-row">
        <div>
          <h3>生产投入</h3>
        </div>
        <WriteActionButton permission="action.common.create" className="secondary-button" onClick={onNew} type="button">
          新增投入
        </WriteActionButton>
      </div>
      {!items.length ? (
        <div className="section-empty">暂无生产投入明细</div>
      ) : (
        <ResponsiveRecordTable
          label="生产投入明细"
          columns={["投入物料", "类型", "数量", "来源库存地点", "库存流水", "备注", ...(showActions ? ["操作"] : [])]}
        >
          {items.map((item) => (
            <tr role="row" key={item.id}>
              <RecordCell label="投入物料">{item.itemKind === "material" ? getMaterialLabel(item.material) : getProductItemLabel(item.productItem)}</RecordCell>
              <RecordCell label="类型">{item.itemKind === "material" ? "料件" : item.itemKind === "product_item" ? "成品 / 中间品" : display(item.itemKind)}</RecordCell>
              <RecordCell label="数量">{quantityLabel(item.inputQuantity, item.unit)}</RecordCell>
              <RecordCell label="来源库存地点">{display(item.sourceStockLocation)}</RecordCell>
              <RecordCell label="库存流水"><span className={item.inventoryMovementId ? "status-badge" : "status-badge warning"}>{getInventoryLockLabel(item)}</span></RecordCell>
              <RecordCell label="备注">{display(item.remark)}</RecordCell>
              {showActions && <RecordCell actions>
                <div className="table-actions">
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable"
                    className="link-button danger"
                    disabled={!canDeleteInputItem(item)}
                    title={canDeleteInputItem(item) ? "" : "已生成库存流水，不能删除"}
                    onClick={() => onDelete(item)}
                    type="button"
                  >
                    停用
                  </WriteActionButton>
                </div>
              </RecordCell>}
            </tr>
          ))}
        </ResponsiveRecordTable>
      )}
    </section>
  );
}

function OutputItemsSection({ items, onDelete, onEdit, onNew }) {
  const { canDo, canWriteBusiness } = usePermissions();
  const showActions = canWriteBusiness && (canDo("action.common.edit") || canDo("action.common.disable"));
  return (
    <section className="production-ledger" aria-label="生产产出">
      <div className="section-title-row">
        <div>
          <h3>生产产出</h3>
        </div>
        <WriteActionButton permission="action.common.create" className="secondary-button" onClick={onNew} type="button">
          新增产出
        </WriteActionButton>
      </div>
      {!items.length ? (
        <div className="section-empty">暂无生产产出明细</div>
      ) : (
        <ResponsiveRecordTable
          label="生产产出明细"
          columns={["产出物料", "数量", "入库地点", "最终出口成品", "库存流水", "备注", ...(showActions ? ["操作"] : [])]}
        >
          {items.map((item) => (
            <tr role="row" key={item.id}>
              <RecordCell label="产出物料">{getProductItemLabel(item.productItem)}</RecordCell>
              <RecordCell label="数量">{quantityLabel(item.outputQuantity, item.unit)}</RecordCell>
              <RecordCell label="入库地点">{display(item.inboundLocation)}</RecordCell>
              <RecordCell label="最终出口成品">{item.isFinalExportProduct ? "是" : "否"}</RecordCell>
              <RecordCell label="库存流水"><span className={item.inventoryMovementId ? "status-badge" : "status-badge warning"}>{getInventoryLockLabel(item)}</span></RecordCell>
              <RecordCell label="备注">{display(item.remark)}</RecordCell>
              {showActions && <RecordCell actions>
                <div className="table-actions">
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable"
                    className="link-button danger"
                    disabled={!canDeleteOutputItem(item)}
                    title={canDeleteOutputItem(item) ? "" : "已生成库存流水，不能删除"}
                    onClick={() => onDelete(item)}
                    type="button"
                  >
                    停用
                  </WriteActionButton>
                </div>
              </RecordCell>}
            </tr>
          ))}
        </ResponsiveRecordTable>
      )}
    </section>
  );
}

function InventoryMovementsSection({ movements }) {
  return (
    <section className="production-ledger" aria-label="生产库存流水">
      <div className="production-ledger-heading">
        <h3>库存流水</h3><span>{movements.length} 笔</span>
      </div>
      {!movements.length ? <p className="section-empty">{productionInventoryEmptyText}</p> : (
        <ResponsiveRecordTable label="生产库存流水明细" columns={["流水号 / 动作时间", "物料 / 地点", "动作 / 方向", "数量", "状态"]}>
          {movements.map(movement => (
            <tr role="row" key={movement.id}>
              <RecordCell label="流水号 / 动作时间">
                <span>{display(movement.movementNo)}</span>
                <small className="production-cell-note">{formatDateTime(movement.movementAt)}</small>
              </RecordCell>
              <RecordCell label="物料 / 地点">
                <span>{display(movement.itemName)}</span>
                <small className="production-cell-note">{display(movement.stockLocation)}</small>
              </RecordCell>
              <RecordCell label="动作 / 方向">
                <span>{display(movement.movementType)}</span>
                <small className="production-cell-note">{display(movement.direction)}</small>
              </RecordCell>
              <RecordCell label="数量"><span className="production-measure">{quantityLabel(movement.quantity, movement.unit)}</span></RecordCell>
              <RecordCell label="状态"><span className={getStatusClass(movement.status)}>{display(movement.status)}</span></RecordCell>
            </tr>
          ))}
        </ResponsiveRecordTable>
      )}
      <p className="field-help">{productionInventoryHelpText}</p>
    </section>
  );
}

function ConfirmationSection({ record }) {
  return (
    <section className="production-ledger" aria-label="损耗与确认记录">
      <h3>损耗与确认</h3>
      <dl className="production-confirmations">
        <div><dt>工艺确认</dt><dd><span className={getStatusClass(record.processConfirmStatus)}>{display(record.processConfirmStatus)}</span></dd>
          <dd>{display(record.processConfirmedBy?.name)} · {formatDateTime(record.processConfirmedAt)}</dd></div>
        <div><dt>关务确认</dt><dd><span className={getStatusClass(record.customsConfirmStatus)}>{display(record.customsConfirmStatus)}</span></dd>
          <dd>{display(record.customsConfirmedBy?.name)} · {formatDateTime(record.customsConfirmedAt)}</dd></div>
        <div><dt>损耗原因</dt><dd>{display(record.lossReason)}</dd></div>
        <div><dt>记录状态</dt><dd><span className={getStatusClass(record.status)}>{display(record.status)}</span></dd></div>
      </dl>
      <p className="field-help">{productionOperationGuideText}</p>
    </section>
  );
}

const optionSources = {
  manuals: { label: "手册", path: "/manuals?page=1&pageSize=100" },
  materials: { label: "料件", path: "/materials?page=1&pageSize=100" },
  productItems: { label: "成品", path: "/product-items?page=1&pageSize=100" },
  routeTemplates: { label: "加工路径", path: "/route-templates?page=1&pageSize=100" },
  consumptions: { label: "单耗", path: "/consumptions?page=1&pageSize=100" },
  statusOptions: "生产记录状态",
  productionStageOptions: "生产阶段",
  inputKindOptions: "投入物料类型",
  processStatusOptions: "工艺确认状态",
  customsStatusOptions: "关务确认状态",
};

export default function ProductionManagementPage({ initialProductionId = "" }) {
  const detailRequest = useRef(0);
  const { options, optionError, reloadOptions } = useLedgerOptions(optionSources);
  const { manuals, materials, productItems, routeTemplates, consumptions, statusOptions, productionStageOptions, inputKindOptions, processStatusOptions, customsStatusOptions } = options;
  const [records, setRecords] = useState([]);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    routeTemplateId: "",
    productionStage: "",
    status: "",
    processConfirmStatus: "",
    customsConfirmStatus: "",
    productionDateFrom: "",
    productionDateTo: "",
  });
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(null);
  const [formErrors, setFormErrors] = useState([]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const inventoryMovements = useMemo(() => collectProductionInventoryMovements(selectedRecord), [selectedRecord]);

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }


  async function loadRecords(targetPage = page) {
    if (initialProductionId) {
      await selectRecord({ id: initialProductionId }, !selectedRecord);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/p1/production-records${buildQueryString({ page: targetPage, pageSize: PAGE_SIZE, ...filters })}`);
      setRecords(data.items || []);
      setTotal(data.total || 0);
      setPage(data.page || targetPage);
      if (!selectedRecord && data.items?.length) {
        await selectRecord(data.items[0]);
      }
    } catch (loadError) {
      setError(loadError.message || "加载生产记录失败");
    } finally {
      setLoading(false);
    }
  }

  async function selectRecord(record, focusDetail = false) {
    if (focusDetail) setDetailOpen(true);
    const request = ++detailRequest.current;
    setDetailLoading(true);
    setError("");
    try {
      const detail = await apiRequest(`/p1/production-records/${encodeURIComponent(record.id)}`);
      if (request !== detailRequest.current) return;
      setSelectedRecord(detail);
      if (initialProductionId) {
        setRecords([detail]);
        setTotal(1);
      }
    } catch (detailError) {
      if (request !== detailRequest.current) return;
      setSelectedRecord(null);
      if (initialProductionId) { setRecords([]); setTotal(0); }
      setError(detailError.message || "指定的生产记录不可用，请核对编号。");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  async function refreshSelected(record = selectedRecord) {
    if (!record?.id) return;
    const detail = await apiRequest(`/p1/production-records/${record.id}`);
    setSelectedRecord(detail);
  }


  useEffect(() => {
    loadRecords(1);
    return () => { detailRequest.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearch(event) {
    event.preventDefault();
    setSelectedRecord(null);
    await loadRecords(1);
  }

  function openRecordModal(mode, record = null) {
    const initialForm = mode === "edit" ? productionRecordToForm(record) : createEmptyProductionRecordForm();
    setModal({ type: "record", mode, item: record });
    setForm(initialForm);
    setFormErrors([]);
  }

  async function openCopyRecordModal(record = selectedRecord) {
    if (!record?.id) return;
    if (!window.confirm(buildTemplateConfirmText("production"))) return;
    setError("");
    setMessage("");
    setFormErrors([]);
    try {
      const source = record.inputItems || record.outputItems ? record : await apiRequest(`/p1/production-records/${record.id}`);
      const draft = copyProductionRecordAsDraft(source);
      setModal({
        type: "record",
        mode: "new",
        item: null,
        copyItems: {
          inputItems: draft.inputItems,
          outputItems: draft.outputItems,
        },
        templateNotice: TEMPLATE_DRAFT_NOTICE,
        draftMessage: buildTemplateDraftMessage("production"),
      });
      setForm(draft.record);
    } catch (copyError) {
      setError(copyError.message || "复制生产记录失败");
    }
  }

  function openInputModal(mode, item = null) {
    setModal({ type: "input", mode, item });
    setForm(mode === "edit" ? inputItemToForm(item) : createEmptyInputItemForm());
    setFormErrors([]);
  }

  function openOutputModal(mode, item = null) {
    setModal({ type: "output", mode, item });
    setForm(mode === "edit" ? outputItemToForm(item) : createEmptyOutputItemForm());
    setFormErrors([]);
  }

  function openActionModal(type) {
    const formByType = {
      confirmProcess: createConfirmProcessForm,
      confirmCustoms: createConfirmCustomsForm,
      confirmLoss: createConfirmLossForm,
      abnormalClose: createAbnormalCloseForm,
    };
    setModal({ type });
    setForm(formByType[type](selectedRecord));
    setFormErrors([]);
  }

  function closeModal() {
    setModal(null);
    setForm(null);
    setFormErrors([]);
  }

  async function submitRecordForm(event) {
    event.preventDefault();
    const locked = modal.mode === "edit" && recordHasInventoryMovement(modal.item);
    const errors = locked ? [] : validateProductionRecordForm(form);
    setFormErrors(errors);
    if (errors.length) return;

    setError("");
    try {
      const data = await apiRequest(modal.mode === "edit" ? `/p1/production-records/${modal.item.id}` : "/p1/production-records", {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapProductionRecordFormToPayload(form, locked),
      });
      if (modal.mode !== "edit" && modal.copyItems) {
        for (const item of modal.copyItems.inputItems || []) {
          await apiRequest(`/p1/production-records/${data.id}/input-items`, {
            method: "POST",
            body: mapInputItemFormToPayload(item, false),
          });
        }
        for (const item of modal.copyItems.outputItems || []) {
          await apiRequest(`/p1/production-records/${data.id}/output-items`, {
            method: "POST",
            body: mapOutputItemFormToPayload(item, false),
          });
        }
      }
      closeModal();
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "生产记录已更新" : "生产记录已创建"));
      await loadRecords(page);
      await selectRecord(data);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存生产记录失败"]);
    }
  }

  async function submitInputForm(event) {
    event.preventDefault();
    const locked = Boolean(modal.item?.inventoryMovementId);
    const errors = validateInputItemForm(form, locked);
    setFormErrors(errors);
    if (errors.length) return;

    try {
      await apiRequest(
        modal.mode === "edit"
          ? `/p1/production-input-items/${modal.item.id}`
          : `/p1/production-records/${selectedRecord.id}/input-items`,
        {
          method: modal.mode === "edit" ? "PATCH" : "POST",
          body: mapInputItemFormToPayload(form, locked),
        },
      );
      closeModal();
      setMessage(modal.mode === "edit" ? "生产投入明细已更新" : "生产投入明细已创建");
      await refreshSelected();
      await loadRecords(page);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存生产投入明细失败"]);
    }
  }

  async function submitOutputForm(event) {
    event.preventDefault();
    const locked = Boolean(modal.item?.inventoryMovementId);
    const errors = validateOutputItemForm(form, locked);
    setFormErrors(errors);
    if (errors.length) return;

    try {
      await apiRequest(
        modal.mode === "edit"
          ? `/p1/production-output-items/${modal.item.id}`
          : `/p1/production-records/${selectedRecord.id}/output-items`,
        {
          method: modal.mode === "edit" ? "PATCH" : "POST",
          body: mapOutputItemFormToPayload(form, locked),
        },
      );
      closeModal();
      setMessage(modal.mode === "edit" ? "生产产出明细已更新" : "生产产出明细已创建");
      await refreshSelected();
      await loadRecords(page);
    } catch (submitError) {
      setFormErrors([submitError.message || "保存生产产出明细失败"]);
    }
  }

  async function submitActionForm(event) {
    event.preventDefault();
    const validators = {
      confirmProcess: validateConfirmProcessForm,
      confirmCustoms: validateConfirmCustomsForm,
      confirmLoss: validateConfirmLossForm,
      abnormalClose: validateAbnormalCloseForm,
    };
    const payloadMappers = {
      confirmProcess: mapConfirmProcessFormToPayload,
      confirmCustoms: mapConfirmCustomsFormToPayload,
      confirmLoss: mapConfirmLossFormToPayload,
      abnormalClose: mapAbnormalCloseFormToPayload,
    };
    const endpoints = {
      confirmProcess: "confirm-process",
      confirmCustoms: "confirm-customs",
      confirmLoss: "confirm-loss",
      abnormalClose: "abnormal-close",
    };
    const errors = validators[modal.type](form, {
      inputItemCount: selectedRecord?.inputItems?.length ?? 0,
      outputItemCount: selectedRecord?.outputItems?.length ?? 0,
    });
    setFormErrors(errors);
    if (errors.length) return;

    try {
      const data = await apiRequest(`/p1/production-records/${selectedRecord.id}/${endpoints[modal.type]}`, {
        method: "POST",
        body: payloadMappers[modal.type](form),
      });
      closeModal();
      setMessage(productionActionSuccessText[modal.type]);
      setSelectedRecord(data.productionRecord || data);
      await loadRecords(page);
    } catch (submitError) {
      setFormErrors([submitError.message || "生产确认操作失败"]);
    }
  }

  async function deleteRecord(record) {
    if (!window.confirm(`确认停用生产记录 ${record.productionNo}？${getActionConfirmText("disableRecord")}`)) return;
    try {
      await apiRequest(`/p1/production-records/${record.id}`, { method: "DELETE" });
      setMessage("生产记录已停用");
      if (selectedRecord?.id === record.id) setSelectedRecord(null);
      await loadRecords(page);
    } catch (deleteError) {
      setError(deleteError.message || "停用生产记录失败");
    }
  }

  async function deleteInputItem(item) {
    if (!canDeleteInputItem(item)) {
      setError("已生成库存流水的投入明细不能删除");
      return;
    }
    if (!window.confirm("确认停用该生产投入明细？")) return;
    try {
      await apiRequest(`/p1/production-input-items/${item.id}`, { method: "DELETE" });
      setMessage("生产投入明细已停用");
      await refreshSelected();
      await loadRecords(page);
    } catch (deleteError) {
      setError(deleteError.message || "停用生产投入明细失败");
    }
  }

  async function deleteOutputItem(item) {
    if (!canDeleteOutputItem(item)) {
      setError("已生成库存流水的产出明细不能删除");
      return;
    }
    if (!window.confirm("确认停用该生产产出明细？")) return;
    try {
      await apiRequest(`/p1/production-output-items/${item.id}`, { method: "DELETE" });
      setMessage("生产产出明细已停用");
      await refreshSelected();
      await loadRecords(page);
    } catch (deleteError) {
      setError(deleteError.message || "停用生产产出明细失败");
    }
  }

  function renderModal() {
    if (!modal || !form) return null;

    if (modal.type === "record") {
      return (
        <Modal title={modal.mode === "edit" ? "编辑生产记录" : "新增生产记录"} onClose={closeModal}>
          <form onSubmit={submitRecordForm}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <ProductionRecordForm
              consumptions={consumptions}
              customsStatusOptions={customsStatusOptions}
              errors={formErrors}
              form={form}
              locked={modal.mode === "edit" && recordHasInventoryMovement(modal.item)}
              manuals={manuals}
              onGenerateNo={() => setForm({ ...form, productionNo: generateNextProductionNo(records) })}
              processStatusOptions={processStatusOptions}
              productionStageOptions={productionStageOptions}
              routeTemplates={routeTemplates}
              setForm={setForm}
              statusOptions={statusOptions}
            />
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "input") {
      return (
        <Modal title={modal.mode === "edit" ? "编辑生产投入" : "新增生产投入"} onClose={closeModal}>
          <form onSubmit={submitInputForm}>
            <InputItemForm
              errors={formErrors}
              form={form}
              inputKindOptions={inputKindOptions}
              item={modal.item}
              materials={materials}
              productItems={productItems}
              setForm={setForm}
            />
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "output") {
      return (
        <Modal title={modal.mode === "edit" ? "编辑生产产出" : "新增生产产出"} onClose={closeModal}>
          <form onSubmit={submitOutputForm}>
            <OutputItemForm errors={formErrors} form={form} item={modal.item} productItems={productItems} setForm={setForm} />
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} type="submit">保存</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "confirmProcess") {
      return (
        <Modal title="工艺确认" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{productionActionHelpText.confirmProcess}</div>
            <div className="action-warning-box action-boundary-note">{getActionConfirmText("confirmProductionProcess")}</div>
            <div className="form-grid">
              <label>
                工艺确认状态
                <select value={form.processConfirmStatus} onChange={(event) => setForm({ ...form, processConfirmStatus: event.target.value })}>
                  <OptionList options={processStatusOptions} />
                </select>
              </label>
              <label>
                工艺确认时间
                <input type="date" value={form.processConfirmedAt} onChange={(event) => setForm({ ...form, processConfirmedAt: event.target.value })} />
              </label>
              <label className="wide-field">
                损耗原因
                <textarea value={form.lossReason} onChange={(event) => setForm({ ...form, lossReason: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmProductionProcess")}`} type="submit">工艺确认（不生成库存流水）</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "confirmCustoms") {
      return (
        <Modal title="关务确认并生成库存流水" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{productionActionHelpText.confirmCustoms}</div>
            <div className="action-warning-box action-inventory-warning">{getActionConfirmText("confirmProductionCustoms")}</div>
            <div className="inline-warning">{productionCustomsRiskText}</div>
            <div className="form-grid">
              <label>
                关务确认状态
                <select value={form.customsConfirmStatus} onChange={(event) => setForm({ ...form, customsConfirmStatus: event.target.value })}>
                  <OptionList options={customsStatusOptions} />
                </select>
              </label>
              <label>
                关务确认时间
                <input type="date" value={form.customsConfirmedAt} onChange={(event) => setForm({ ...form, customsConfirmedAt: event.target.value })} />
              </label>
              <label>
                投入出库日期
                <input type="date" value={form.inputMovementAt} onChange={(event) => setForm({ ...form, inputMovementAt: event.target.value })} />
              </label>
              <label>
                产出入库日期
                <input type="date" value={form.outputMovementAt} onChange={(event) => setForm({ ...form, outputMovementAt: event.target.value })} />
              </label>
              <label>
                来源库存地点
                <input placeholder="用于补充投入明细缺失地点" value={form.sourceStockLocation} onChange={(event) => setForm({ ...form, sourceStockLocation: event.target.value })} />
              </label>
              <label>
                产出入库地点
                <input placeholder="用于补充产出明细缺失地点" value={form.inboundLocation} onChange={(event) => setForm({ ...form, inboundLocation: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmProductionCustoms")}`} type="submit">关务确认并生成生产库存流水</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "confirmLoss") {
      return (
        <Modal title="确认损耗/差异" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{productionActionHelpText.confirmLoss}</div>
            <div className="action-warning-box action-boundary-note">{getActionConfirmText("confirmProductionLoss")}</div>
            <div className="form-grid">
              <label className="wide-field">
                损耗原因
                <textarea value={form.lossReason} onChange={(event) => setForm({ ...form, lossReason: event.target.value })} />
              </label>
              <label>
                工艺确认状态
                <select value={form.processConfirmStatus} onChange={(event) => setForm({ ...form, processConfirmStatus: event.target.value })}>
                  <option value="">不调整</option>
                  <OptionList options={processStatusOptions} />
                </select>
              </label>
              <label>
                关务确认状态
                <select value={form.customsConfirmStatus} onChange={(event) => setForm({ ...form, customsConfirmStatus: event.target.value })}>
                  <option value="">不调整</option>
                  <OptionList options={customsStatusOptions} />
                </select>
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button ${getActionButtonClassName("confirmProductionLoss")}`} type="submit">确认损耗/差异（不生成库存流水）</button>
            </div>
          </form>
        </Modal>
      );
    }

    if (modal.type === "abnormalClose") {
      return (
        <Modal title="异常关闭生产记录" onClose={closeModal}>
          <form onSubmit={submitActionForm}>
            <div className="field-help">{productionActionHelpText.abnormalClose}</div>
            <div className="action-warning-box action-danger-warning">{getActionConfirmText("abnormalClose")}</div>
            <div className="form-grid">
              <label className="wide-field">
                异常关闭原因
                <textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} />
              </label>
              <label className="wide-field">
                备注
                <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
              </label>
            </div>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <div className="modal-actions">
              <button className="ghost-button" onClick={closeModal} type="button">取消</button>
              <button className={`primary-button danger ${getActionButtonClassName("abnormalClose")}`} type="submit">异常关闭</button>
            </div>
          </form>
        </Modal>
      );
    }

    return null;
  }

  return (
    <section className="customer-page production-page">
      <PageGuide {...pageGuideContent.productionRecords} limitationLabel="P1 暂不支持" />
      <StatusText error={error} message={message} />
      <LedgerOptionsNotice error={optionError} onRetry={reloadOptions} />

      {initialProductionId ? <section className="module-surface section-title-row" aria-label="关联生产记录">
        <strong>当前关联生产记录{selectedRecord ? ` · ${selectedRecord.productionNo}` : ""}</strong>
        <a className="ghost-button compact" href="#/p1-production-records">查看全部生产记录</a>
      </section> : <section className="filter-panel">
        <form className="filter-form" onSubmit={handleSearch}>
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => updateFilter("keyword", event.target.value)} placeholder="生产记录号/批次/备注" />
          </label>
          <label>
            所属手册
            <ManualSelect manuals={manuals} value={filters.manualId} onChange={(value) => updateFilter("manualId", value)} placeholder="全部手册" />
          </label>
          <label>
            加工路径
            <RouteTemplateSelect routeTemplates={routeTemplates} value={filters.routeTemplateId} onChange={(value) => updateFilter("routeTemplateId", value)} />
          </label>
          <label>
            生产阶段
            <select value={filters.productionStage} onChange={(event) => updateFilter("productionStage", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={productionStageOptions} />
            </select>
          </label>
          <label>
            生产状态
            <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            工艺确认
            <select value={filters.processConfirmStatus} onChange={(event) => updateFilter("processConfirmStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={processStatusOptions} />
            </select>
          </label>
          <label>
            关务确认
            <select value={filters.customsConfirmStatus} onChange={(event) => updateFilter("customsConfirmStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={customsStatusOptions} />
            </select>
          </label>
          <label>
            生产日期起
            <input type="date" value={filters.productionDateFrom} onChange={(event) => updateFilter("productionDateFrom", event.target.value)} />
          </label>
          <label>
            生产日期止
            <input type="date" value={filters.productionDateTo} onChange={(event) => updateFilter("productionDateTo", event.target.value)} />
          </label>
          <div className="filter-actions">
            <button className="secondary-button" type="submit">筛选</button>
            <button
              className="ghost-button"
              onClick={() => {
                setFilters({
                  keyword: "",
                  manualId: "",
                  routeTemplateId: "",
                  productionStage: "",
                  status: "",
                  processConfirmStatus: "",
                  customsConfirmStatus: "",
                  productionDateFrom: "",
                  productionDateTo: "",
                });
              }}
              type="button"
            >
              清空
            </button>
          </div>
        </form>
      </section>}

      <section className="list-panel">
        <div className="section-title-row">
          <div>
            <h2>生产记录列表</h2>
            <p>维护生产主记录，详情区处理投入、产出、工艺确认和关务确认。</p>
          </div>
            <WriteActionButton permission="action.common.create" className={`primary-button ${getActionButtonClassName("createRecord")}`} onClick={() => openRecordModal("new")} type="button">
              新增生产记录
            </WriteActionButton>
        </div>
        <ProductionTable
          loading={loading}
          onCopy={openCopyRecordModal}
          onDelete={deleteRecord}
          onEdit={(record) => openRecordModal("edit", record)}
          onSelect={(record) => selectRecord(record, true)}
          records={records}
          selectedId={selectedRecord?.id}
        />
        <div className="pagination-bar">
          <button disabled={page <= 1} onClick={() => loadRecords(page - 1)} type="button">上一页</button>
          <span>第 {page} / {totalPages} 页，共 {total} 条</span>
          <button disabled={page >= totalPages} onClick={() => loadRecords(page + 1)} type="button">下一页</button>
        </div>
      </section>

      <RecordDialog open={detailOpen} title="生产记录详情" onClose={() => setDetailOpen(false)}>
      <section className="detail-panel production-detail">
        <div className="section-title-row">
          <div>
            <h3>{selectedRecord?.productionNo}</h3>
            {selectedRecord && <p className="production-record-identity">{selectedRecord.productionNo} · {display(selectedRecord.productionBatchNo)}</p>}
          </div>
          {selectedRecord && !detailLoading ? (
            <div className="table-actions">
              <WriteActionButton permission="action.production.processConfirm" className={`secondary-button ${getActionButtonClassName("confirmProductionProcess")}`} onClick={() => openActionModal("confirmProcess")} type="button">工艺确认</WriteActionButton>
              <WriteActionButton permission="action.production.customsConfirm" className={`primary-button ${getActionButtonClassName("confirmProductionCustoms")}`} onClick={() => openActionModal("confirmCustoms")} type="button">关务确认并生成生产库存流水</WriteActionButton>
              <WriteActionButton permission="action.production.confirmLoss" className={`ghost-button ${getActionButtonClassName("confirmProductionLoss")}`} onClick={() => openActionModal("confirmLoss")} type="button">确认损耗/差异</WriteActionButton>
              <WriteActionButton permission="action.common.copyDraft" className={`ghost-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => openCopyRecordModal(selectedRecord)} type="button">复制为新生产记录</WriteActionButton>
              <WriteActionButton permission="action.production.abnormalClose" className={`ghost-button danger ${getActionButtonClassName("abnormalClose")}`} onClick={() => openActionModal("abnormalClose")} type="button">异常关闭</WriteActionButton>
            </div>
          ) : null}
        </div>

        {detailLoading ? <div className="section-empty">正在加载详情...</div> : null}
        {!detailLoading && !selectedRecord ? <div className="section-empty">请选择一条生产记录查看详情</div> : null}
        {selectedRecord && !detailLoading && (
          <DetailSections key={selectedRecord.id} sections={[
            { id: "overview", label: "批次概况", content: (
              <>
                <h3>批次概况</h3>
                <DetailGrid record={selectedRecord} />
                <details className="production-scope"><summary>业务范围</summary><p>{productionBoundaryText}</p></details>
              </>
            ) },
            { id: "materials", label: "投入与产出", content: (
              <>
                <dl className="production-totals">
                  <div><dt>投入数量 · {selectedRecord.inputItems?.length ?? 0} 条</dt><dd>{summaryQuantity(selectedRecord.inputItems || [], selectedRecord.inputQuantitySummary)}</dd></div>
                  <div><dt>产出数量 · {selectedRecord.outputItems?.length ?? 0} 条</dt><dd>{summaryQuantity(selectedRecord.outputItems || [], selectedRecord.outputQuantitySummary)}</dd></div>
                </dl>
                <InputItemsSection
                  items={selectedRecord.inputItems || []}
                  onDelete={deleteInputItem}
                  onEdit={(item) => openInputModal("edit", item)}
                  onNew={() => openInputModal("new")}
                />
                <OutputItemsSection
                  items={selectedRecord.outputItems || []}
                  onDelete={deleteOutputItem}
                  onEdit={(item) => openOutputModal("edit", item)}
                  onNew={() => openOutputModal("new")}
                />
                <p className="field-help">{productionLockHelpText}</p>
              </>
            ) },
            { id: "movements", label: "库存流水", content: <InventoryMovementsSection movements={inventoryMovements} /> },
            { id: "confirmation", label: "损耗与确认", content: <ConfirmationSection record={selectedRecord} /> },
          ]} />
        )}
      </section>
      </RecordDialog>

      {renderModal()}
    </section>
  );
}
