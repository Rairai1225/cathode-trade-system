import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import LinkedProductionReview from "./LinkedProductionReview";
import "./consumption-workspace.css";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import {
  applyBusinessTemplate,
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyConsumptionAsDraft,
  getBusinessTemplates,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  buildConsumptionRiskTips,
  consumptionToForm,
  createEmptyConsumptionForm,
  formatAttachmentOption,
  formatConsumptionDate,
  formatManualOption,
  formatMaterialOption,
  formatNumber,
  formatProductOption,
  formatUserOption,
  getStatusTone,
  mapConsumptionFormToPayload,
  validateConsumptionForm,
  yesNo,
} from "./consumption-utils.mjs";

const PAGE_SIZE = 10;

const confirmationOptions = [
  { label: "待确认", value: "待确认" },
  { label: "已确认", value: "已确认" },
  { label: "需补正", value: "需补正" },
];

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
      <strong>风险提示</strong>
      <ul>
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}

function ReferenceSummary({ title, items }) {
  return (
    <div className="reference-card">
      <span>{title}</span>
      {items.map((item) => (
        <strong key={item.label}>
          {item.label}：{display(item.value)}
        </strong>
      ))}
    </div>
  );
}

function ConsumptionForm({
  attachments,
  errors,
  form,
  manuals,
  materials,
  productItems,
  setForm,
  statusOptions,
  users,
}) {
  const selectedManual = manuals.find((manual) => manual.id === form.manualId);
  const selectedProduct = productItems.find((item) => item.id === form.productItemId);
  const selectedMaterial = materials.find((material) => material.id === form.materialId);
  const selectedAttachment = attachments.find((attachment) => attachment.id === form.attachmentId);
  const formRiskTips = buildConsumptionRiskTips(
    {
      ...form,
      declaredUnitConsumption: form.declaredUnitConsumption,
      netConsumption: form.netConsumption,
      customsSubmittedAt: form.customsSubmittedAt,
    },
    { attachments: selectedAttachment ? [selectedAttachment] : attachments, manuals, materials, productItems },
  );

  function updateField(field, value) {
    if (field === "submittedToCustoms" && !value) {
      setForm({ ...form, submittedToCustoms: false, customsSubmittedAt: "" });
      return;
    }
    if (field === "attachmentId") {
      const attachment = attachments.find((item) => item.id === value);
      setForm({
        ...form,
        attachmentId: value,
        calculationAttachmentNote: attachment ? formatAttachmentOption(attachment) : form.calculationAttachmentNote,
      });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <div className="field-help wide-field">{formHelpText.consumptionBoundary}</div>
      <label>
        所属手册
        <select value={form.manualId} onChange={(event) => updateField("manualId", event.target.value)}>
          <option value="">请选择</option>
          {manuals.map((manual) => (
            <option key={manual.id} value={manual.id}>
              {formatManualOption(manual)}
            </option>
          ))}
        </select>
      </label>
      <label>
        成品/中间品
        <select value={form.productItemId} onChange={(event) => updateField("productItemId", event.target.value)}>
          <option value="">请选择</option>
          {productItems.map((item) => (
            <option key={item.id} value={item.id}>
              {formatProductOption(item)}
            </option>
          ))}
        </select>
      </label>
      <label>
        料件
        <select value={form.materialId} onChange={(event) => updateField("materialId", event.target.value)}>
          <option value="">请选择</option>
          {materials.map((material) => (
            <option key={material.id} value={material.id}>
              {formatMaterialOption(material)}
            </option>
          ))}
        </select>
      </label>
      <label>
        申报版本
        <input
          placeholder={fieldPlaceholders.declarationVersion}
          value={form.declarationVersion}
          onChange={(event) => updateField("declarationVersion", event.target.value)}
        />
        <FieldHint>{formHelpText.declarationVersion}</FieldHint>
      </label>
      <label>
        申报单耗
        <input
          inputMode="decimal"
          placeholder={fieldPlaceholders.decimal}
          value={form.declaredUnitConsumption}
          onChange={(event) => updateField("declaredUnitConsumption", event.target.value)}
        />
        <FieldHint>{formHelpText.declaredConsumption}</FieldHint>
      </label>
      <label>
        净耗
        <input
          inputMode="decimal"
          placeholder={fieldPlaceholders.decimal}
          value={form.netConsumption}
          onChange={(event) => updateField("netConsumption", event.target.value)}
        />
        <FieldHint>{formHelpText.netConsumption}</FieldHint>
      </label>
      <label>
        工艺损耗
        <input
          inputMode="decimal"
          placeholder={fieldPlaceholders.decimal}
          value={form.processLoss}
          onChange={(event) => updateField("processLoss", event.target.value)}
        />
        <FieldHint>{formHelpText.processLoss}</FieldHint>
      </label>
      <label>
        有形损耗率
        <input
          inputMode="decimal"
          placeholder={fieldPlaceholders.lossRate}
          value={form.visibleLossRate}
          onChange={(event) => updateField("visibleLossRate", event.target.value)}
        />
        <FieldHint>{formHelpText.visibleLossRate}</FieldHint>
      </label>
      <label>
        无形损耗率
        <input
          inputMode="decimal"
          placeholder={fieldPlaceholders.lossRate}
          value={form.invisibleLossRate}
          onChange={(event) => updateField("invisibleLossRate", event.target.value)}
        />
        <FieldHint>{formHelpText.invisibleLossRate}</FieldHint>
      </label>
      <label>
        单耗状态
        <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label>
        工艺确认状态
        <select
          value={form.processConfirmationStatus}
          onChange={(event) => updateField("processConfirmationStatus", event.target.value)}
        >
          <option value="">请选择</option>
          <OptionList options={confirmationOptions} />
        </select>
      </label>
      <label>
        工艺确认人
        <select value={form.processConfirmedBy} onChange={(event) => updateField("processConfirmedBy", event.target.value)}>
          <option value="">未指定</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {formatUserOption(user)}
            </option>
          ))}
        </select>
        <FieldHint>{formHelpText.processConfirmedBy}</FieldHint>
      </label>
      <label>
        关务确认状态
        <select
          value={form.customsConfirmationStatus}
          onChange={(event) => updateField("customsConfirmationStatus", event.target.value)}
        >
          <option value="">请选择</option>
          <OptionList options={confirmationOptions} />
        </select>
      </label>
      <label>
        关务确认人
        <select value={form.customsConfirmedBy} onChange={(event) => updateField("customsConfirmedBy", event.target.value)}>
          <option value="">未指定</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {formatUserOption(user)}
            </option>
          ))}
        </select>
        <FieldHint>{formHelpText.customsConfirmedBy}</FieldHint>
      </label>
      <label className="checkbox-field project-checkbox">
        <input
          checked={form.submittedToCustoms}
          onChange={(event) => updateField("submittedToCustoms", event.target.checked)}
          type="checkbox"
        />
        是否已向海关申报
      </label>
      <label>
        海关申报日期
        <input
          disabled={!form.submittedToCustoms}
          type="date"
          value={form.customsSubmittedAt}
          onChange={(event) => updateField("customsSubmittedAt", event.target.value)}
        />
        <FieldHint>{formHelpText.customsSubmittedAt}</FieldHint>
      </label>
      <label className="wide-field">
        选择已有附件
        <select value={form.attachmentId} onChange={(event) => updateField("attachmentId", event.target.value)}>
          <option value="">不选择，仅填写附件说明</option>
          {attachments.map((attachment) => (
            <option key={attachment.id} value={attachment.id}>
              {formatAttachmentOption(attachment)}
            </option>
          ))}
        </select>
      </label>
      <label className="wide-field">
        计算依据附件说明
        <textarea
          placeholder="例如 单耗测算表 V1、工艺说明附件，或附件中心记录名称"
          value={form.calculationAttachmentNote}
          onChange={(event) => updateField("calculationAttachmentNote", event.target.value)}
        />
        <FieldHint>{formHelpText.relatedAttachment}</FieldHint>
      </label>
      <label className="wide-field">
        损耗原因说明
        <textarea
          placeholder="例如 烧结挥发、筛分粉尘、转运损耗等工艺环节造成"
          value={form.lossReason}
          onChange={(event) => updateField("lossReason", event.target.value)}
        />
        <FieldHint>{formHelpText.lossReason}</FieldHint>
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => updateField("remark", event.target.value)} />
      </label>

      <div className="reference-grid wide-field">
        {selectedMaterial ? (
          <ReferenceSummary
            title="料件提示"
            items={[
              { label: "料件类型", value: selectedMaterial.materialType },
              { label: "料件来源", value: selectedMaterial.materialSource },
              { label: "纳入手册", value: yesNo(selectedMaterial.includedInManual) },
            ]}
          />
        ) : null}
        {selectedProduct ? (
          <ReferenceSummary
            title="成品/中间品提示"
            items={[
              { label: "物料类型", value: selectedProduct.itemType },
              { label: "大小颗粒", value: selectedProduct.particleType },
              { label: "出口成品", value: yesNo(selectedProduct.isExportFinishedProduct) },
              { label: "纳入手册", value: yesNo(selectedProduct.includedInManual) },
            ]}
          />
        ) : null}
        {selectedManual?.involvesOutsourcedProcessing ? (
          <ReferenceSummary
            title="手册提示"
            items={[
              { label: "涉及外发加工", value: "是" },
              { label: "外发备案状态", value: selectedManual.outsourcedFilingStatus },
            ]}
          />
        ) : null}
        {selectedAttachment ? (
          <ReferenceSummary
            title="附件提示"
            items={[
              { label: "正式版", value: yesNo(selectedAttachment.isOfficial) },
              { label: "已提交海关", value: yesNo(selectedAttachment.submittedToCustoms) },
            ]}
          />
        ) : null}
      </div>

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

function ConsumptionTable({ consumptions, loading, onCopy, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载单耗列表</div>;
  if (!consumptions.length) return <div className="section-empty">暂无数据</div>;

  return <ul className="cu-versions" aria-label="单耗登记版本">
    {consumptions.map((item) => {
      const selected = item.id === selectedId;
      return <li key={item.id} className={selected ? "cu-version is-current" : "cu-version"}>
        <button className="cu-record-choice" type="button" aria-pressed={selected} onClick={() => onSelect(item, "review")}>
          <span className="cu-version-label"><b>{item.declarationVersion || "版本待补"}</b><span>{item.productItem?.code || item.productItem?.name || "产品待补"}</span></span>
          <strong>{item.material?.name || item.material?.code || "料件待补"}</strong>
          <small>{item.manual?.manualNo || item.manual?.unifiedNo || "手册待补"} · 单耗 {formatNumber(item.declaredUnitConsumption)}</small>
        </button>
        <div className="cu-row-actions">
          <button className="link-button" type="button" onClick={() => onSelect(item, "detail")}>详情</button>
          {onEdit && <button className="link-button" type="button" onClick={() => onEdit(item)}>编辑</button>}
          {onCopy && <button className="link-button" type="button" onClick={() => onCopy(item)}>复制</button>}
          {onDelete && <button className="link-button danger" type="button" onClick={() => onDelete(item)}>停用</button>}
        </div>
      </li>;
    })}
  </ul>;
}

function ConsumptionDetail({
  attachments,
  consumption,
  detail,
  loading,
  manuals,
  materials,
  onCopy,
  productItems,
  relatedAttachments,
}) {
  if (!consumption) {
    return (
      <section className="detail-panel" id="production-consumption-detail">
        <div className="section-empty">请选择一条单耗查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel" id="production-consumption-detail">
        <div className="section-state">正在加载单耗详情</div>
      </section>
    );
  }

  const current = detail || consumption;
  const manual = manuals.find((item) => item.id === current.manualId) || current.manual;
  const product = productItems.find((item) => item.id === current.productItemId) || current.productItem;
  const material = materials.find((item) => item.id === current.materialId) || current.material;
  const riskTips = buildConsumptionRiskTips(current, {
    attachments,
    manuals,
    materials,
    productItems,
    relatedAttachments,
  });

  return (
    <section className="detail-panel" id="production-consumption-detail">
      <div className="detail-header">
        <div>
          <p className="eyebrow">单耗详情</p>
          <h3>
            {formatProductOption(current.productItem)} / {formatMaterialOption(current.material)}
          </h3>
        </div>
        <div className="detail-actions">
          {onCopy && <button className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(current)} type="button">
            复制为新单耗
          </button>}
          <span className={`status-badge ${getStatusTone(current.status)}`}>{current.status}</span>
        </div>
      </div>

      <RiskTips tips={riskTips} />

      <div className="detail-grid">
        <div>
          <span>所属手册</span>
          <strong>{formatManualOption(current.manual) || current.manualId}</strong>
        </div>
        <div>
          <span>主管海关</span>
          <strong>{display(current.manual?.supervisingCustoms || manual?.supervisingCustoms)}</strong>
        </div>
        <div>
          <span>成品/中间品</span>
          <strong>{formatProductOption(current.productItem) || current.productItemId}</strong>
        </div>
        <div>
          <span>物料类型 / 大小颗粒</span>
          <strong>
            {display(product?.itemType)} / {display(product?.particleType)}
          </strong>
        </div>
        <div>
          <span>出口成品 / 纳入手册</span>
          <strong>
            {yesNo(product?.isExportFinishedProduct)} / {yesNo(product?.includedInManual)}
          </strong>
        </div>
        <div>
          <span>料件</span>
          <strong>{formatMaterialOption(current.material) || current.materialId}</strong>
        </div>
        <div>
          <span>料件类型 / 来源</span>
          <strong>
            {display(material?.materialType)} / {display(material?.materialSource)}
          </strong>
        </div>
        <div>
          <span>料件纳入手册</span>
          <strong>{yesNo(material?.includedInManual)}</strong>
        </div>
        <div>
          <span>申报单耗</span>
          <strong>{formatNumber(current.declaredUnitConsumption)}</strong>
        </div>
        <div>
          <span>净耗</span>
          <strong>{formatNumber(current.netConsumption)}</strong>
        </div>
        <div>
          <span>工艺损耗</span>
          <strong>{formatNumber(current.processLoss)}</strong>
        </div>
        <div>
          <span>有形 / 无形损耗率</span>
          <strong>
            {formatNumber(current.visibleLossRate)} / {formatNumber(current.invisibleLossRate)}
          </strong>
        </div>
        <div>
          <span>工艺确认</span>
          <strong>
            {current.processConfirmationStatus} / {current.processConfirmedUser?.name || "未指定"}
          </strong>
        </div>
        <div>
          <span>关务确认</span>
          <strong>
            {current.customsConfirmationStatus} / {current.customsConfirmedUser?.name || "未指定"}
          </strong>
        </div>
        <div>
          <span>申报版本</span>
          <strong>{current.declarationVersion}</strong>
        </div>
        <div>
          <span>海关申报</span>
          <strong>
            {yesNo(current.submittedToCustoms)} / {formatConsumptionDate(current.customsSubmittedAt)}
          </strong>
        </div>
      </div>

      {manual?.involvesOutsourcedProcessing ? (
        <div className="inline-warning">该手册涉及外发加工，请关注外发加工备案和物料流向说明。</div>
      ) : null}

      <div className="detail-note">
        <span>损耗原因说明</span>
        <p>{display(current.lossReason)}</p>
      </div>
      <div className="detail-note">
        <span>计算依据附件说明</span>
        <p>{display(current.calculationAttachmentNote)}</p>
      </div>
      <div className="detail-note">
        <span>关联附件台账</span>
        {relatedAttachments.length ? (
          <div className="compact-list">
            {relatedAttachments.map((attachment) => (
              <div className="compact-item" key={attachment.id}>
                <strong>{formatAttachmentOption(attachment)}</strong>
                <span>
                  正式版：{yesNo(attachment.isOfficial)} · 已提交海关：{yesNo(attachment.submittedToCustoms)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p>暂无关联附件台账</p>
        )}
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function ConsumptionManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo("action.common.create");
  const canEdit = canDo("action.common.edit");
  const canDisable = canDo("action.common.disable");
  const detailRequest = useRef(0);
  const listRequest = useRef(0);
  const canCopy = canDo("action.common.copyDraft");
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    productItemId: "",
    materialId: "",
    status: "",
    processConfirmStatus: "",
    customsConfirmStatus: "",
    declaredToCustoms: "",
    version: "",
  });
  const [page, setPage] = useState(1);
  const [consumptions, setConsumptions] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [manuals, setManuals] = useState([]);
  const [productItems, setProductItems] = useState([]);
  const [materials, setMaterials] = useState([]);
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const [attachments, setAttachments] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [selectedConsumption, setSelectedConsumption] = useState(null);
  const [view, setView] = useState(null);
  const [detail, setDetail] = useState(null);
  const [relatedAttachments, setRelatedAttachments] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  const attachmentOptions = useMemo(() => attachments.filter((item) => item.fileCategory === "单耗依据"), [attachments]);

  async function loadOptions() {
    try {
      const [manualData, productData, materialData, attachmentData, statusData] = await Promise.all([
        apiRequest("/manuals?page=1&pageSize=100"),
        apiRequest("/product-items?page=1&pageSize=100&status=启用"),
        apiRequest("/materials?page=1&pageSize=100&status=启用"),
        apiRequest("/attachments?page=1&pageSize=100"),
        apiRequest("/dictionaries/by-type/单耗状态"),
      ]);
      setManuals(manualData.items || []);
      setProductItems(productData.items || []);
      setMaterials(materialData.items || []);
      setAttachments(attachmentData.items || []);
      setStatusOptions(normalizeDictionaryItems(statusData));
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadConsumptions(nextPage = page) {
    const request = ++listRequest.current;
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        manualId: filters.manualId,
        productItemId: filters.productItemId,
        materialId: filters.materialId,
        status: filters.status,
        processConfirmStatus: filters.processConfirmStatus,
        customsConfirmStatus: filters.customsConfirmStatus,
        declaredToCustoms: filters.declaredToCustoms,
        version: filters.version,
      });
      const data = await apiRequest(`/consumptions${query}`);
      if (request !== listRequest.current) return;
      setConsumptions(data.items || []);
      mergeContextUsers((data.items || []).flatMap((item) => [item.processConfirmedBy, item.customsConfirmedBy, item.createdBy, item.updatedBy]));
      setTotal(data.total || 0);
    } catch (error) {
      if (request === listRequest.current) setListError(error.message || "单耗列表加载失败");
    } finally {
      if (request === listRequest.current) setListLoading(false);
    }
  }

  async function loadConsumptionDetail(consumption) {
    if (!consumption) return;
    const request = ++detailRequest.current;
    setSelectedConsumption(consumption);
    setDetail(null);
    setRelatedAttachments([]);
    setDetailLoading(true);
    setDetailError("");
    try {
      const [consumptionDetail, attachmentData] = await Promise.allSettled([
        apiRequest(`/consumptions/${consumption.id}`),
        apiRequest(`/attachments?entityType=Consumption&entityId=${consumption.id}&page=1&pageSize=100`),
      ]);
      if (request !== detailRequest.current) return;
      if (consumptionDetail.status === "rejected") throw consumptionDetail.reason;
      const item = consumptionDetail.value;
      setDetail(item);
      mergeContextUsers(item.processConfirmedBy, item.customsConfirmedBy, item.createdBy, item.updatedBy);
      if (attachmentData.status === "fulfilled") setRelatedAttachments(attachmentData.value.items || []);
      else setDetailError("附件台账未能读取，请稍后重试。");
    } catch (error) {
      if (request === detailRequest.current) setDetailError(error.message || "单耗详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
    return () => { detailRequest.current += 1; listRequest.current += 1; };
  }, []);

  useEffect(() => {
    if (consumptions.some((item) => item.id === selectedConsumption?.id)) return;
    if (consumptions[0]) { void loadConsumptionDetail(consumptions[0]); return; }
    detailRequest.current += 1;
    setSelectedConsumption(null);
    setDetail(null);
    setRelatedAttachments([]);
    setDetailLoading(false);
  }, [consumptions]);

  useEffect(() => {
    loadConsumptions(page);
  }, [
    page,
    filters.manualId,
    filters.productItemId,
    filters.materialId,
    filters.status,
    filters.processConfirmStatus,
    filters.customsConfirmStatus,
    filters.declaredToCustoms,
  ]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function selectFromList(item, destination) {
    if (item.id !== detail?.id) void loadConsumptionDetail(item);
    setView(destination);
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadConsumptions(1);
  }

  function openConsumptionModal(consumption) {
    if (consumption ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [consumption?.processConfirmedBy, consumption?.customsConfirmedBy] });
    setModal({
      mode: consumption ? "edit" : "create",
      item: consumption,
      form: consumption ? consumptionToForm(consumption) : createEmptyConsumptionForm(),
    });
  }

  function openConsumptionTemplate(templateKey) {
    if (!canCreate) return;
    if (!templateKey) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true });
    setModal({
      mode: "create",
      item: null,
      form: { ...createEmptyConsumptionForm(), ...applyBusinessTemplate("consumption", templateKey) },
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("consumption"),
    });
  }

  function openCopyConsumptionModal(consumption) {
    if (!canCopy) return;
    if (!consumption) return;
    if (!window.confirm(buildTemplateConfirmText("consumption"))) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [consumption.processConfirmedBy, consumption.customsConfirmedBy] });
    setModal({
      mode: "create",
      item: null,
      form: copyConsumptionAsDraft(consumption),
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("consumption"),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateConsumptionForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/consumptions/${modal.item.id}` : "/consumptions";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapConsumptionFormToPayload(modal.form, attachmentOptions),
      });
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "保存成功" : "新增成功"));
      setModal(null);
      await loadConsumptions(page);
      if (selectedConsumption) await loadConsumptionDetail(selectedConsumption);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteConsumption(consumption) {
    if (!canDisable) return;
    if (!window.confirm(`确认停用单耗 ${consumption.declarationVersion} 吗？停用后列表将不再显示。${getActionConfirmText("disableRecord")}`)) return;

    resetMessage();
    try {
      await apiRequest(`/consumptions/${consumption.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedConsumption?.id === consumption.id) {
        setSelectedConsumption(null);
        setDetail(null);
        setRelatedAttachments([]);
      }
      await loadConsumptions(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <div className="customer-page pr-page">
      <div className="page-heading with-actions">
        <div>

          <h2>单耗管理</h2>
          <p>选取登记版本，核对生产实耗、元素去向和委外交接凭据。</p>
        </div>
        <div className="action-row">
          {canCreate && <select
            className="template-select" aria-label="使用单耗模板"
            defaultValue=""
            onChange={(event) => {
              openConsumptionTemplate(event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">使用单耗模板</option>
            {getBusinessTemplates("consumption").map((template) => (
              <option key={template.key} value={template.key}>
                {template.label}
              </option>
            ))}
          </select>}
          {canCreate && <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openConsumptionModal()} type="button">
            新增单耗
          </button>}
        </div>
      </div>



      <StatusText error={listError || detailError} message={message} />

      <details className="filter-panel pr-filters"><summary>筛选单耗记录</summary>
        <form className="filter-form consumption-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="损耗原因、附件说明、版本"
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
            成品/中间品
            <select value={filters.productItemId} onChange={(event) => changeFilter("productItemId", event.target.value)}>
              <option value="">全部成品/中间品</option>
              {productItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatProductOption(item)}
                </option>
              ))}
            </select>
          </label>
          <label>
            料件
            <select value={filters.materialId} onChange={(event) => changeFilter("materialId", event.target.value)}>
              <option value="">全部料件</option>
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {formatMaterialOption(material)}
                </option>
              ))}
            </select>
          </label>
          <label>
            单耗状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            工艺确认
            <select
              value={filters.processConfirmStatus}
              onChange={(event) => changeFilter("processConfirmStatus", event.target.value)}
            >
              <option value="">全部</option>
              <OptionList options={confirmationOptions} />
            </select>
          </label>
          <label>
            关务确认
            <select
              value={filters.customsConfirmStatus}
              onChange={(event) => changeFilter("customsConfirmStatus", event.target.value)}
            >
              <option value="">全部</option>
              <OptionList options={confirmationOptions} />
            </select>
          </label>
          <label>
            海关申报
            <select value={filters.declaredToCustoms} onChange={(event) => changeFilter("declaredToCustoms", event.target.value)}>
              <option value="">全部</option>
              <option value="true">已申报</option>
              <option value="false">未申报</option>
            </select>
          </label>
          <label>
            申报版本
            <input
              placeholder="V1.0"
              value={filters.version}
              onChange={(event) => setFilters({ ...filters, version: event.target.value })}
            />
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </details>

      <section className="pr-ledger-layout">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>登记版本</h3>
            <span className="record-count">{listLoading ? "读取中" : listError ? "数量待核" : `共 ${total} 条`}</span>
          </div>
          <ConsumptionTable
            consumptions={consumptions}
            loading={listLoading}
            onCopy={canCopy ? openCopyConsumptionModal : null}
            onDelete={canDisable ? deleteConsumption : null}
            onEdit={canEdit ? openConsumptionModal : null}
            onSelect={selectFromList}
            selectedId={selectedConsumption?.id}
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

        <RecordDialog open={view === "review"} title="按生产批次复核单耗" onClose={() => setView(null)}>
          <div className="pr-page pr-full-review" id="consumption-batch-review" tabIndex={-1}>
          {detailLoading ? <p role="status">正在加载选中版本…</p> : detail ? (
            <LinkedProductionReview key={detail.id} standard={detail}
              material={materials.find((item) => item.id === detail.materialId) || detail.material}
              product={productItems.find((item) => item.id === detail.productItemId) || detail.productItem} />
          ) : <p>{selectedConsumption ? (detailError || "单耗详情尚未读取。") : "请选择一个单耗版本查看关联批次。"}</p>}
        </div>
        </RecordDialog>
        <RecordDialog open={view === "detail"} title="单耗登记详情" onClose={() => setView(null)}>
          <ConsumptionDetail
          attachments={attachments}
          consumption={selectedConsumption}
          detail={detail}
          loading={detailLoading}
          manuals={manuals}
          materials={materials}
          onCopy={canCopy ? openCopyConsumptionModal : null}
          productItems={productItems}
          relatedAttachments={relatedAttachments}
          />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑单耗" : "新增单耗"}>
          <form className="modal-form" onSubmit={submitModal}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <ConsumptionForm
              attachments={attachmentOptions}
              errors={formErrors}
              form={modal.form}
              manuals={manuals}
              materials={materials}
              productItems={productItems}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={statusOptions}
              users={users}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("saveConsumption")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
