import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import { getBottleneckSourceLink } from "../bottlenecks/bottleneck-utils.mjs";
import { formatDate } from "./dashboard-utils.mjs";
import "./weekly-pending.css";

export function weeklyPath(options) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value) query.set(key, value);
  }
  return "/dashboard/weekly-summary?" + query;
}

function MatchedRecords({ summary, item, page, onPage, onRefresh }) {
  const { canViewPage } = usePermissions();
  const path = weeklyPath({ ...summary.period, scope: summary.scope, roleView: summary.roleView,
    asOf: summary.generatedAt, pending: item.key, page });
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    apiRequest(path).then(
      data => { if (active) setResult({ path, attempt, data }); },
      error => { if (active) setResult({ path, attempt, error: error.message || "明细读取失败" }); },
    );
    return () => { active = false; };
  }, [path, attempt]);
  if (result?.path !== path || result.attempt !== attempt) return <p role="status">正在读取来源记录…</p>;
  if (result.error) return <p role="alert">{result.error} <button type="button" className="ghost-button compact" onClick={() => setAttempt(attempt + 1)}>重试</button></p>;
  const { total, pageSize, items } = result.data;
  const last = Math.max(1, Math.ceil(total / pageSize));
  return <div className="weekly-matches" role="region" aria-label={item.title + "来源记录"}>
    {total !== item.value && <p role="status">台账已更新，当前命中 {total} 条。 <button type="button" className="ghost-button compact" onClick={onRefresh}>刷新周报</button></p>}
    {items.length ? <ul>{items.map(record => {
      const source = getBottleneckSourceLink(record);
      const permitted = source && canViewPage(source.page);
      return <li key={record.id}>
        <div><strong>{record.title}</strong><p>{record.detail}{record.deadline && <span> · 截止 {formatDate(record.deadline)}</span>}</p></div>
        {permitted && <a href={"#/" + source.route}>{source.label}</a>}
      </li>;
    })}</ul> : <p>{total ? "本页记录已变动。" : "当前条件下暂无来源记录。"}</p>}
    {(last > 1 || page > last) && <div className="pagination-row">
      <button type="button" className="ghost-button compact" onClick={() => onPage(Math.min(page - 1, last))} disabled={page < 2}>上一页明细</button>
      <span>第 {page} 页 · 共 {total} 条</span>
      <button type="button" className="ghost-button compact" onClick={() => onPage(page + 1)} disabled={page >= last}>下一页明细</button>
    </div>}
  </div>;
}

export default function WeeklyPendingQueue({ summary, selected, page, onSelect, onPage, onRefresh }) {
  const { canViewPage } = usePermissions();
  return <section aria-label="待处理事项" className="weekly-pending">
    <h4>待处理事项</h4>
    <p className="weekly-pending-note">{summary.scope === "mine" ? "仅统计本人负责或经办的当前待办，无人负责的记录可在全局视角核对。" : "按当前台账核对待办，展开可见对应记录。"} 本周进展和关键动作按所选日期统计。</p>
    {summary.pendingItems?.length ? <ul className="weekly-pending-groups">{summary.pendingItems.map(item => {
      const allowed = canViewPage(item.detailPage);
      const expanded = allowed && item.key === selected;
      return <li key={item.key}>
        {allowed ? <button className="weekly-pending-trigger" type="button" id={"weekly-trigger-" + item.key} aria-expanded={expanded} aria-haspopup="dialog"
          onClick={() => onSelect(expanded ? "" : item.key)}><strong>{item.title}</strong><span>{item.value} 项</span><span aria-hidden="true">{expanded ? "−" : "+"}</span></button> :
          <div className="weekly-pending-restricted"><strong>{item.title}</strong><span>{item.value} 项 · 无明细权限</span></div>}
        <RecordDialog open={expanded} title={item.title} onClose={() => onSelect("")}>
          <p className="weekly-pending-note">{item.description}</p>
          <MatchedRecords summary={summary} item={item} page={page} onPage={onPage} onRefresh={onRefresh} />
        </RecordDialog>
      </li>;
    })}</ul> : <p>暂无待处理事项</p>}
  </section>;
}
