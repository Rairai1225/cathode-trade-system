import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import {
  PROCUREMENT_CALCULATION_BOUNDARY_TEXT,
  PROCUREMENT_CALCULATION_MODE_OPTIONS,
  createProcurementCalculationForm,
  formatCalculationQuantity,
  getProcurementCalculationActionPermission,
  getProcurementCalculationRiskClass,
  mapProcurementCalculationFormToPayload,
  summarizeProcurementCalculationResult,
  validateProcurementCalculationForm,
} from "./procurement-calculation-utils.mjs";

function display(value) {
  return value || "-";
}

function optionLabel(item, fields) {
  return fields.map((field) => item?.[field]).filter(Boolean).join(" / ") || item?.name || item?.id;
}

function SelectField({ disabled = false, label, onChange, options, renderLabel, placeholder = "请选择", value }) {
  return (
    <label>
      {label}
      <select disabled={disabled} value={value || ""} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((item) => (
          <option key={item.id || item.value || item} value={item.id || item.value || item}>
            {renderLabel ? renderLabel(item) : item.label || item}
          </option>
        ))}
      </select>
    </label>
  );
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function SummaryCards({ result }) {
  const summary = summarizeProcurementCalculationResult(result);
  return (
    <div className="p1-summary-grid compact">
      <div className="p1-summary-card"><span>需求行数</span><strong>{summary.demandLineCount || summary.itemCount || 0}</strong></div>
      <div className="p1-summary-card"><span>涉及料件</span><strong>{summary.materialCount || 0}</strong></div>
      <div className="p1-summary-card"><span>预计需求</span><strong>{formatCalculationQuantity(summary.requiredQuantityTotal)}</strong></div>
      <div className="p1-summary-card"><span>当前库存</span><strong>{formatCalculationQuantity(summary.currentStockTotal)}</strong></div>
      <div className="p1-summary-card"><span>在途数量</span><strong>{formatCalculationQuantity(summary.inTransitTotal)}</strong></div>
      <div className="p1-summary-card"><span>报关未入库</span><strong>{formatCalculationQuantity(summary.declaredNotInboundTotal)}</strong></div>
      <div className="p1-summary-card"><span>建议采购</span><strong>{formatCalculationQuantity(summary.suggestedPurchaseTotal)}</strong></div>
      <div className="p1-summary-card"><span>国产物料建议量</span><strong>{formatCalculationQuantity(summary.suggestedDomesticPurchaseTotal)}</strong></div>
      <div className="p1-summary-card"><span>高 / 中风险</span><strong>{summary.highRiskCount || 0} / {summary.mediumRiskCount || 0}</strong></div>
    </div>
  );
}

function CalculationForm({ canPreview, form, options, setForm, submitting, onSubmit }) {
  function update(field, value) {
    const next = { ...form, [field]: value };
    if (field === "salesOrderId") {
      const order = options.salesOrders.find((item) => item.id === value);
      if (order?.manualId) next.manualId = order.manualId;
    }
    if (field === "productItemId") {
      const product = options.productItems.find((item) => item.id === value);
      if (product?.unit && !next.unit) next.unit = product.unit;
    }
    setForm(next);
  }

  return (
    <form className="filter-form" onSubmit={onSubmit}>
      <SelectField
        label="测算方式"
        options={PROCUREMENT_CALCULATION_MODE_OPTIONS}
        renderLabel={(item) => item.label}
        value={form.mode}
        onChange={(value) => update("mode", value)}
      />
      {form.mode === "salesOrder" ? (
        <SelectField
          label="销售订单"
          options={options.salesOrders}
          placeholder="请选择销售订单"
          renderLabel={(item) => optionLabel(item, ["orderNo", "buyerName", "destinationCountryOrRegion"])}
          value={form.salesOrderId}
          onChange={(value) => update("salesOrderId", value)}
        />
      ) : null}
      {form.mode === "manualProduct" ? (
        <>
          <SelectField
            label="手册"
            options={options.manuals}
            placeholder="请选择手册"
            renderLabel={(item) => optionLabel(item, ["manualNo", "unifiedNo"])}
            value={form.manualId}
            onChange={(value) => update("manualId", value)}
          />
          <SelectField
            label="成品 / 中间品"
            options={options.productItems}
            placeholder="请选择成品"
            renderLabel={(item) => `${optionLabel(item, ["code", "name"])}${item.isExportFinishedProduct ? " / 出口成品" : ""}`}
            value={form.productItemId}
            onChange={(value) => update("productItemId", value)}
          />
          <label>
            目标成品数量
            <input value={form.targetQuantity} onChange={(event) => update("targetQuantity", event.target.value)} placeholder="请输入数量" />
          </label>
        </>
      ) : null}
      <label>
        安全余量
        <input value={form.safetyBufferQuantity} onChange={(event) => update("safetyBufferQuantity", event.target.value)} />
      </label>
      <label className="checkbox-field">
        <input
          checked={form.confirmedConsumptionOnly}
          onChange={(event) => update("confirmedConsumptionOnly", event.target.checked)}
          type="checkbox"
        />
        只使用已确认单耗
      </label>
      <label className="checkbox-field">
        <input checked={form.includeInTransit} onChange={(event) => update("includeInTransit", event.target.checked)} type="checkbox" />
        纳入进口采购 / 在途
      </label>
      <label className="checkbox-field">
        <input
          checked={form.includeDeclaredNotInbound}
          onChange={(event) => update("includeDeclaredNotInbound", event.target.checked)}
          type="checkbox"
        />
        纳入已报关未入库
      </label>
      <button className="primary-button" disabled={!canPreview || submitting} title={!canPreview ? "当前角色无权执行该操作" : ""} type="submit">
        {submitting ? "测算中" : "执行测算"}
      </button>
    </form>
  );
}

function ResultTable({ items }) {
  if (!items?.length) return <div className="empty-state">暂无料件需求明细，请先选择条件并执行测算。</div>;
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>料件</th>
            <th>HS 编码</th>
            <th>对应成品</th>
            <th>成品需求</th>
            <th>单耗</th>
            <th>预计需求</th>
            <th>当前库存</th>
            <th>在途</th>
            <th>报关未入库</th>
            <th>安全余量</th>
            <th>建议采购</th>
            <th>风险</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{display(item.materialCode)}</strong>
                <span>{display(item.materialName)}</span>
              </td>
              <td>{display(item.hsCode)}</td>
              <td>{display(item.productName || item.productCode)}</td>
              <td>{formatCalculationQuantity(item.productDemandQuantity)} {item.unit}</td>
              <td>
                {formatCalculationQuantity(item.unitConsumption, 6)}
                <div className="muted-text">{item.consumptionBasis} / {item.confirmationLevel}</div>
              </td>
              <td>{formatCalculationQuantity(item.requiredQuantity)}</td>
              <td>{formatCalculationQuantity(item.currentStockQuantity)}</td>
              <td>{formatCalculationQuantity(item.inTransitQuantity)}</td>
              <td>{formatCalculationQuantity(item.declaredNotInboundQuantity)}</td>
              <td>{formatCalculationQuantity(item.safetyBufferQuantity)}</td>
              <td><strong>{formatCalculationQuantity(item.suggestedPurchaseQuantity)}</strong></td>
              <td>
                <span className={getProcurementCalculationRiskClass(item.riskLevel)}>{item.riskLevel}</span>
                <div className="muted-text">{item.riskNote}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DomesticProjectMaterialTable({ items }) {
  if (!items?.length) return <div className="empty-state">暂无国产项目物料需求。若需要展示国产锰料，请先在项目物料清单中维护预计单位用量。</div>;
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>国产物料</th>
            <th>管控属性</th>
            <th>对应成品</th>
            <th>成品需求</th>
            <th>预计单位用量</th>
            <th>损耗率</th>
            <th>预计需求</th>
            <th>安全余量</th>
            <th>国产建议采购量</th>
            <th>边界</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{display(item.materialCode)}</strong>
                <span>{display(item.materialName)}</span>
              </td>
              <td>
                <span className="status-badge success">{display(item.materialControlType)}</span>
                <div className="muted-text">{display(item.sourceType)}</div>
              </td>
              <td>{display(item.productName || item.productCode)}</td>
              <td>{formatCalculationQuantity(item.productDemandQuantity)} {item.unit}</td>
              <td>{formatCalculationQuantity(item.estimatedUnitConsumption, 6)}</td>
              <td>{formatCalculationQuantity(item.estimatedLossRate, 4)}</td>
              <td>{formatCalculationQuantity(item.estimatedRequirementQuantity)}</td>
              <td>{formatCalculationQuantity(item.safetyBufferQuantity)}</td>
              <td><strong>{formatCalculationQuantity(item.suggestedDomesticPurchaseQuantity)}</strong></td>
              <td>
                <span className={getProcurementCalculationRiskClass(item.riskLevel)}>{item.riskLevel}</span>
                <div className="muted-text">{item.boundaryNote}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ProcurementCalculationPage() {
  const { canDo } = usePermissions();
  const canPreview = canDo(getProcurementCalculationActionPermission("preview"));
  const [form, setForm] = useState(() => createProcurementCalculationForm());
  const [options, setOptions] = useState({ salesOrders: [], manuals: [], productItems: [] });
  const [result, setResult] = useState(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadOptions() {
      setLoadingOptions(true);
      setError("");
      try {
        const [salesOrders, manuals, productItems] = await Promise.all([
          apiRequest("/sales-orders?pageSize=100"),
          apiRequest("/manuals?pageSize=100"),
          apiRequest("/product-items?pageSize=200"),
        ]);
        if (!cancelled) {
          setOptions({
            salesOrders: salesOrders.items || [],
            manuals: manuals.items || [],
            productItems: productItems.items || [],
          });
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || "加载测算选项失败");
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    }
    loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  const formErrors = useMemo(() => validateProcurementCalculationForm(form), [form]);

  async function handleSubmit(event) {
    event.preventDefault();
    setAttempted(true);
    setError("");
    setMessage("");
    if (!canPreview) {
      setError("当前角色无权执行该操作");
      return;
    }
    if (formErrors.length) {
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiRequest("/procurement-calculations/preview", {
        method: "POST",
        body: mapProcurementCalculationFormToPayload(form),
      });
      setResult(data);
      setResultOpen(true);
      setMessage("测算完成。结果仅用于内部采购准备参考。");
    } catch (submitError) {
      setError(submitError.message || "采购量测算失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page-stack">
      <PageGuide {...pageGuideContent.procurementCalculations} />

      <section className="module-surface">
        <div className="section-heading">
          <div>
            <h3>测算条件</h3>
            <p>选择销售订单，或直接选择手册、成品和目标数量进行只读测算。</p>
          </div>
          <span className="status-badge">只读测算</span>
        </div>
        <CalculationForm
          canPreview={canPreview}
          form={form}
          onSubmit={handleSubmit}
          options={options}
          setForm={setForm}
          submitting={loadingOptions || submitting}
        />
        {attempted && formErrors.length ? (
          <div className="form-error" role="alert">
            {formErrors.map((item) => (
              <div key={item}>{item}</div>
            ))}
          </div>
        ) : null}
        <StatusText error={error} message={message} />
      </section>

      {result ? (
        <RecordDialog open={resultOpen} title="测算结果汇总" onClose={() => setResultOpen(false)}>
          <section className="module-surface">
            <div className="section-heading">
              <div>
                <h3>测算结果汇总</h3>
                <p>根据当前数据实时计算，不保存快照，不反写任何业务数据。</p>
              </div>
              <span className="status-badge">{String(result.generatedAt || "").slice(0, 10) || "实时"}</span>
            </div>
            <SummaryCards result={result} />
          </section>

          <section className="module-surface">
            <div className="section-heading">
              <div>
                <h3>料件需求明细</h3>
                <p>展示单耗反推、库存、在途、报关未入库和建议采购量。</p>
              </div>
            </div>
            <ResultTable items={result.items || []} />
          </section>

          <section className="module-surface">
            <div className="section-heading">
              <div>
                <h3>国产项目物料需求提示</h3>
                <p>国产锰料等非保税项目物料单独展示，不混入保税料件建议采购量。</p>
              </div>
              <span className="status-badge success">非保税参考</span>
            </div>
            <DomesticProjectMaterialTable items={result.domesticProjectMaterials || []} />
          </section>

          <section className="module-surface">
            <div className="section-heading">
              <div>
                <h3>风险提示</h3>
                <p>仅提示人工复核，不自动生成风险事项。</p>
              </div>
            </div>
            {result.risks?.length ? (
              <div className="risk-panel">
                <ul>
                  {result.risks.map((risk, index) => (
                    <li key={`${risk.level}-${risk.message}-${index}`}>
                      <span className={getProcurementCalculationRiskClass(risk.level)}>{risk.level}</span>
                      {risk.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="empty-state">当前测算未发现明显风险。</div>
            )}
          </section>

          <section className="module-surface">
            <div className="section-heading">
              <div>
                <h3>数据来源和边界</h3>
                <p>便于采购、关务、业务和管理层理解本次测算口径。</p>
              </div>
            </div>
            <ul className="plain-list">
              {(result.sourceNotes || []).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <div className="action-boundary-note">{result.boundaryNote || PROCUREMENT_CALCULATION_BOUNDARY_TEXT}</div>
          </section>
        </RecordDialog>
      ) : (
        <section className="module-surface empty-state">
          请选择销售订单或手册成品条件后执行测算。第一版不会保存测算快照，也不会自动生成采购订单。
        </section>
      )}
    </section>
  );
}
