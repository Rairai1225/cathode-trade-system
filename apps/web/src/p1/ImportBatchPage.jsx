import RecordDialog from "../components/RecordDialog.jsx";
import { LedgerOptionsNotice, useLedgerOptions } from "../options/useLedgerOptions";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import "../components/operational-ledger-tables.css";
import PageGuide from "../components/PageGuide";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import ExceptionCaseSummaryPanel from "../exception-cases/ExceptionCaseSummaryPanel";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import QualityInspectionReleaseSummaryPanel from "../quality-inspection-releases/QualityInspectionReleaseSummaryPanel";
import { usePermissions } from "../permissions/PermissionContext";
import {
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyImportBatchAsDraft,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import { formatQualitySummary, getQualityReleaseWarning } from "../quality-inspections/quality-inspection-utils.mjs";
import { formatDate, formatQuantity, getManualLabel } from "./manual-balance-utils.mjs";
import {
  createConfirmDeclaredForm,
  createConfirmInboundForm,
  createEmptyImportBatchForm,
  formatImportBatchStatus,
  formatInboundStatus,
  getImportBatchStatusClass,
  importBatchToForm,
  mapConfirmDeclaredFormToPayload,
  mapConfirmInboundFormToPayload,
  mapImportBatchFormToPayload,
  validateConfirmDeclaredForm,
  validateConfirmInboundForm,
  validateImportBatchForm,
} from "./import-batch-utils.mjs";

const PAGE_SIZE = 10;

const pageGuide = {
  tag: "业务动作",
  purpose: "用于记录保税料件进口、报关和入库。",
  owner: "采购可先录入批次，关务确认报关，仓库确认入库。",
  impact: "确认报关会影响手册已进口数量；确认入库会生成进口入库库存流水并重算手册余额。",
  limitations: "进口批次只处理进口、报关和入库；外发加工、生产投入产出、出口批次和业务异常提醒已在独立页面开放，自动核销仍未开发。",
};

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

function MaterialSelect({ materials, value, onChange, placeholder = "请选择料件" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {materials.map((material) => (
        <option key={material.id} value={material.id}>
          {material.code} / {material.name}
        </option>
      ))}
    </select>
  );
}

function ProjectSelect({ projects, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">不关联项目</option>
      {projects.map((project) => (
        <option key={project.id} value={project.id}>
          {project.code} / {project.name}
        </option>
      ))}
    </select>
  );
}

function SupplierSelect({ suppliers, value, onChange, placeholder = "可选供应商档案" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {suppliers.map((supplier) => (
        <option key={supplier.id} value={supplier.id}>
          {supplier.supplierCode} / {supplier.supplierName}
        </option>
      ))}
    </select>
  );
}

function CarrierSelect({ carriers, value, onChange, placeholder = "可选承运商档案" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {carriers.map((carrier) => (
        <option key={carrier.id} value={carrier.id}>
          {carrier.carrierCode} / {carrier.carrierName}
        </option>
      ))}
    </select>
  );
}

function WarehouseSelect({ warehouses, value, onChange, placeholder = "可选仓库档案" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {warehouses.map((warehouse) => (
        <option key={warehouse.id} value={warehouse.id}>
          {warehouse.warehouseCode} / {warehouse.warehouseName}
        </option>
      ))}
    </select>
  );
}

function StorageLocationSelect({ locations, value, warehouseId, onChange, placeholder = "可选货位档案" }) {
  const filtered = warehouseId ? locations.filter((location) => location.warehouseId === warehouseId) : [];
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {filtered.map((location) => (
        <option key={location.id} value={location.id}>
          {location.locationCode} / {location.locationName}
        </option>
      ))}
    </select>
  );
}

function UserSelect({ users, value, onChange, placeholder = "可选负责人" }) {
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

function ImportBatchForm({ carriers, errors, form, inboundStatusOptions, manuals, materials, projects, setForm, statusOptions, suppliers }) {
  const selectedMaterial = materials.find((material) => material.id === form.materialId);
  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "materialId") {
      const material = materials.find((item) => item.id === value);
      if (material?.unit) nextForm.unit = material.unit;
    }
    if (field === "supplierId") {
      const supplier = suppliers.find((item) => item.id === value);
      if (supplier) {
        nextForm.supplierName = supplier.supplierName;
        nextForm.sourceCountry = supplier.countryOrRegion || nextForm.sourceCountry;
      }
    }
    if (field === "carrierId") {
      const carrier = carriers.find((item) => item.id === value);
      if (carrier) {
        nextForm.carrierNameSnapshot = carrier.carrierName;
        nextForm.transportMode = carrier.transportMode || nextForm.transportMode;
      }
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      <label>
        进口批次号
        <input
          placeholder="例如 IMP-202606-001"
          value={form.importBatchNo}
          onChange={(event) => update("importBatchNo", event.target.value)}
        />
      </label>
      <label>
        所属手册
        <ManualSelect manuals={manuals} value={form.manualId} onChange={(value) => update("manualId", value)} />
      </label>
      <label>
        料件
        <MaterialSelect materials={materials} value={form.materialId} onChange={(value) => update("materialId", value)} />
      </label>
      {selectedMaterial ? (
        <div className="field-help wide-field">
          已带出料件信息：{[selectedMaterial.name, selectedMaterial.hsCode, selectedMaterial.itemType || selectedMaterial.materialType, selectedMaterial.source]
            .filter(Boolean)
            .join(" / ") || "暂无扩展信息"}
          {selectedMaterial.includedInManual === false ? "。该料件未标记纳入手册，请复核。" : ""}
        </div>
      ) : null}
      <label>
        关联项目
        <ProjectSelect projects={projects} value={form.projectId} onChange={(value) => update("projectId", value)} />
      </label>
      <label>
        供应商档案
        <SupplierSelect suppliers={suppliers} value={form.supplierId} onChange={(value) => update("supplierId", value)} />
      </label>
      <label>
        供应商名称快照
        <input
          placeholder="例如 海外供应商名称"
          value={form.supplierName}
          onChange={(event) => update("supplierName", event.target.value)}
        />
      </label>
      <label>
        承运商档案
        <CarrierSelect carriers={carriers} value={form.carrierId} onChange={(value) => update("carrierId", value)} />
      </label>
      <label>
        承运商名称快照
        <input
          placeholder="例如 海运货代"
          value={form.carrierNameSnapshot}
          onChange={(event) => update("carrierNameSnapshot", event.target.value)}
        />
      </label>
      <label>
        来源国家
        <input
          placeholder="例如 模拟地区 E、模拟地区 A"
          value={form.sourceCountry}
          onChange={(event) => update("sourceCountry", event.target.value)}
        />
      </label>
      <label>
        运输方式
        <input
          placeholder="例如 海运、陆运"
          value={form.transportMode}
          onChange={(event) => update("transportMode", event.target.value)}
        />
      </label>
      <label>
        物流 / 运单号
        <input
          placeholder="例如 SEA-NI-202606-001"
          value={form.logisticsNo}
          onChange={(event) => update("logisticsNo", event.target.value)}
        />
      </label>
      <label>
        计划数量
        <input
          min="0"
          type="number"
          value={form.plannedQuantity}
          onChange={(event) => update("plannedQuantity", event.target.value)}
        />
      </label>
      <label>
        报关数量
        <input
          min="0"
          type="number"
          value={form.declaredQuantity}
          onChange={(event) => update("declaredQuantity", event.target.value)}
        />
      </label>
      <label>
        入库数量
        <input
          min="0"
          type="number"
          value={form.inboundQuantity}
          onChange={(event) => update("inboundQuantity", event.target.value)}
        />
      </label>
      <label>
        单位
        <input placeholder="例如 kg" value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        报关单号
        <input
          placeholder="取得报关单后填写"
          value={form.declarationNo}
          onChange={(event) => update("declarationNo", event.target.value)}
        />
      </label>
      <label>
        报关日期
        <input type="date" value={form.declaredAt} onChange={(event) => update("declaredAt", event.target.value)} />
      </label>
      <label>
        预计到货日期
        <input
          type="date"
          value={form.expectedArrivalAt}
          onChange={(event) => update("expectedArrivalAt", event.target.value)}
        />
      </label>
      <label>
        入库日期
        <input type="date" value={form.inboundAt} onChange={(event) => update("inboundAt", event.target.value)} />
      </label>
      <label>
        批次状态
        <select value={form.status} onChange={(event) => update("status", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label>
        入库状态
        <select value={form.inboundStatus} onChange={(event) => update("inboundStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={inboundStatusOptions} />
        </select>
      </label>
      <label className="wide-field">
        附件状态
        <input
          placeholder="例如 报关资料已补齐、发票待补"
          value={form.attachmentStatus}
          onChange={(event) => update("attachmentStatus", event.target.value)}
        />
      </label>
      <div className="field-help wide-field">
        确认报关不会生成库存流水；确认入库会生成进口入库库存流水，并重算手册余额。
      </div>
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

function ConfirmDeclaredForm({ errors, form, setForm, users }) {
  return (
    <div className="form-grid">
      <label>
        报关数量
        <input
          min="0"
          type="number"
          value={form.declaredQuantity}
          onChange={(event) => setForm({ ...form, declaredQuantity: event.target.value })}
        />
      </label>
      <label>
        报关单号
        <input value={form.declarationNo} onChange={(event) => setForm({ ...form, declarationNo: event.target.value })} />
      </label>
      <label>
        报关日期
        <input type="date" value={form.declaredAt} onChange={(event) => setForm({ ...form, declaredAt: event.target.value })} />
      </label>
      <label>
        关务负责人
        <UserSelect users={users} value={form.customsOwnerId} onChange={(value) => setForm({ ...form, customsOwnerId: value })} />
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

function ConfirmInboundForm({ errors, form, onWarehouseChange, setForm, storageLocations, users, warehouses }) {
  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    if (field === "warehouseId") {
      const warehouse = warehouses.find((item) => item.id === value);
      nextForm.storageLocationId = "";
      if (warehouse?.warehouseName) nextForm.stockLocation = warehouse.warehouseName;
      onWarehouseChange?.(value);
    }
    if (field === "storageLocationId") {
      const location = storageLocations.find((item) => item.id === value);
      if (location?.locationName) nextForm.stockLocation = location.locationName;
    }
    setForm(nextForm);
  }

  return (
    <div className="form-grid">
      <label>
        本次收货编号
        <input value={form.receiptNo} maxLength={80} onChange={(event) => update("receiptNo", event.target.value)} />
      </label>
      <label>
        本次收货数量（{form.unit || "单位待核"}）
        <input
          min="0"
          step="any"
          type="number"
          value={form.inboundQuantity}
          onChange={(event) => setForm({ ...form, inboundQuantity: event.target.value })}
        />
      </label>
      <label>
        入库日期
        <input type="date" value={form.inboundAt} onChange={(event) => setForm({ ...form, inboundAt: event.target.value })} />
      </label>
      <label>
        库存地点
        <input value={form.stockLocation} onChange={(event) => update("stockLocation", event.target.value)} />
      </label>
      <label>
        仓库档案
        <WarehouseSelect warehouses={warehouses} value={form.warehouseId} onChange={(value) => update("warehouseId", value)} />
      </label>
      <label>
        货位档案
        <StorageLocationSelect
          locations={storageLocations}
          value={form.storageLocationId}
          warehouseId={form.warehouseId}
          onChange={(value) => update("storageLocationId", value)}
        />
      </label>
      <label>
        仓库负责人
        <UserSelect users={users} value={form.warehouseOwnerId} onChange={(value) => setForm({ ...form, warehouseOwnerId: value })} />
      </label>
      <label className="wide-field">
        入库备注
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
      </label>
      <div className="field-help wide-field">
        本次确认后预计累计 {formatQuantity(Number(form.expectedInboundQuantity) + Number(form.inboundQuantity || 0))} {form.unit}。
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

function ImportBatchTable({ batches, loading, onConfirmDeclared, onConfirmInbound, onCopy, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载进口批次列表</div>;
  if (!batches.length) return <div className="section-empty">暂无数据</div>;

  return (
    <ResponsiveRecordTable label="进口批次列表" columns={["批次 / 手册", "料件 / 供应商", "数量", "业务状态", "操作"]}>
      {batches.map((batch) => (
        <tr role="row" className={batch.id === selectedId ? "selected-row" : ""} key={batch.id}>
          <RecordCell label="批次 / 手册">
            <b>{batch.importBatchNo}</b>
            <small className="ledger-secondary">手册：{batch.manual?.manualNo || "—"}</small>
          </RecordCell>
          <RecordCell label="料件 / 供应商">
            {batch.material ? `${batch.material.code} / ${batch.material.name}` : "—"}
            <small className="ledger-secondary">供应商：{batch.supplierName || "—"}</small>
          </RecordCell>
          <RecordCell label="数量">
            {[
              ["计划", batch.plannedQuantity], ["报关", batch.declaredQuantity], ["入库", batch.inboundQuantity],
            ].map(([label, value]) => (
              <div key={label}>{label}　{value == null || value === "" ? "待核" : `${formatQuantity(value)} ${batch.unit || "单位待核"}`}</div>
            ))}
          </RecordCell>
          <RecordCell label="业务状态">
            <div className="ledger-badges">
              <span className={getImportBatchStatusClass(batch.status, batch.inboundStatus)}>{formatImportBatchStatus(batch.status)}</span>
              <span className={getImportBatchStatusClass(batch.status, batch.inboundStatus)}>{formatInboundStatus(batch.inboundStatus)}</span>
            </div>
          </RecordCell>
          <RecordCell actions>
            <div className="table-actions">
              <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(batch)} type="button">
                详情
              </button>
              {onEdit && (
                <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(batch)} type="button">
                  编辑
                </button>
              )}
              {onCopy && (
                <button className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(batch)} type="button">
                  复制
                </button>
              )}
              {onConfirmDeclared && (
                <button
                  className={`link-button ${getActionButtonClassName("confirmImportDeclared")}`}
                  onClick={() => onConfirmDeclared(batch)}
                  title={getActionConfirmText("confirmImportDeclared")}
                  type="button"
                >
                  确认报关
                </button>
              )}
              {onConfirmInbound && (
                <button
                  className={`link-button ${getActionButtonClassName("confirmImportInbound")}`}
                  onClick={() => onConfirmInbound(batch)}
                  title={getActionConfirmText("confirmImportInbound")}
                  type="button"
                >
                  确认入库并生成库存流水
                </button>
              )}
              {onDelete && (
                <button className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(batch)} type="button">
                  停用
                </button>
              )}
            </div>
          </RecordCell>
        </tr>
      ))}
    </ResponsiveRecordTable>
  );
}

function ImportBatchDetail({ item, loading, onCopy, qualitySummary }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个进口批次查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载进口批次详情</div>
      </section>
    );
  }

  const fields = [
    ["所属手册", getManualLabel(item.manual)],
    ["料件", item.material ? `${item.material.code} / ${item.material.name}` : "-"],
    ["关联项目", item.project ? `${item.project.code} / ${item.project.name}` : "-"],
    ["供应商", item.supplierName],
    ["供应商档案", item.supplier ? `${item.supplier.supplierCode} / ${item.supplier.supplierName}` : "-"],
    ["承运商", item.carrierNameSnapshot || item.carrier?.carrierName || "-"],
    ["来源国家", display(item.sourceCountry)],
    ["运输方式", display(item.transportMode)],
    ["物流 / 运单号", display(item.logisticsNo)],
    ["计划数量", formatQuantity(item.plannedQuantity)],
    ["报关数量", formatQuantity(item.declaredQuantity)],
    ["入库数量", formatQuantity(item.inboundQuantity)],
    ["单位", item.unit],
    ["报关单号", display(item.declarationNo)],
    ["报关日期", formatDate(item.declaredAt)],
    ["预计到货日期", formatDate(item.expectedArrivalAt)],
    ["入库日期", formatDate(item.inboundAt)],
    ["采购负责人", item.purchaseOwner?.name || "-"],
    ["关务负责人", item.customsOwner?.name || "-"],
    ["仓库负责人", item.warehouseOwner?.name || "-"],
    ["附件状态", display(item.attachmentStatus)],
  ];
  const quality = formatQualitySummary(qualitySummary);
  const qualityWarning = getQualityReleaseWarning(qualitySummary);
  const hasInbound = Boolean(item.inboundAt || item.inboundQuantity);

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <p className="eyebrow">进口批次详情</p>
          <h3 >{item.importBatchNo}</h3>
        </div>
        <div className="detail-actions">
          {onCopy && (
            <button className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(item)} type="button">
              复制为新进口批次
            </button>
          )}
          <span className={getImportBatchStatusClass(item.status, item.inboundStatus)}>{item.status}</span>
        </div>
      </div>
      <div className="detail-grid">
        {fields.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(item.remark)}</p>
      </div>
      {item.receipts?.length > 0 && (
        <details className="detail-note">
          <summary>已确认入库流水（{item.receipts.length} 条）</summary>
          <ul>{item.receipts.map(row => (
            <li key={row.id}>
              <strong>{row.receiptNo || row.kind}</strong>
              {" · "}{formatDate(row.date)}{" · "}{formatQuantity(row.quantity)} {row.unit}{" · "}{row.location}
            </li>
          ))}</ul>
        </details>
      )}
      <div className="detail-note">
        <span>IQC 质检摘要</span>
        <p>
          <strong className={quality.className}>{quality.label}</strong>
        </p>
        {qualityWarning ? <p>{hasInbound ? "已入库但质检未放行，需质量复核；系统不会撤销入库或冲正库存流水。" : qualityWarning}</p> : null}
        <p>该摘要只用于内部复核提醒，不阻断确认报关、确认入库或手册余额计算。</p>
      </div>
      <QualityInspectionReleaseSummaryPanel contextId={item.id} contextType="importBatch" />
      <ExceptionCaseSummaryPanel params={{ importBatchId: item.id }} />
      {item.sourceImportProcurements?.length ? (
        <div className="detail-note">
          <span>来源采购 / 在途</span>
          <div className="status-list">
            {item.sourceImportProcurements.map((procurement) => (
              <div className="status-list-item" key={procurement.id}>
                <span className="status-badge">{procurement.planNo}</span>
                <p>
                  {procurement.procurementStatus || "-"} / {procurement.transportStatus || "-"} / 资料：{procurement.documentStatus || "-"} / 风险：
                  {procurement.riskLevel || "无"}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

const optionSources = {
  manuals: { label: "手册", path: "/manuals?pageSize=100" },
  materials: { label: "料件", path: "/materials?pageSize=100" },
  projects: { label: "项目", path: "/projects?pageSize=100" },
  statusOptions: "进口批次状态",
  inboundStatusOptions: "入库状态",
};

export default function ImportBatchPage({ initialBatchId = "" }) {
  const { options, optionError, reloadOptions } = useLedgerOptions(optionSources);
  const { manuals, materials, projects, statusOptions, inboundStatusOptions } = options;
  const { canDo, canWriteBusiness } = usePermissions();
  const canCreate = canWriteBusiness && canDo("action.common.create");
  const canEdit = canWriteBusiness && canDo("action.common.edit");
  const canDisable = canWriteBusiness && canDo("action.common.disable");
  const canCopy = canWriteBusiness && canDo("action.common.copyDraft") && canCreate;
  const canConfirmDeclared = canWriteBusiness && canDo("action.import.confirmDeclared");
  const canConfirmInbound = canWriteBusiness && canDo("action.import.confirmInbound");
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    materialId: "",
    projectId: "",
    status: "",
    inboundStatus: "",
    supplierName: "",
    declarationNo: "",
    dateFrom: "",
    dateTo: "",
  });
  const [page, setPage] = useState(1);
  const [batches, setBatches] = useState([]);
  const [total, setTotal] = useState(0);
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const supplierOptions = useLazyReferenceOptions({ resourceKey: "供应商", readPermission: "page.suppliers", requestPath: "/suppliers?pageSize=100" });
  const carrierOptions = useLazyReferenceOptions({ resourceKey: "承运商", readPermission: "page.carriers", requestPath: "/carriers?pageSize=100" });
  const warehouseOptions = useLazyReferenceOptions({ resourceKey: "仓库", readPermission: "page.warehouses", requestPath: "/warehouses?pageSize=100" });
  const storageLocationOptions = useLazyReferenceOptions({
    resourceKey: "货位",
    readPermission: "page.storage-locations",
    requestPath: (warehouseId) => warehouseId && warehouseId !== "all" ? `/storage-locations?pageSize=100&warehouseId=${encodeURIComponent(warehouseId)}` : "",
  });
  const [listLoading, setListLoading] = useState(true);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [qualitySummary, setQualitySummary] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);


  async function loadBatches(nextPage = page) {
    setListLoading(true);
    setError("");
    try {
      if (initialBatchId) {
        const batch = await loadDetail({ id: initialBatchId }, true);
        if (batch !== undefined) {
          setBatches(batch ? [batch] : []);
          setTotal(batch ? 1 : 0);
        }
        return;
      }
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...filters });
      const data = await apiRequest(`/p1/import-batches${query}`);
      setBatches(data.items || []);
      supplierOptions.mergeContextOptions((data.items || []).map((item) => item.supplier));
      carrierOptions.mergeContextOptions((data.items || []).map((item) => item.carrier));
      mergeContextUsers((data.items || []).flatMap((item) => [item.customsOwner, item.warehouseOwner, item.declaredBy, item.inboundConfirmedBy]));
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError.message || "进口批次列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadDetail(item, focus = false) {
    if (!item) return;
    const request = ++detailRequest.current;
    if (focus) setDetailOpen(true);
    setSelectedItem(item);
    setQualitySummary(null);
    setDetailLoading(true);
    try {
      const detail = await apiRequest(`/p1/import-batches/${encodeURIComponent(item.id)}`);
      if (request !== detailRequest.current) return;
      setSelectedItem(detail);
      supplierOptions.mergeContextOptions(detail.supplier);
      carrierOptions.mergeContextOptions(detail.carrier);
      mergeContextUsers(detail.customsOwner, detail.warehouseOwner, detail.declaredBy, detail.inboundConfirmedBy);
      const summary = await apiRequest(`/quality-inspections/summary?importBatchId=${encodeURIComponent(item.id)}`).catch(() => null);
      if (request !== detailRequest.current) return;
      setQualitySummary(summary);
      return detail;
    } catch (loadError) {
      if (request !== detailRequest.current) return;
      setSelectedItem(null);
      setError(loadError.message || "进口批次详情加载失败");
      return null;
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }




  useEffect(() => {
    loadBatches(page);
  }, [page, filters.manualId, filters.materialId, filters.projectId, filters.status, filters.inboundStatus]);

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadBatches(1);
  }

  function openEditModal(batch) {
    if (batch ? !canEdit : !canCreate) return;
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [batch?.customsOwner, batch?.warehouseOwner] });
    void supplierOptions.ensureOptions({ allowed: batch ? canEdit : canCreate, preservedOptions: [batch?.supplier] });
    void carrierOptions.ensureOptions({ allowed: batch ? canEdit : canCreate, preservedOptions: [batch?.carrier] });
    setModal({
      type: "batch",
      mode: batch ? "edit" : "create",
      item: batch,
      form: batch ? importBatchToForm(batch) : createEmptyImportBatchForm(),
    });
  }

  function openCopyModal(batch) {
    if (!canCopy) return;
    if (!batch) return;
    if (!window.confirm(buildTemplateConfirmText("import"))) return;
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [batch.customsOwner, batch.warehouseOwner] });
    void supplierOptions.ensureOptions({ allowed: canCopy, preservedOptions: [batch.supplier] });
    void carrierOptions.ensureOptions({ allowed: canCopy, preservedOptions: [batch.carrier] });
    setMessage("");
    setModal({
      type: "batch",
      mode: "create",
      item: null,
      form: copyImportBatchAsDraft(batch),
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("import"),
    });
  }

  function openDeclaredModal(batch) {
    if (!canConfirmDeclared) return;
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [batch.customsOwner, batch.declaredBy] });
    setModal({ type: "declared", item: batch, form: createConfirmDeclaredForm(batch) });
  }

  function openInboundModal(batch) {
    if (!canConfirmInbound) return;
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [batch.warehouseOwner, batch.inboundConfirmedBy] });
    const form = createConfirmInboundForm(batch);
    void warehouseOptions.ensureOptions({ allowed: canConfirmInbound });
    if (form.warehouseId) void storageLocationOptions.ensureOptions({ allowed: canConfirmInbound, scopeKey: form.warehouseId });
    setModal({ type: "inbound", item: batch, form });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    let errors = [];
    if (modal.type === "batch") errors = validateImportBatchForm(modal.form);
    if (modal.type === "declared") errors = validateConfirmDeclaredForm(modal.form);
    if (modal.type === "inbound") {
      errors = validateConfirmInboundForm(modal.form, {
        batch: modal.item,
        declaredAt: modal.item?.declaredAt,
        manual: modal.item?.manual,
        material: modal.item?.material,
      });
    }
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    setError("");
    try {
      if (modal.type === "batch") {
        const payload = mapImportBatchFormToPayload(modal.form);
        const path = modal.mode === "edit" ? `/p1/import-batches/${modal.item.id}` : "/p1/import-batches";
        await apiRequest(path, { method: modal.mode === "edit" ? "PATCH" : "POST", body: payload });
        setMessage(modal.draftMessage || (modal.mode === "edit" ? "进口批次保存成功" : "进口批次新增成功"));
      }
      if (modal.type === "declared") {
        await apiRequest(`/p1/import-batches/${modal.item.id}/confirm-declared`, {
          method: "POST",
          body: mapConfirmDeclaredFormToPayload(modal.form),
        });
        setMessage("已确认报关：仅更新报关状态，不生成库存流水");
      }
      if (modal.type === "inbound") {
        await apiRequest(`/p1/import-batches/${modal.item.id}/confirm-inbound`, {
          method: "POST",
          body: mapConfirmInboundFormToPayload(modal.form),
        });
        setMessage("本次收货已入账，可在批次详情核对数量和库位");
      }
      const itemId = modal.item?.id;
      setModal(null);
      await loadBatches(page);
      if (!initialBatchId && itemId && selectedItem?.id === itemId) await loadDetail(selectedItem);
    } catch (saveError) {
      setFormErrors([saveError.message || "操作失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteBatch(batch) {
    if (!canDisable) return;
    if (!window.confirm(`确认停用进口批次 ${batch.importBatchNo} 吗？${getActionConfirmText("disableRecord")}`)) return;
    setError("");
    setMessage("");
    try {
      await apiRequest(`/p1/import-batches/${batch.id}`, { method: "DELETE" });
      setMessage("进口批次已停用");
      if (selectedItem?.id === batch.id) {
        setSelectedItem(null);
        setQualitySummary(null);
      }
      await loadBatches(page);
    } catch (deleteError) {
      setError(deleteError.message || "停用失败");
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P1 保税闭环管理</p>
          <h2>进口批次</h2>
        </div>
        {canCreate && (
          <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openEditModal()} type="button">
            新增进口批次
          </button>
        )}
      </div>

      <PageGuide {...pageGuide} limitationLabel="P1 第一批暂不支持" />
      <div className="info-surface module-surface">
        确认报关不会生成库存流水；确认入库会生成进口入库库存流水，并重算手册余额。
      </div>
      <StatusText error={error} message={message} />
      <LedgerOptionsNotice error={optionError} onRetry={reloadOptions} />

      {initialBatchId ? <div className="section-title-row">
        <strong>当前关联进口批次{selectedItem?.importBatchNo ? ` · ${selectedItem.importBatchNo}` : ""}</strong>
        <a href="#/p1-import-batches" className="ghost-button compact">查看全部进口批次</a>
      </div> : <section className="filter-panel">
        <form className="filter-form p1-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="批次号、供应商、报关单号"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            所属手册
            <ManualSelect manuals={manuals} value={filters.manualId} onChange={(value) => changeFilter("manualId", value)} placeholder="全部手册" />
          </label>
          <label>
            料件
            <MaterialSelect materials={materials} value={filters.materialId} onChange={(value) => changeFilter("materialId", value)} placeholder="全部料件" />
          </label>
          <label>
            项目
            <ProjectSelect projects={projects} value={filters.projectId} onChange={(value) => changeFilter("projectId", value)} />
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            入库状态
            <select value={filters.inboundStatus} onChange={(event) => changeFilter("inboundStatus", event.target.value)}>
              <option value="">全部入库状态</option>
              <OptionList options={inboundStatusOptions} />
            </select>
          </label>
          <label>
            供应商
            <input value={filters.supplierName} onChange={(event) => setFilters({ ...filters, supplierName: event.target.value })} />
          </label>
          <label>
            报关单号
            <input value={filters.declarationNo} onChange={(event) => setFilters({ ...filters, declarationNo: event.target.value })} />
          </label>
          <label>
            报关日期起
            <input type="date" value={filters.dateFrom} onChange={(event) => setFilters({ ...filters, dateFrom: event.target.value })} />
          </label>
          <label>
            报关日期止
            <input type="date" value={filters.dateTo} onChange={(event) => setFilters({ ...filters, dateTo: event.target.value })} />
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </section>}

      <section>
        <div className="list-panel">
          <div className="subsection-header">
            <h3>进口批次列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ImportBatchTable
            batches={batches}
            loading={listLoading}
            onConfirmDeclared={canConfirmDeclared ? openDeclaredModal : undefined}
            onConfirmInbound={canConfirmInbound ? openInboundModal : undefined}
            onCopy={canCopy ? openCopyModal : undefined}
            onDelete={canDisable ? deleteBatch : undefined}
            onEdit={canEdit ? openEditModal : undefined}
            onSelect={(batch) => loadDetail(batch, true)}
            selectedId={selectedItem?.id}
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
        <RecordDialog open={detailOpen} title="进口批次详情" onClose={() => setDetailOpen(false)}>
          <ImportBatchDetail item={selectedItem} loading={detailLoading} onCopy={canCopy ? openCopyModal : undefined} qualitySummary={qualitySummary} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => !saving && setModal(null)}
          title={
            modal.type === "declared"
              ? "确认报关"
              : modal.type === "inbound"
                ? "确认入库"
                : modal.mode === "edit"
                  ? "编辑进口批次"
                  : "新增进口批次"
          }
        >
          <form className="modal-form" onSubmit={submitModal}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            {modal.type === "declared" ? (
              <div className="action-warning-box action-boundary-note">{getActionConfirmText("confirmImportDeclared")}</div>
            ) : null}
            {modal.type === "inbound" ? (
              <div className="action-warning-box action-inventory-warning">
                此前累计入库 {formatQuantity(modal.form.expectedInboundQuantity)} {modal.form.unit}。请填写本次实收数量和实际库位。重复提交同一收货编号只记账一次。
              </div>
            ) : null}
            {modal.type === "batch" ? (
              <>
                <ReferenceOptionsNotice canLoadDirectory={supplierOptions.canLoadDirectory} error={supplierOptions.error} label="供应商" loading={supplierOptions.loading} onRetry={() => supplierOptions.ensureOptions({ allowed: modal.mode === "edit" ? canEdit : canCreate, preservedOptions: [modal.item?.supplier] })} />
                <ReferenceOptionsNotice canLoadDirectory={carrierOptions.canLoadDirectory} error={carrierOptions.error} label="承运商" loading={carrierOptions.loading} onRetry={() => carrierOptions.ensureOptions({ allowed: modal.mode === "edit" ? canEdit : canCreate, preservedOptions: [modal.item?.carrier] })} />
                <ImportBatchForm
                  errors={formErrors}
                  form={modal.form}
                  inboundStatusOptions={inboundStatusOptions}
                  manuals={manuals}
                  materials={materials}
                  projects={projects}
                  suppliers={supplierOptions.options}
                  carriers={carrierOptions.options}
                  setForm={(form) => setModal({ ...modal, form })}
                  statusOptions={statusOptions}
                />
              </>
            ) : null}
            {modal.type === "declared" ? (
              <ConfirmDeclaredForm
                errors={formErrors}
                form={modal.form}
                setForm={(form) => setModal({ ...modal, form })}
                users={users}
              />
            ) : null}
            {modal.type === "inbound" ? (
              <>
                <ReferenceOptionsNotice canLoadDirectory={warehouseOptions.canLoadDirectory} error={warehouseOptions.error} label="仓库" loading={warehouseOptions.loading} onRetry={() => warehouseOptions.ensureOptions({ allowed: canConfirmInbound })} />
                <ReferenceOptionsNotice canLoadDirectory={storageLocationOptions.canLoadDirectory} error={storageLocationOptions.error} label="当前仓库货位" loading={storageLocationOptions.loading} onRetry={() => modal.form.warehouseId && storageLocationOptions.ensureOptions({ allowed: canConfirmInbound, scopeKey: modal.form.warehouseId })} />
                <ConfirmInboundForm
                  errors={formErrors}
                  form={modal.form}
                  onWarehouseChange={(warehouseId) => {
                    if (warehouseId) void storageLocationOptions.ensureOptions({ allowed: canConfirmInbound, scopeKey: warehouseId });
                  }}
                  setForm={(form) => setModal({ ...modal, form })}
                  storageLocations={storageLocationOptions.options}
                  users={users}
                  warehouses={warehouseOptions.options}
                />
              </>
            ) : null}
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button
                className={`primary-button ${
                  modal.type === "inbound"
                    ? getActionButtonClassName("confirmImportInbound")
                    : modal.type === "declared"
                      ? getActionButtonClassName("confirmImportDeclared")
                      : getActionButtonClassName("saveRecord")
                }`}
                disabled={saving}
                type="submit"
              >
                {saving
                  ? "保存中"
                  : modal.type === "inbound"
                    ? "确认入库并生成库存流水"
                    : modal.type === "declared"
                      ? "确认报关（不生成库存流水）"
                      : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
