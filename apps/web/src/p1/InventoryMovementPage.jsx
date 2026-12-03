import RecordDialog from "../components/RecordDialog.jsx";
import { LedgerOptionsNotice, useLedgerOptions } from "../options/useLedgerOptions";
import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, SlidersHorizontal, BookOpen } from "lucide-react";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import OperationalGuide from "../components/OperationalGuide";
import "./inventory-workbench.css";
import { buildQueryString } from "../customers/customer-utils.mjs";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import { usePermissions } from "../permissions/PermissionContext";
import { formatDate, formatQuantity, getItemKindLabel, getManualLabel, itemKindOptions } from "./manual-balance-utils.mjs";
import {
  createEmptyAdjustmentForm,
  formatDirection,
  formatMovementType,
  getMovementStatusClass,
  inventoryMovementToPatchForm,
  mapAdjustmentFormToPayload,
  mapInventoryMovementPatchToPayload,
  summarizeMovementItem,
  validateAdjustmentForm,
  validateMovementPatchForm,
} from "./inventory-movement-utils.mjs";

const PAGE_SIZE = 10;

const pageGuide = {
  tag: "结果汇总",
  purpose: "用于追溯某本手册下物料库存的增加和减少，查看每次数量变化来自哪张业务单据。",
  owner: "主要由仓库和关务查看，手工调整需说明原因。",
  impact: "进口入库、库存调整以及后续外发、生产、出口确认动作都会通过库存流水影响库存汇总和手册余额。",
  limitations:
    "当前普通流水由进口批次、外发加工、生产关务确认和出口出库确认动作生成；手工新增仅限调整且必须填写原因。业务异常提醒已在独立看板开放，本页不自动生成预警结论。",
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

function ManualSelect({ manuals, value, onChange, autoFocus, placeholder = "请选择手册" }) {
  return (
    <select autoFocus={autoFocus} value={value} onChange={(event) => onChange(event.target.value)}>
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

function ProductItemSelect({ productItems, value, onChange, placeholder = "请选择成品/中间品" }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {productItems.map((item) => (
        <option key={item.id} value={item.id}>
          {item.code} / {item.name}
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

function AdjustmentForm({ directionOptions, errors, form, manuals, materials, onWarehouseChange, productItems, setForm, storageLocations, warehouses }) {
  function update(field, value) {
    if (field === "itemKind") {
      setForm({
        ...form,
        itemKind: value,
        materialId: value === "material" ? form.materialId : "",
        productItemId: value === "product_item" ? form.productItemId : "",
      });
      onWarehouseChange?.(value);
      return;
    }
    if (field === "warehouseId") {
      const warehouse = warehouses.find((item) => item.id === value);
      setForm({
        ...form,
        warehouseId: value,
        storageLocationId: "",
        stockLocation: warehouse?.warehouseName || form.stockLocation,
      });
      return;
    }
    if (field === "storageLocationId") {
      const location = storageLocations.find((item) => item.id === value);
      setForm({
        ...form,
        storageLocationId: value,
        stockLocation: location?.locationName || form.stockLocation,
      });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        库存流水号
        <input value={form.movementNo} onChange={(event) => update("movementNo", event.target.value)} />
      </label>
      <label>
        所属手册
        <ManualSelect manuals={manuals} value={form.manualId} onChange={(value) => update("manualId", value)} />
      </label>
      <label>
        物料类型
        <select value={form.itemKind} onChange={(event) => update("itemKind", event.target.value)}>
          <OptionList options={itemKindOptions} />
        </select>
      </label>
      {form.itemKind === "material" ? (
        <label>
          料件
          <MaterialSelect materials={materials} value={form.materialId} onChange={(value) => update("materialId", value)} />
        </label>
      ) : (
        <label>
          成品/中间品
          <ProductItemSelect productItems={productItems} value={form.productItemId} onChange={(value) => update("productItemId", value)} />
        </label>
      )}
      <label>
        库存动作类型
        <input disabled value="调整" />
      </label>
      <label>
        库存方向
        <select value={form.direction} onChange={(event) => update("direction", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={directionOptions} />
        </select>
      </label>
      <label>
        数量
        <input min="0" type="number" value={form.quantity} onChange={(event) => update("quantity", event.target.value)} />
      </label>
      <label>
        单位
        <input value={form.unit} onChange={(event) => update("unit", event.target.value)} />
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
        动作时间
        <input type="date" value={form.movementAt} onChange={(event) => update("movementAt", event.target.value)} />
      </label>
      <label className="wide-field">
        调整原因
        <textarea
          placeholder="请说明为什么需要调整库存，例如盘点差异、历史数据修正。"
          value={form.adjustmentReason}
          onChange={(event) => update("adjustmentReason", event.target.value)}
        />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      <div className="field-help wide-field">普通进口入库流水应由进口批次确认入库自动生成，不建议手工新增。</div>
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

function MovementPatchForm({ errors, form, setForm }) {
  return (
    <div className="form-grid">
      <label>
        状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="">请选择</option>
          <option value="已确认">已确认</option>
          <option value="待确认">待确认</option>
          <option value="作废">作废</option>
        </select>
      </label>
      <label className="wide-field">
        调整原因
        <textarea value={form.adjustmentReason} onChange={(event) => setForm({ ...form, adjustmentReason: event.target.value })} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
      </label>
      <div className="field-help wide-field">已确认且影响手册余额的流水不允许直接改数量；如需排除影响，请将状态改为作废。</div>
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

function SummaryPanel({ filtersManualId, loading, summary }) {
  if (!filtersManualId) {
    return <div className="section-empty">请选择手册后查看库存汇总</div>;
  }
  if (loading) return <div className="section-state">正在加载库存汇总</div>;
  if (!summary.length) return <div className="section-empty">当前手册暂无库存汇总</div>;

  return (
    <div className="p1-summary-grid">
      {summary.map((item) => (
        <div className="p1-summary-card" key={`${item.itemKind}-${item.materialId || item.productItemId}-${item.unit || ""}`}>
          <span>{summarizeMovementItem(item)}</span>
          <strong>{formatQuantity(item.balanceQuantity)} <small>{item.unit || "单位待核"}</small></strong>
          <p>
            增加 {formatQuantity(item.increaseQuantity)} / 减少 {formatQuantity(item.decreaseQuantity)} {item.unit || "单位待核"}
          </p>
        </div>
      ))}
    </div>
  );
}

function InventoryMovementTable({ canEdit, canVoid, items, loading, onEdit, onSelect, onVoid, selectedId }) {
  if (loading) return <div className="section-state">正在加载库存流水列表</div>;
  if (!items.length) return <div className="section-empty">暂无数据</div>;

  return (
    <div className="table-wrap inventory-movement-table">
      <table className="data-table" aria-label="库存流水">
        <thead>
          <tr>
            <th>物料 / 流水号</th>
            <th>业务 / 来源</th>
            <th>收发数量</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td data-mobile="物料">
                <strong>{item.material?.name || item.productItem?.name || "物料待补"}</strong>
                <span className="movement-ref">{item.movementNo}</span>
              </td>
              <td data-mobile="动作">
                <span>{formatMovementType(item.movementType)}</span>
                <span className="movement-ref">{display(item.sourceNo)}</span>
              </td>
              <td data-mobile="数量">
                <span className="movement-amount" data-direction={item.direction}>
                  {item.direction === "增加" ? <ArrowDownLeft aria-hidden="true" /> : item.direction === "减少" ? <ArrowUpRight aria-hidden="true" /> : null}
                  {formatQuantity(item.quantity)}<small className="inventory-inline-unit">{item.unit || "单位待核"}</small>
                </span>
                <span className="movement-ref">{formatDirection(item.direction)} · {formatDate(item.movementAt)}</span>
              </td>
              <td data-mobile="状态">
                <span className={getMovementStatusClass(item.status)}>{item.status}</span>
              </td>
              <td data-mobile="操作">
                <div className="action-row">
                  <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  {canEdit ? <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(item)} type="button">
                    编辑
                  </button> : null}
                  {canVoid && item.status !== "作废" ? (
                    <button className={`link-button danger ${getActionButtonClassName("voidRecord")}`} onClick={() => onVoid(item)} type="button">
                      作废
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InventoryMovementDetail({ item, loading, canViewReversals }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条库存流水查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载库存流水详情</div>
      </section>
    );
  }

  const fields = [
    ["所属手册", getManualLabel(item.manual)],
    ["物料对象", summarizeMovementItem(item)],
    ["物料类型", getItemKindLabel(item.itemKind)],
    ["动作类型", item.movementType],
    ["方向", item.direction],
    ["数量", formatQuantity(item.quantity)],
    ["单位", item.unit],
    ["库存地点", item.stockLocation],
    ["仓库档案", item.warehouse ? `${item.warehouse.warehouseCode} / ${item.warehouse.warehouseName}` : display(item.warehouseNameSnapshot)],
    ["货位档案", item.storageLocation ? `${item.storageLocation.locationCode} / ${item.storageLocation.locationName}` : display(item.storageLocationNameSnapshot)],
    ["来源模块", item.sourceModule],
    ["来源单号", display(item.sourceNo)],
    ["动作时间", formatDate(item.movementAt)],
    ["确认人", item.confirmedBy?.name || "-"],
    ["确认时间", formatDate(item.confirmedAt)],
    ["影响手册余额", item.affectsManualBalance ? "是" : "否"],
  ];

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <p className="eyebrow">库存流水详情</p>
          <h3>{item.movementNo}</h3>
        </div>
        <span className={getMovementStatusClass(item.status)}>{item.status}</span>
      </div>
      {canViewReversals && item.status === "已确认" && item.affectsManualBalance && (
        <a className="ghost-button compact" href={`#/p1-inventory-reversals?${new URLSearchParams({ originalInventoryMovementId: item.id })}`}>
          查看本笔冲正记录
        </a>
      )}
      <div className="detail-grid">
        {fields.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="detail-note">
        <span>调整原因</span>
        <p>{display(item.adjustmentReason)}</p>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(item.remark)}</p>
      </div>
    </section>
  );
}

const optionSources = {
  manuals: { label: "手册", path: "/manuals?pageSize=100" },
  materials: { label: "料件", path: "/materials?pageSize=100" },
  productItems: { label: "成品", path: "/product-items?pageSize=100" },
  movementTypeOptions: "库存动作类型",
  directionOptions: "库存方向",
};

export default function InventoryMovementPage() {
  const { options, optionError, reloadOptions } = useLedgerOptions(optionSources);
  const { manuals, materials, productItems, movementTypeOptions, directionOptions } = options;
  const { canDo, canViewPage } = usePermissions();
  const [detailOpen, setDetailOpen] = useState(false);
  const [filterMode, setFilterMode] = useState(null);
  const latestDetail = useRef(0);
  const latestList = useRef(0);
  const latestSummary = useRef(0);
  const canAdjust = canDo("action.inventory.adjustment");
  const canVoid = canDo("action.inventory.voidMovement");
  const warehouseOptions = useLazyReferenceOptions({
    readPermission: "page.warehouses",
    requestPath: "/warehouses?pageSize=100",
    resourceKey: "仓库",
  });
  const storageLocationOptions = useLazyReferenceOptions({
    readPermission: "page.storage-locations",
    requestPath: (warehouseId) => warehouseId ? `/storage-locations?pageSize=100&warehouseId=${encodeURIComponent(warehouseId)}` : "",
    resourceKey: "货位",
  });
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    itemKind: "",
    materialId: "",
    productItemId: "",
    movementType: "",
    direction: "",
    sourceModule: "",
    sourceNo: "",
    stockLocation: "",
    status: "",
    dateFrom: "",
    dateTo: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);


  async function loadItems(nextPage = page) {
    const request = ++latestList.current;
    setListLoading(true);
    setError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...filters });
      const data = await apiRequest(`/p1/inventory-movements${query}`);
      if (request !== latestList.current) return;
      warehouseOptions.mergeContextOptions((data.items || []).map((item) => item.warehouse));
      storageLocationOptions.mergeContextOptions((data.items || []).map((item) => item.storageLocation));
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (loadError) {
      if (request !== latestList.current) return;
      setItems([]);
      setTotal(0);
      setError(loadError.message || "库存流水列表加载失败");
    } finally {
      if (request === latestList.current) setListLoading(false);
    }
  }

  async function loadSummary(manualId = filters.manualId) {
    const request = ++latestSummary.current;
    setSummary([]);
    if (!manualId) {
      setSummaryLoading(false);
      return;
    }
    setSummaryLoading(true);
    try {
      const data = await apiRequest(`/p1/inventory-movements/summary/by-item${buildQueryString({ manualId })}`);
      if (request === latestSummary.current) setSummary(data.items || []);
    } catch (loadError) {
      if (request === latestSummary.current) setError(loadError.message || "库存汇总加载失败");
    } finally {
      if (request === latestSummary.current) setSummaryLoading(false);
    }
  }

  async function loadDetail(item) {
    if (!item) return;
    const requestId = ++latestDetail.current;
    setSelectedItem(item);
    setDetailLoading(true);
    try {
      const detail = await apiRequest(`/p1/inventory-movements/${item.id}`);
      if (requestId !== latestDetail.current) return;
      warehouseOptions.mergeContextOptions(detail.warehouse);
      storageLocationOptions.mergeContextOptions(detail.storageLocation);
      setSelectedItem(detail);
    } catch (loadError) {
      if (requestId === latestDetail.current) setError(loadError.message || "库存流水详情加载失败");
    } finally {
      if (requestId === latestDetail.current) setDetailLoading(false);
    }
  }


  useEffect(() => {
    ++latestDetail.current;
    setSelectedItem(null);
    setDetailLoading(false);
    loadItems(page);
  }, [
    page,
    filters.manualId,
    filters.itemKind,
    filters.materialId,
    filters.productItemId,
    filters.movementType,
    filters.direction,
    filters.status,
  ]);

  useEffect(() => {
    loadSummary(filters.manualId);
  }, [filters.manualId]);

  function changeFilter(field, value) {
    setFilters((current) => {
      const next = { ...current, [field]: value };
      if (field === "itemKind") {
        next.materialId = value === "product_item" ? "" : next.materialId;
        next.productItemId = value === "material" ? "" : next.productItemId;
      }
      return next;
    });
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setFilterMode(null);
    ++latestDetail.current;
    setSelectedItem(null);
    setDetailLoading(false);
    setPage(1);
    loadItems(1);
    loadSummary(filters.manualId);
  }

  function openAdjustmentModal() {
    if (!canAdjust) return;
    setFormErrors([]);
    setModal({ type: "adjustment", form: createEmptyAdjustmentForm() });
    void warehouseOptions.ensureOptions({ allowed: canAdjust });
  }

  function openPatchModal(item, forceVoid = false) {
    if (forceVoid ? !canVoid : !canAdjust) return;
    setFormErrors([]);
    setModal({
      type: "patch",
      item,
      form: {
        ...inventoryMovementToPatchForm(item),
        status: forceVoid ? "作废" : item.status,
      },
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors = modal.type === "adjustment" ? validateAdjustmentForm(modal.form) : validateMovementPatchForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    setError("");
    try {
      if (modal.type === "adjustment") {
        await apiRequest("/p1/inventory-movements", {
          method: "POST",
          body: mapAdjustmentFormToPayload(modal.form),
        });
        setMessage("库存调整流水已新增，手册余额已重算");
      } else {
        await apiRequest(`/p1/inventory-movements/${modal.item.id}`, {
          method: "PATCH",
          body: mapInventoryMovementPatchToPayload(modal.form),
        });
        setMessage(modal.form.status === "作废" ? "库存流水已作废，手册余额已重算" : "库存流水已更新");
      }
      const itemId = modal.item?.id;
      setModal(null);
      await loadItems(page);
      await loadSummary(filters.manualId);
      if (itemId && selectedItem?.id === itemId) await loadDetail(selectedItem);
    } catch (saveError) {
      setFormErrors([saveError.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="customer-page inventory-workbench">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">仓库 / 收发追溯</p>
          <h2>库存流水</h2>
        </div>
        {canAdjust ? <button className={`primary-button compact ${getActionButtonClassName("saveInventoryAdjustment")}`} onClick={openAdjustmentModal} type="button">
          新增调整
        </button> : null}
      </div>

      <StatusText error={error} message={message} />
      <LedgerOptionsNotice error={optionError} onRetry={reloadOptions} />

      <div className="inventory-toolbar">
        <div className="filter-panel inventory-filter">
          <button className="inventory-summary-link" type="button" aria-haspopup="dialog" onClick={() => setFilterMode("all")}><SlidersHorizontal size={16} aria-hidden="true" />筛选库存流水</button>
          <RecordDialog open={Boolean(filterMode)} title="筛选库存流水" onClose={() => setFilterMode(null)}>
          <form className="filter-form p1-filter-form" onSubmit={applySearch}>
            <label>
              关键词
              <input
                placeholder="流水号、来源单号、地点、备注"
                value={filters.keyword}
                onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
              />
            </label>
            <label>
              所属手册
              <ManualSelect autoFocus={filterMode === "manual"} manuals={manuals} value={filters.manualId} onChange={(value) => changeFilter("manualId", value)} placeholder="全部手册" />
            </label>
            <label>
              物料类型
              <select value={filters.itemKind} onChange={(event) => changeFilter("itemKind", event.target.value)}>
                <option value="">全部类型</option>
                <OptionList options={itemKindOptions} />
              </select>
            </label>
            <label>
              料件
              <MaterialSelect materials={materials} value={filters.materialId} onChange={(value) => changeFilter("materialId", value)} placeholder="全部料件" />
            </label>
            <label>
              成品/中间品
              <ProductItemSelect
                productItems={productItems}
                value={filters.productItemId}
                onChange={(value) => changeFilter("productItemId", value)}
                placeholder="全部成品/中间品"
              />
            </label>
            <label>
              动作类型
              <select value={filters.movementType} onChange={(event) => changeFilter("movementType", event.target.value)}>
                <option value="">全部动作</option>
                <OptionList options={movementTypeOptions} />
              </select>
            </label>
            <label>
              方向
              <select value={filters.direction} onChange={(event) => changeFilter("direction", event.target.value)}>
                <option value="">全部方向</option>
                <OptionList options={directionOptions} />
              </select>
            </label>
            <label>
              来源模块
              <input value={filters.sourceModule} onChange={(event) => setFilters({ ...filters, sourceModule: event.target.value })} />
            </label>
            <label>
              来源单号
              <input value={filters.sourceNo} onChange={(event) => setFilters({ ...filters, sourceNo: event.target.value })} />
            </label>
            <label>
              库存地点
              <input value={filters.stockLocation} onChange={(event) => setFilters({ ...filters, stockLocation: event.target.value })} />
            </label>
            <label>
              状态
              <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
                <option value="">全部状态</option>
                <option value="已确认">已确认</option>
                <option value="待确认">待确认</option>
                <option value="作废">作废</option>
              </select>
            </label>
            <label>
              日期起
              <input type="date" value={filters.dateFrom} onChange={(event) => setFilters({ ...filters, dateFrom: event.target.value })} />
            </label>
            <label>
              日期止
              <input type="date" value={filters.dateTo} onChange={(event) => setFilters({ ...filters, dateTo: event.target.value })} />
            </label>
            <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
              搜索
            </button>
          </form>
          </RecordDialog>
        </div>

        {!filters.manualId && (
          <button className="inventory-summary-link" type="button" aria-haspopup="dialog" onClick={() => setFilterMode("manual")}><BookOpen size={16} aria-hidden="true" />选手册看汇总</button>
        )}
      </div>

      {filters.manualId && (
        <section className="list-panel">
          <div className="subsection-header"><h3>按物料汇总</h3><span className="record-count">按当前手册、物料及单位统计</span></div>
          <SummaryPanel filtersManualId={filters.manualId} loading={summaryLoading} summary={summary} />
        </section>
      )}

      <section className="movement-layout">
        <div className="list-panel inventory-list">
          <div className="subsection-header movement-list-heading">
            <h3>库存流水列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <InventoryMovementTable
            canEdit={canAdjust}
            canVoid={canVoid}
            items={items}
            loading={listLoading}
            onEdit={(item) => openPatchModal(item)}
            onSelect={(item) => { setDetailOpen(true); void loadDetail(item); }}
            onVoid={(item) => openPatchModal(item, true)}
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
        <RecordDialog open={detailOpen} title="库存流水详情" onClose={() => setDetailOpen(false)}>
          {selectedItem ? <InventoryMovementDetail item={selectedItem} loading={detailLoading} canViewReversals={canViewPage("p1-inventory-reversals")} /> : null}
        </RecordDialog>
      </section>

      <OperationalGuide title="库存变动与手工调整说明" content={pageGuide} />

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.type === "adjustment" ? "新增库存调整" : "编辑库存流水"}>
          <form className="modal-form" onSubmit={submitModal}>
            {modal.type === "adjustment" ? (
              <>
                <div className="action-warning-box action-inventory-warning">
                  保存调整流水会影响库存汇总和手册余额，必须填写调整原因；普通业务流水应由进口、外发、生产或出口确认动作生成。
                </div>
                <ReferenceOptionsNotice
                  canLoadDirectory={warehouseOptions.canLoadDirectory}
                  error={warehouseOptions.error}
                  label="仓库"
                  loading={warehouseOptions.loading}
                  onRetry={() => warehouseOptions.ensureOptions({ allowed: canAdjust })}
                />
                {modal.form.warehouseId ? <ReferenceOptionsNotice
                  canLoadDirectory={storageLocationOptions.canLoadDirectory}
                  error={storageLocationOptions.error}
                  label="货位"
                  loading={storageLocationOptions.loadingScopes.includes(modal.form.warehouseId)}
                  onRetry={() => storageLocationOptions.ensureOptions({ allowed: canAdjust, scopeKey: modal.form.warehouseId })}
                /> : null}
              </>
            ) : null}
            {modal.type === "patch" && modal.form.status === "作废" ? (
              <div className="action-warning-box action-danger-warning">{getActionConfirmText("voidRecord")}</div>
            ) : null}
            {modal.type === "adjustment" ? (
              <AdjustmentForm
                directionOptions={directionOptions}
                errors={formErrors}
                form={modal.form}
                manuals={manuals}
                materials={materials}
                onWarehouseChange={(warehouseId) => {
                  if (warehouseId) void storageLocationOptions.ensureOptions({ allowed: canAdjust, scopeKey: warehouseId });
                }}
                productItems={productItems}
                setForm={(form) => setModal({ ...modal, form })}
                storageLocations={storageLocationOptions.options}
                warehouses={warehouseOptions.options}
              />
            ) : (
              <MovementPatchForm
                errors={formErrors}
                form={modal.form}
                setForm={(form) => setModal({ ...modal, form })}
              />
            )}
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button
                className={`primary-button ${
                  modal.type === "adjustment"
                    ? getActionButtonClassName("saveInventoryAdjustment")
                    : modal.form.status === "作废"
                      ? getActionButtonClassName("voidRecord")
                      : getActionButtonClassName("saveRecord")
                }`}
                disabled={saving}
                type="submit"
              >
                {saving
                  ? "保存中"
                  : modal.type === "adjustment"
                    ? "保存调整流水并重算手册余额"
                    : modal.form.status === "作废"
                      ? "作废流水并重算手册余额"
                      : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
