import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";

const mass = (n) => Number.isFinite(n) ? `${n.toLocaleString("zh-CN", { maximumFractionDigits: 9 })} kg` : "待核";
const empty = { returnItemId: "", inputItemId: "", lotId: "", evidenceId: "", quantityKg: "", note: "", scopeConfirmed: false };

function HandoffRegister({ recordId, canWrite }) {
  const url = `/p1/production-records/${encodeURIComponent(recordId)}/factory-handoffs`;
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [conflict, setConflict] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const writing = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(url).then((result) => {
      if (!active) return;
      if (!Array.isArray(result.items)) throw Error("交接记录格式不可用。");
      setData(result); setError("");
    }).catch((e) => {
      if (active) { setData(null); setError(e.message || "交接记录未能读取。"); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [url, retry]);
  const options = data?.options || {};
  const item = (options.returns || []).find((r) => r.id === draft?.returnItemId);
  const eligibleInputs = (options.inputs || []).filter((r) => item && r.productItemId === item.productItemId);
  const input = eligibleInputs.find((r) => r.id === draft?.inputItemId);
  const candidateProofs = (options.evidence || []).filter((r) => item && input &&
    r.returnItemId === item.id && r.inputItemId === input.id && r.remainingKg > 0);
  const lots = (options.lots || []).filter((r) => item && r.productItemId === item.productItemId &&
    candidateProofs.some((proof) => proof.lotId === r.id));
  const eligibleProofs = candidateProofs.filter((r) => r.lotId === draft?.lotId);
  const proof = eligibleProofs.find((r) => r.id === draft?.evidenceId);
  const writable = canWrite && !forbidden;
  const max = Number.isFinite(proof?.remainingKg) ? proof.remainingKg : null;
  function change(key, value) { setDraft((f) => ({ ...f, scopeConfirmed: false, [key]: value })); }
  async function submit(e) {
    e.preventDefault();
    const kg = Number(draft?.quantityKg);
    if (writing.current || !writable || !data || !draft || conflict || loading) return;
    if (!draft.scopeConfirmed || !lots.some((r) => r.id === draft.lotId) || !input || !item || max === null ||
        !Number.isFinite(kg) || kg <= 0 || kg > max || !draft.note.trim() ||
        !proof) {
      setError("请核对批号、凭据、分摊数量和说明，确认后再保存。"); return;
    }
    writing.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const targetTotalKg = Number(((proof.allocatedKg ?? 0) + kg).toFixed(9));
      await apiRequest(url, { method: "POST", body: { ...draft, quantityKg: kg, targetTotalKg } });
      setDraft(null); setNotice("已登记委外交接。"); setRetry((n) => n + 1);
    } catch (e) {
      setError(e.message || "交接记录未能保存。");
      if (e.status === 409) { setConflict(true); setRetry((n) => n + 1); }
      if ([401,403].includes(e.status)) setForbidden(true);
    } finally { writing.current = false; setBusy(false); }
  }
  return <div className="cu-handoff">
    <p>同一批次的委外返厂量与本厂领用量逐笔对应，使用公斤记录分摊。</p>
    {loading && <p role="status">正在读取交接凭据…</p>}
    {data?.items.length === 0 && <p>本单尚无已确认的跨厂分摊。</p>}
    {data?.items.length > 0 && <ul className="cu-handoff-rows">{data.items.map((row) => {
      const s = row.snapshot || {};
      return <li key={row.id}><div><strong>{s.productName || "品名待补"}</strong><span>{s.lotCode || "批号待补"}</span><b>{mass(row.quantityKg)}</b></div>
        <dl><div><dt>委外返厂</dt><dd>{s.returnNo || "外发单待补"} · {s.returnMovementNo || "流水待补"}</dd></div>
          <div><dt>本厂领用</dt><dd>{s.inputMovementNo || "流水待补"}</dd></div>
          <div><dt>交接依据</dt><dd>{s.evidenceName || "凭据待补"} · {s.authorName || "记录人待补"}</dd></div></dl>
        {(s.sourceProof || s.receivingProof || s.issueMovements?.length > 0) && <details className="mc-disclosure">
          <summary>核对双端凭据与外发流水</summary>
          <dl>{[["委外方发出", s.sourceProof], ["本厂接收", s.receivingProof]].map(([label, document]) =>
            <div key={label}><dt>{label}</dt><dd>{document ? [document.name, document.version, mass(document.quantityKg)].filter(Boolean).join(" · ") : "凭据待补"}</dd></div>)}
            <div><dt>外发流水</dt><dd>{s.issueMovements?.join("、") || "流水待补"}</dd></div></dl>
          {s.note && <p>{s.note}</p>}
          {s.events?.length > 0 && <ol>{s.events.map((event, index) => <li key={index}>
            {event.recordedAt && <time dateTime={event.recordedAt}>{new Date(event.recordedAt).toLocaleString("zh-CN", { hour12: false })} · </time>}
            本次 {mass(event.quantityKg)}，累计 {mass(event.targetTotalKg)} · {event.authorName || "记录人待补"}{event.note && ` · ${event.note}`}
          </li>)}</ol>}
        </details>}
      </li>;
    })}</ul>}
    {data?.issues?.length > 0 && <ul className="mc-issues">{data.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
    {notice && <p role="status">{notice}</p>}{error && (!draft || !writable) && <p role="alert" className="mc-alert">{error}</p>}
    {!data && !loading && <button className="ghost-button compact" type="button" onClick={() => setRetry((n) => n + 1)}>重试交接记录</button>}
    {writable && data?.sourceVersion && <button className="ghost-button compact" type="button" onClick={() => {
      setError(""); setNotice(""); setDraft({ ...empty, sourceVersion: data.sourceVersion });
    }}>登记交接分摊</button>}
    <RecordDialog open={Boolean(draft && writable)} title="登记交接分摊" onClose={() => {
      if (!busy) { setDraft(null); setError(""); setConflict(false); }
    }}>
    {error && <p className="mc-alert" role="alert">{error}</p>}
    {draft && writable && <form className="mc-form" onSubmit={submit}><fieldset disabled={busy}>
      <legend>登记交接分摊</legend>
      <div className="cu-period-inputs">
        <label>委外返厂记录<select required value={draft.returnItemId} onChange={(e) =>
          setDraft((f) => ({ ...f, returnItemId: e.target.value, inputItemId: "", lotId: "", evidenceId: "", scopeConfirmed: false }))}>
          <option value="">选择返厂记录</option>{(options.returns || []).map((r) => <option key={r.id} value={r.id}>{r.returnNo} · {r.productName} · 可分摊 {mass(r.remainingKg)}</option>)}</select></label>
        <label>同品本厂领用<select required value={draft.inputItemId} onChange={(e) => setDraft((f) => ({ ...f, inputItemId: e.target.value, lotId: "", evidenceId: "", scopeConfirmed: false }))}>
          <option value="">选择领用流水</option>{eligibleInputs.map((r) => <option key={r.id} value={r.id}>{r.movementNo} · 可分摊 {mass(r.remainingKg)}</option>)}</select></label>
        <label>正式批号<select required value={draft.lotId} onChange={(e) => setDraft((f) => ({ ...f, lotId: e.target.value, evidenceId: "", scopeConfirmed: false }))}>
          <option value="">选择批号</option>{lots.map((r) => <option key={r.id} value={r.id}>{r.lotCode}</option>)}</select></label>
        <label>交接凭据<select required value={draft.evidenceId} onChange={(e) => change("evidenceId",e.target.value)}>
          <option value="">选择已登记凭据</option>{eligibleProofs.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.version}</option>)}</select></label>
      </div>
      <label>本次分摊（kg）<input type="number" required step="any" min="0" max={max ?? undefined} value={draft.quantityKg} onChange={(e) => change("quantityKg",e.target.value)} />{max !== null && <small>{Number.isFinite(proof.allocatedKg) && `已累计 ${mass(proof.allocatedKg)} · `}双端凭据可分摊 {mass(max)}</small>}</label>
      <label>交接说明<textarea rows="2" required maxLength={1000} value={draft.note} onChange={(e) => change("note",e.target.value)} /></label>
      <label className="pr-check mc-check"><input type="checkbox" checked={draft.scopeConfirmed} onChange={(e) => change("scopeConfirmed",e.target.checked)} />已核对同手册、同批次、可比单位及两端流水。</label>
      {conflict && <div className="mc-alert">来源或可分摊余量已变化。{data?.sourceVersion && !loading && <button type="button" className="link-button" onClick={() => {
        setDraft((f) => ({ ...f, sourceVersion: data.sourceVersion, scopeConfirmed: false })); setConflict(false);
      }}>重新核对最新凭据</button>}</div>}
      <div className="mc-actions"><button className="primary-button compact" disabled={conflict || loading || !data || !draft.scopeConfirmed} type="submit">保存交接分摊</button>
        <button className="link-button" type="button" onClick={() => { setDraft(null); setError(""); setConflict(false); }}>取消</button></div>
    </fieldset></form>}
    </RecordDialog>
  </div>;
}

export default function FactoryHandoffReview({ recordId }) {
  const { canViewPage, canDo } = usePermissions();
  const allowed = ["p1-production-records","p1-outsourcing-orders","batch-codes","attachments"].every(canViewPage);
  const [opened, setOpened] = useState(false);
  return <details className="pr-sub" onToggle={(e) => { if(e.currentTarget.open) setOpened(true); }}>
    <summary>已确认的跨厂交接分摊</summary>
    {allowed ? opened && <HandoffRegister recordId={recordId} canWrite={canDo("action.production.customsConfirm")} />
      : <p>查看交接需具备生产、委外、批号及附件查看权限。</p>}
  </details>;
}
