import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { getAllocationPayload } from "./import-procurement-utils.mjs";
import "./procurement-allocations.css";

const pageSize = 20;
const receiptTime = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function formatReceiptTime(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? receiptTime.format(date) : "收货时间待核";
}

function useAllocationRead(path, revision, context) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return;
    let active = true;
    apiRequest(path).then(
      data => { if (active) setResult({ path, revision, context, data }); },
      error => { if (active) setResult({ path, revision, context, error: error.message || "读取失败" }); },
    );
    return () => { active = false; };
  }, [path, revision, context]);
  return result?.path === path && result?.revision === revision && result?.context === context ? result : {};
}

function quantity(value, unit) {
  return value == null ? "待核" : `${value} ${unit || "（单位待核）"}`;
}

function AllocatedBatch({ allocation }) {
  const receipts = allocation.receipts || [];
  return (
    <li className="proc-allocation-batch">
      <div>
        <strong>{allocation.importBatchNo}</strong>
        <span>分配 {quantity(allocation.quantity, allocation.unit)}</span>
        <span>实收 {quantity(allocation.receivedQuantity, allocation.unit)}</span>
      </div>
      {allocation.reviewReason && <p>{allocation.reviewReason}</p>}
      {receipts.length > 0 && (
        <details>
          <summary>收货流水（{receipts.length}）</summary>
          <ul>{receipts.map(receipt => (
            <li key={receipt.movementNo}>
              <strong>{quantity(receipt.quantity, receipt.unit)}</strong>
              <span>{[receipt.warehouseName, receipt.stockLocation].filter(Boolean).join(" / ") || "库位待核"}</span>
              <time title="北京时间" dateTime={receipt.movementAt}>{formatReceiptTime(receipt.movementAt)}</time>
              <span>{receipt.movementNo}</span>
            </li>
          ))}</ul>
        </details>
      )}
    </li>
  );
}

function BatchAssignment({ base, row, onCancel, onSaved }) {
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [batchId, setBatchId] = useState("");
  const [value, setValue] = useState("");
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const query = new URLSearchParams({ procurementItemId: row.id, keyword: keyword.trim(), page, pageSize });
  const candidates = useAllocationRead(`${base}/allocation-batches?${query}`, retry);
  const batch = candidates.data?.items?.find(item => item.id === batchId);

  function filter(text, number) {
    setKeyword(text);
    setPage(number);
    setBatchId("");
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    try {
      const body = getAllocationPayload(row, batch, value);
      setSaving(true);
      setError("");
      await apiRequest(`${base}/link-import-batch`, { method: "POST", body });
      onSaved();
    } catch (failure) {
      setError(failure.message || "分配失败，请重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <RecordDialog open title="分配进口批次" onClose={() => { if (!saving) onCancel(); }}>
    <form className="proc-assignment" onSubmit={submit}>
      <fieldset disabled={saving}>
        <legend>为本行分配批次</legend>
        <p className="proc-form-remaining">本行待分配 {quantity(row.remainingToAllocate, row.unit)}</p>
        <div className="proc-assignment-fields">
          <label>查找进口批次
            <input type="search" value={keyword} onChange={event => filter(event.target.value, 1)} placeholder="输入批次编号" />
          </label>
          <label>进口批次
            <select aria-label="进口批次" value={batchId} onChange={event => { setBatchId(event.target.value); setError(""); }} required>
              <option value="">{candidates.error ? "读取失败" : !candidates.data ? "读取中…" : !candidates.data.items.length ? "无匹配批次" : "请选择批次"}</option>
              {(candidates.data?.items || []).map(item => (
                <option key={item.id} value={item.id} disabled={Number(item.availableQuantity) <= 0}>
                  {item.importBatchNo} · 可分 {quantity(item.availableQuantity, item.unit)}
                </option>
              ))}
            </select>
          </label>
          <label>本次分配（{row.unit}）
            <input required type="number" step="any" min="0" max={row.remainingToAllocate} value={value}
              onChange={event => { setValue(event.target.value); setError(""); }} />
          </label>
        </div>
        {candidates.error && <div role="alert">{candidates.error} <button type="button" className="ghost-button compact" onClick={() => setRetry(retry + 1)}>重试读取</button></div>}
        {candidates.data?.total > pageSize && (
          <div className="pagination-row">
            <button type="button" disabled={page === 1} onClick={() => filter(keyword, page - 1)}>上一页批次</button>
            <span>第 {page} / {Math.ceil(candidates.data.total / pageSize)} 页</span>
            <button type="button" disabled={page * pageSize >= candidates.data.total} onClick={() => filter(keyword, page + 1)}>下一页批次</button>
          </div>
        )}
        {error && <p role="alert" className="section-error">{error}</p>}
        <div className="button-row">
          <button type="submit" className="primary-button" disabled={!batch || !value}>{saving ? "保存中…" : "确认分配"}</button>
          <button type="button" className="ghost-button" onClick={onCancel}>取消</button>
        </div>
      </fieldset>
    </form>
    </RecordDialog>
  );
}

export default function ProcurementAllocations({ procurement, canAllocate, onSaved }) {
  const base = `/import-procurements/${encodeURIComponent(procurement.id)}`;
  const [revision, setRevision] = useState(0);
  const [rowId, setRowId] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const { data: result, error: loadError } = useAllocationRead(`${base}/allocations`, revision, procurement);
  const lines = result?.items || [];
  const row = lines.find(item => item.id === rowId) || lines[0];

  function saved() {
    setEditing(false);
    setMessage("分配已保存");
    onSaved().catch(() => {
      setRevision(n => n + 1);
      setMessage("分配已保存，请刷新采购详情。");
    });
  }

  return (
    <section className="module-surface proc-allocations" aria-label="分批到货与收货">
      <div className="section-heading-row">
        <div><h3>分批到货与收货</h3><p>{procurement.planNo}</p></div>
        <button type="button" className="ghost-button" onClick={() => setRevision(n => n + 1)}>刷新收货记录</button>
      </div>
      {message && <p role="status" className="section-success">{message}</p>}
      {loadError ? <p role="alert" className="section-error">{loadError}</p> : !result ? <p role="status">读取分批记录中…</p> : null}
      {result && !row && <p className="section-empty">请先建立采购明细。</p>}
      {row && <>
        {lines.length > 1 ? <label className="proc-line-select">采购明细
          <select aria-label="采购明细" value={row.id} onChange={event => { setRowId(event.target.value); setEditing(false); setMessage(""); }}>
            {lines.map((item, index) => <option key={item.id} value={item.id}>第 {index + 1} 行 · {item.materialName} · {quantity(item.plannedQuantity, item.unit)}</option>)}
          </select>
        </label> : <h4>{row.materialName}</h4>}
        <dl className="proc-quantity-grid">
          {[["计划采购", row.plannedQuantity], ["已分配", row.allocatedQuantity], ["仓库实收", row.receivedQuantity], ["待收货", row.remainingToReceive]].map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{quantity(value, row.unit)}</dd></div>
          )}
        </dl>
        {row.reviewReason && <p className="action-boundary-note">{row.reviewReason}</p>}
        {Number(row.legacyLinkedQuantity) > 0 || result.legacyBatchNo ? <p className="muted-text">历史关联参考：{[result.legacyBatchNo, Number(row.legacyLinkedQuantity) > 0 && quantity(row.legacyLinkedQuantity, row.unit)].filter(Boolean).join(" · ")}。按批分配和实收另列。</p> : null}
        {(row.allocations || []).length > 0 ? (
          <ul aria-label="已分配批次" className="proc-batch-list">{row.allocations.map(allocation => <AllocatedBatch key={allocation.id} allocation={allocation} />)}</ul>
        ) : <p className="muted-text">本行暂无已分配批次。</p>}
        {canAllocate && <button type="button" className="ghost-button" aria-haspopup="dialog" disabled={!(Number(row.remainingToAllocate) > 0)} onClick={() => { setEditing(true); setMessage(""); }}>分配进口批次</button>}
        {canAllocate && editing && <BatchAssignment key={row.id} base={base} row={row} onCancel={() => setEditing(false)} onSaved={saved} />}
        <p className="muted-text proc-allocation-note">仓库确认入库后计入实收。同一批次分给多行时，按分配登记顺序归集实收；仓库、库位和收货时间取自入库流水。</p>
      </>}
    </section>
  );
}
