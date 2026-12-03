import RecordDialog from "../components/RecordDialog.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import "./material-classification-review.css";
import ElementDisposition from "./ElementDisposition";

const elementNames = { Ni: "镍", Co: "钴", Li: "锂" };

const quantities = [
  ["openingKg", "期初在制", "stock"],
  ["closingKg", "期末在制", "stock"],
  ["productKg", "成品归属量", "allocation"],
  ["recoveredKg", "回收物元素量", "recovery"],
  ["confirmedLossKg", "已确认损耗", "loss"],
];
const proofs = [["stock", "期初期末盘点"], ["allocation", "成品来源分摊"], ["recovery", "回收依据"], ["loss", "独立损耗认定"]];
const fmt = (n) => Number.isFinite(n) ? n.toLocaleString("zh-CN", { maximumFractionDigits: 9 }) : "待核";
const mass = (n, el) => Number.isFinite(n) ? `${fmt(n)} kg ${el}` : "待核";
const statusText = (item) => item?.status === "reviewed" ? "已内部复核" : "草稿";
const proofTitle = (a) => [a?.name, a?.version].filter(Boolean).join(" · ") || "待补凭据";
const latestOf = (items) => [...(items || [])].sort((a, b) => b.revision - a.revision);

function newForm(item, sourceVersion, element, recordDate) {
  const snap = item?.snapshot;
  return {
    sourceVersion, element,
    startDate: snap?.period?.startDate || recordDate || "", endDate: snap?.period?.endDate || recordDate || "",
    carryForwardReviewId: snap?.carryFrom?.id || "", expectedRevision: item?.revision || 0, assayId: snap?.source?.assayId || snap?.source?.id || "",
    values: Object.fromEntries(quantities.map(([key]) => [key, snap?.values?.[key] ?? ""])),
    evidence: Object.fromEntries(proofs.map(([key]) => [key, snap?.evidence?.[key]?.id || ""])),
    scopeConfirmed: false, note: snap?.note || "",
  };
}

function Snapshot({ item }) {
  const snap = item.snapshot;
  const s = snap.source || {};
  const element = snap.element || "Ni";
  const amount = s.elementKg ?? (element === "Ni" ? s.nickelKg : null);
  const period = snap.period;
  return <div className="mc-snapshot">
    <div className="mc-meta">
      <span className={`mc-badge ${item.status === "reviewed" ? "mc-reviewed" : ""}`}>{statusText(item)}</span>
      <strong>修订 {item.revision}</strong><span>{snap.materialName} · {snap.productionNo} · 登记版本 {snap.version}</span>
    </div>
    <div className="cu-period-line"><span>核算期间</span><b>{period?.startDate && period?.endDate ? `${period.startDate} 至 ${period.endDate}` : "期间待补"}</b>
      {snap.carryFrom && <span>承接 {snap.carryFrom.productionNo} · 修订 {snap.carryFrom.revision} · 期末 {mass(snap.carryFrom.closingKg, element)}</span>}</div>
    <div className="mc-balance">
      <div><span>投料折{elementNames[element]}量</span><strong>{mass(amount, element)}</strong></div>
      <div><span>已确认损耗</span><strong>{mass(snap.values?.confirmedLossKg, element)}</strong></div>
      <div className={snap.pendingKg === 0 ? "" : "mc-pending"}><span>待核差额</span><strong>{mass(snap.pendingKg, element)}</strong></div>
    </div>
    <ElementDisposition snapshot={snap} amount={amount} element={element} />
    <dl className="mc-quantities">
      {quantities.filter(([k]) => k !== "confirmedLossKg").map(([k,label]) =>
        <div key={k}><dt>{label}</dt><dd>{mass(snap.values?.[k], element)}</dd></div>)}
    </dl>
    <details className="mc-disclosure"><summary>计算式与本版凭据</summary>
      <p className="mc-formula">待核差额 ＝ 期初在制 ＋ 投料元素量 − 成品归属量 − 期末在制 − 回收量 − 已确认损耗</p>
      <p>投料 {Number.isFinite(s.inputKg) ? `${fmt(s.inputKg)} kg` : "重量待核"} · {s.reportNo || "报告待补"} · {s.itemName || "元素检测项目待补"}{Number.isFinite(s.ratePct) ? ` ${fmt(s.ratePct)}%` : ""}
        {s.basis === "dry" && ` · 干基，游离水分 ${fmt(s.moisturePct)}%`}{s.basis === "wet" && " · 原样基"}</p>
      {[["投料流水", s.movements], ["产出流水", s.outputs]].map(([label, rows]) => <p key={label}>{label} · {rows?.length ? rows.map((row) =>
        `${row.movementNo || "编号待补"}（${fmt(row.quantity)} ${row.unit || "单位待核"}）`).join("、") : "待补"}</p>)}
      <dl className="mc-proof-list">{proofs.map(([k,label]) => <div key={k}><dt>{label}</dt><dd>
        {snap.evidence?.[k] ? proofTitle(snap.evidence[k]) : k === "loss" && snap.values?.confirmedLossKg === 0 ? "本版确认损耗为零" : "待补凭据"}
        {snap.evidence?.[k]?.note && <small>{snap.evidence[k].note}</small>}</dd></div>)}</dl>
      <p>记录人 {item.authorName || "待补"} · {item.createdAt ? new Date(item.createdAt).toLocaleString("zh-CN", { hour12: false }) : "时间待补"}</p>
      {snap.note && <p>复核说明 · {snap.note}</p>}
    </details>
    {snap.issues?.length > 0 && <ul className="mc-issues">{snap.issues.map((msg) => <li key={msg}>{msg}</li>)}</ul>}
  </div>;
}

function ReviewForm({ form, setForm, options, busy, canSubmit, onSubmit, onCancel }) {
  const unit = `kg ${form.element}`;
  function selectCarry(id) {
    const source = options.carrySources.find((row) => row.id === id);
    setForm((f) => ({ ...f, carryForwardReviewId: id, scopeConfirmed: false,
      values: { ...f.values, openingKg: source ? source.closingKg : "" } }));
  }
  const selected = options.assays.find((a) => a.id === form.assayId);
  function change(key, value) { setForm((f) => ({ ...f, [key]: value })); }
  function changeGroup(group, key, value) { setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } })); }
  return <form className="mc-form" onSubmit={(event) => {
    event.preventDefault();
    onSubmit(event.nativeEvent.submitter?.value === "reviewed" ? "reviewed" : "draft");
  }}>
    <fieldset disabled={busy}>
      <legend>追加修订 {form.expectedRevision + 1}</legend>
      <div className="cu-period-inputs"><label>期间开始<input type="date" value={form.startDate} max={form.endDate || undefined} onChange={(e) => change("startDate", e.target.value)} /></label>
        <label>期间结束<input type="date" value={form.endDate} min={form.startDate || undefined} onChange={(e) => change("endDate", e.target.value)} /></label></div>
      <label>期初来源<select value={form.carryForwardReviewId} onChange={(e) => selectCarry(e.target.value)}>
        <option value="">按本期盘点录入</option>
        {form.carryForwardReviewId && !options.carrySources.some((row) => row.id === form.carryForwardReviewId) && <option value={form.carryForwardReviewId} disabled>来源已经变更，请核对</option>}
        {options.carrySources.map((row) => <option key={row.id} value={row.id}>{row.productionNo} · {row.periodEnd} · 修订 {row.revision} · {mass(row.closingKg, form.element)}</option>)}
      </select></label>
      <label>本批{elementNames[form.element]}化验依据<select value={form.assayId} onChange={(e) => change("assayId", e.target.value)}>
        <option value="">待补化验依据</option>
        {form.assayId && !selected && <option value={form.assayId} disabled>原化验项目已不可用，请重选</option>}
        {options.assays.map((a) => <option key={a.id} value={a.id}>{a.reportNo} · {a.itemName} · {fmt(a.ratePct)}%</option>)}
      </select></label>
      {selected && <p>{selected.basis === "dry" ? `干基，游离水分 ${fmt(selected.moisturePct)}%` : "原样基"} · 按本批已过账投料折算。</p>}
      <div className="mc-inputs">{quantities.map(([key,label]) => <label key={key}>{label}（{unit}）
        <input type="number" min="0" step="any" inputMode="decimal" readOnly={key === "openingKg" && Boolean(form.carryForwardReviewId)} value={form.values[key]} placeholder="待核"
          onChange={(e) => changeGroup("values", key, e.target.value)} /></label>)}</div>
      <div className="mc-proofs">{proofs.map(([key,label]) => <label key={key}>{label}
        <select value={form.evidence[key]} onChange={(e) => changeGroup("evidence", key, e.target.value)}>
          <option value="">待补凭据</option>
          {form.evidence[key] && !options.attachments.some((a) => a.id === form.evidence[key]) &&
            <option value={form.evidence[key]} disabled>原凭据已不可用，请重选</option>}
          {options.attachments.map((a) => <option key={a.id} value={a.id}>{proofTitle(a)}</option>)}
        </select></label>)}</div>
      <label>复核说明<textarea maxLength={1500} rows="2" value={form.note} onChange={(e) => change("note", e.target.value)} /></label>
      <label className="pr-check mc-check"><input type="checkbox" checked={form.scopeConfirmed} onChange={(e) => change("scopeConfirmed", e.target.checked)} />
        已核对取样覆盖本批目标料件、期初期末期间一致，成品按来源分摊。</label>
      <p>已确认损耗大于零时，须附独立损耗认定凭据并确认复核。未查明的余量保留在待核差额。</p>
      <div className="mc-actions">
        <button className="ghost-button compact" type="submit" value="draft" disabled={!canSubmit}>保存草稿</button>
        <button className="primary-button compact" type="submit" value="reviewed" disabled={!canSubmit}>确认复核并保存</button>
        <button className="link-button" type="button" onClick={onCancel}>取消编辑</button>
      </div>
    </fieldset>
  </form>;
}

function ClassificationLedger({ path, element, recordDate, canWrite, onEditing, onAvailable }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [denyWrite, setDenyWrite] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const writing = useRef(false);
  const ledger = latestOf(data?.items).filter((row) => (row.snapshot?.element || "Ni") === element);
  const latest = ledger[0];
  const revision = latest?.revision || 0;
  const editable = canWrite && !denyWrite;
  const options = { attachments: data?.options?.attachments || [],
    assays: (data?.options?.assays || []).filter((row) => (row.element || "Ni") === element),
    carrySources: (data?.options?.carrySources || []).filter((row) => row.element === element) };
  useEffect(() => { onEditing(Boolean(form)); return () => onEditing(false); }, [Boolean(form), onEditing]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(path).then((result) => {
      if (!active) return;
      if ((result?.element || "Ni") !== element) throw Error("接口未返回选中元素的数据。");
      onAvailable(result.availableElements);
      setData(result); setError("");
    }).catch((e) => {
      if (!active) return;
      setError(e.message || "分类复核读取失败。");
      setData(null);
      if ([401, 403].includes(e.status)) setDenyWrite(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, element, refresh, onAvailable]);

  async function save(status) {
    if (writing.current || !editable || !form?.sourceVersion || conflict || loading || !data) return;
    const values = Object.fromEntries(quantities.map(([k]) => [k, form.values[k] === "" ? null : Number(form.values[k])]));
    const evidence = Object.fromEntries(proofs.map(([k]) => [k, form.evidence[k] || null]));
    if (Object.values(values).some((n) => n !== null && (!Number.isFinite(n) || n < 0))) {
      setError("分类数量须为非负数字。未测的项目可留空。"); return;
    }
    if (values.confirmedLossKg > 0 && (status !== "reviewed" || !evidence.loss ||
        [evidence.stock, evidence.allocation, evidence.recovery].includes(evidence.loss))) {
      setError("已确认损耗大于零时，请选择独立损耗认定凭据，再点击确认复核并保存。"); return;
    }
    writing.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const saved = await apiRequest(path, { method: "POST", body: { ...form, status, values, evidence, assayId: form.assayId || null } });
      setData((d) => ({ ...d, items: [saved, ...(d?.items || []).filter((row) => row.id !== saved.id)] }));
      setForm(null); setNotice(`已保存修订 ${saved.revision} · ${statusText(saved)}`);
    } catch (e) {
      if (e.status === 409) { setConflict(true); setRefresh((n) => n + 1); }
      else setError(e.message || "未能保存分类复核。");
      if ([401, 403].includes(e.status)) setDenyWrite(true);
    } finally { writing.current = false; setBusy(false); }
  }
  return <>
    {loading && <p role="status">正在读取复核版本…</p>}
    {latest && <Snapshot item={latest} />}
    {!latest && data && <p>本元素尚无分类复核记录。成品归属和待核差额暂无法计算。</p>}
    {data?.currentIssues?.length > 0 && <div className="mc-alert">当前来源待核<ul>{data.currentIssues.map((msg) => <li key={msg}>{msg}</li>)}</ul></div>}
    {ledger.length > 1 && <details className="mc-disclosure mc-history"><summary>历史版本（{ledger.length - 1}）</summary>
      {ledger.slice(1).map((item) => <details className="mc-disclosure" key={item.id}><summary>修订 {item.revision} · {statusText(item)}</summary><Snapshot item={item} /></details>)}
    </details>}
    {editable && data?.sourceVersion && <button className="ghost-button compact" type="button" onClick={() => {
      setError(""); setNotice(""); setConflict(false); setForm(newForm(latest, data.sourceVersion, element, data.productionDay || recordDate));
    }}>新建修订</button>}
    {editable && data && !data.sourceVersion && <p className="mc-readonly">当前来源版本未能读取，分类复核只读。</p>}
    {!editable && data && <p className="mc-readonly">只读 · 保存修订需要生产损耗确认权限。</p>}
    {notice && <p role="status">{notice}</p>}
    {error && (!form || !editable) && <div role="alert" className="mc-alert">{error}{!data && !loading &&
      <button type="button" className="link-button" onClick={() => setRefresh((n) => n + 1)}>重新读取</button>}</div>}
    <RecordDialog open={Boolean(form && editable)} title="新建修订" onClose={() => {
      if (!busy) { setForm(null); setConflict(false); setError(""); }
    }}>
    {error && <p role="alert" className="mc-alert">{error}</p>}
    {conflict && form && <div className="mc-alert" role="alert"><p>修订或来源凭据已变化，输入已保留。请核对最新修订、本批化验和附件，再决定是否追加。</p>
      {data?.sourceVersion && !loading && <button type="button" className="ghost-button compact" onClick={() => {
        setForm((f) => ({ ...f, sourceVersion: data.sourceVersion, expectedRevision: revision, scopeConfirmed: false })); setConflict(false);
      }}>已核对修订 {revision}，继续编辑</button>}</div>}
    {form && editable && <ReviewForm form={form} setForm={setForm} options={options} busy={busy}
      canSubmit={Boolean(data?.sourceVersion) && !loading && !conflict} onSubmit={save} onCancel={() => { setForm(null); setConflict(false); setError(""); }} />}
    </RecordDialog>
  </>;
}

export default function MaterialClassificationReview({ record }) {
  const { canViewPage, canDo } = usePermissions();
  const [choice, setElement] = useState(null);
  const element = choice || "Ni";
  const onAvailable = useCallback((symbols) => {
    if (Array.isArray(symbols) && symbols.length) {
      setElement((previous) => previous || (symbols.includes("Ni") ? "Ni" : symbols.find((s) => Object.hasOwn(elementNames, s)) || "Ni"));
    }
  }, []);
  const [editing, setEditing] = useState(false);
  const allowed = ["consumptions", "p1-production-records", "quality-inspections", "attachments"].every(canViewPage);
  return <section className="mc-panel" aria-label="本厂元素衡算">
    <div className="mc-heading"><h4>本厂元素衡算</h4><div className="cu-elements" role="group" aria-label="核算元素">{Object.entries(elementNames).map(([symbol, label]) =>
      <button key={symbol} type="button" aria-pressed={symbol === element} disabled={editing && symbol !== element} onClick={() => setElement(symbol)}>{label} <b>{symbol}</b></button>)}</div></div>
    <p className="mc-context">按本批料件归集{elementNames[element]}，计量单位 kg {element}。返厂前驱体另行核对内部交接。</p>
    {allowed ? <ClassificationLedger key={`${record.id}-${element}`} element={element} recordDate={String(record.productionDate || "").slice(0,10)} onEditing={setEditing} onAvailable={onAvailable} path={`/p1/production-records/${encodeURIComponent(record.id)}/material-reviews${element === "Ni" ? "" : `?element=${element}`}`}
      canWrite={canDo("action.production.confirmLoss")} /> : <p className="mc-readonly">当前账号需同时具备单耗、生产、质检和附件的查看权限才能读取分类凭据。</p>}
  </section>;
}
