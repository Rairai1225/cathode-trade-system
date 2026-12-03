import RecordDialog from "../components/RecordDialog.jsx";
import { useState } from "react";
import { apiRequest } from "../api";
import WriteActionButton from "../permissions/WriteActionButton";
import { formatDate, getProductItemLabel } from "./outsourcing-utils.mjs";
import "./return-plan.css";

const meanings = {
  review: "待核对",
  pending: "待返",
  complete: "已足额返还",
};

function Quantity({ label, value, unit, emphasis = false }) {
  return (
    <div className={emphasis ? "os-plan-remaining" : ""}>
      <dt>{label}</dt>
      <dd>
        {value == null ? (
          "待核"
        ) : (
          <>
            {value} <small>{unit}</small>
          </>
        )}
      </dd>
    </div>
  );
}

export default function ReturnPlanSection({ order, productItems, onChange }) {
  const reconciliation = order.returnReconciliation;
  const rows = reconciliation?.rows || [];
  const closed = reconciliation?.status === "closed";
  const posted = [
    ...(order.issueItems || []),
    ...(order.returnItems || []),
  ].some((item) => item.inventoryMovementId);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const path = `/p1/outsourcing-orders/${order.id}/return-plans`;

  function openForm(row) {
    setError("");
    setForm({
      id: row?.id || "",
      productItemId: row?.productItemId || "",
      expectedQuantity: row?.expectedQuantity ?? "",
      unit: row?.unit || "",
    });
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !form) return;
    setBusy(true);
    setError("");
    try {
      const { id, productItemId, expectedQuantity, unit } = form;
      await apiRequest(id ? `${path}/${id}` : path, {
        method: id ? "PATCH" : "POST",
        body: { productItemId, expectedQuantity, unit: unit.trim() },
      });
      setForm(null);
      await onChange("返还约定已保存", order.id);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row) {
    if (
      busy ||
      !window.confirm(
        `停用 ${getProductItemLabel(row.productItem)} 的返还约定？`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`${path}/${row.id}`, { method: "DELETE" });
      await onChange("返还约定已停用", order.id);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const availableProducts = productItems.filter(
    (product) =>
      product.status !== "停用" &&
      !rows.some(
        (row) => row.productItemId === product.id && row.id !== form?.id,
      ),
  );
  if (
    form?.id &&
    !availableProducts.some((product) => product.id === form.productItemId)
  ) {
    const selected = rows.find((row) => row.id === form.id)?.productItem;
    if (selected) availableProducts.unshift(selected);
  }
  return (
    <section className="os-plan" aria-label="约定返还核对">
      <div className="os-plan-heading">
        <div>
          <h4>约定返还核对</h4>
          <p className="os-plan-context">
            <span>{order.outsourcingNo}</span>
            <span>
              {order.expectedReturnDate ? (
                <>
                  约定返还日{" "}
                  <time dateTime={formatDate(order.expectedReturnDate)}>
                    {formatDate(order.expectedReturnDate)}
                  </time>
                </>
              ) : (
                "约定返还日待补"
              )}
            </span>
          </p>
        </div>
        {closed && <span className="status-badge">已终止</span>}
        {reconciliation && !closed && !form && (
          <WriteActionButton
            permission="action.common.create"
            className="ghost-button compact"
            onClick={() => openForm()}
            type="button"
          >
            新增返还约定
          </WriteActionButton>
        )}
      </div>
      {!reconciliation && (
        <p className="os-plan-notice">返还核对结果暂未取得，请刷新详情。</p>
      )}
      {reconciliation?.status === "missing_plan" &&
        !reconciliation.issues?.length && (
          <p className="os-plan-notice">请补录约定的中间品、应返数量和单位。</p>
        )}
      {rows.map((row) => {
        const state =
          row.status === "pending" && reconciliation.isDue
            ? "到期待返"
            : meanings[row.status] || "待核对";
        return (
          <article key={row.id} className="os-plan-item">
            <div className="os-plan-item-heading">
              <div>
                <strong>{row.productItem?.name || "返还品待核"}</strong>
                <small>{row.productItem?.code}</small>
              </div>
              {!closed && (
                <span className={"os-plan-state os-plan-state-" + row.status}>
                  {state}
                </span>
              )}
            </div>
            <dl className="os-plan-quantities">
              <Quantity
                label="约定应返"
                value={row.expectedQuantity}
                unit={row.unit}
              />
              <Quantity
                label={`已入库 · ${row.receiptCount} 笔`}
                value={row.receivedQuantity}
                unit={row.unit}
              />
              <Quantity
                label={
                  Number(row.excessQuantity) > 0
                    ? "超出约定"
                    : closed
                      ? "终止时差额"
                      : "尚待返还"
                }
                value={
                  Number(row.excessQuantity) > 0
                    ? row.excessQuantity
                    : row.pendingQuantity
                }
                unit={row.unit}
                emphasis
              />
            </dl>
            {!posted && !closed && !form && (
              <div className="os-plan-actions">
                <WriteActionButton
                  permission="action.common.edit"
                  className="ghost-button compact"
                  type="button"
                  disabled={busy}
                  onClick={() => openForm(row)}
                >
                  编辑约定
                </WriteActionButton>
                <WriteActionButton
                  permission="action.common.disable"
                  className="ghost-button compact"
                  type="button"
                  disabled={busy}
                  onClick={() => remove(row)}
                >
                  停用约定
                </WriteActionButton>
              </div>
            )}
          </article>
        );
      })}
      {reconciliation?.issues?.length > 0 && (
        <ul className="os-plan-notice">
          {reconciliation.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      <RecordDialog open={Boolean(form)} title={form?.id ? "编辑返还约定" : "新增返还约定"} onClose={() => {
        if (!busy) { setForm(null); setError(""); }
      }}>
      {error && <p className="section-error" role="alert">{error}</p>}
      {form && (
        <form
          className="os-plan-form"
          aria-label={form.id ? "编辑返还约定" : "新增返还约定"}
          onSubmit={save}
        >
          <label>
            约定返还品
            <select
              required
              value={form.productItemId}
              onChange={(event) => {
                const product = availableProducts.find(
                  (item) => item.id === event.target.value,
                );
                setForm({
                  ...form,
                  productItemId: product?.id || "",
                  unit: product?.unit || "",
                });
              }}
            >
              <option value="">请选择中间品</option>
              {availableProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {getProductItemLabel(product)}
                </option>
              ))}
            </select>
          </label>
          <label>
            应返数量
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              value={form.expectedQuantity}
              onChange={(event) =>
                setForm({ ...form, expectedQuantity: event.target.value })
              }
            />
          </label>
          <label>
            约定单位
            <input
              type="text"
              autoComplete="off"
              required
              value={form.unit}
              onChange={(event) =>
                setForm({ ...form, unit: event.target.value })
              }
            />
          </label>
          {posted && (
            <p className="os-plan-form-help">
              本单已过账，新约定保存后将锁定。
            </p>
          )}
          <div className="os-plan-form-actions">
            <button
              className="ghost-button compact"
              disabled={busy}
              onClick={() => {
                setForm(null);
                setError("");
              }}
              type="button"
            >
              取消
            </button>
            <button
              className="primary-button compact"
              disabled={busy}
              type="submit"
            >
              {busy ? "保存中" : "保存约定"}
            </button>
          </div>
        </form>
      )}
      </RecordDialog>
      {error && !form && (
        <p className="section-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
