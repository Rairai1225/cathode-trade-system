import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { navigateTo } from "../navigation";
import { EXCEPTION_CASE_BOUNDARY_TEXT, formatExceptionCaseSummary } from "./exception-case-utils.mjs";

function buildSummaryQuery(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  return search.toString();
}

function formatTip(tip) {
  if (!tip) return "";
  if (typeof tip === "string") return tip;
  return [tip.level, tip.message].filter(Boolean).join("：");
}

export default function ExceptionCaseSummaryPanel({ title = "异常处置摘要", params = {} }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const query = buildSummaryQuery(params);
    if (!query) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    async function loadSummary() {
      setError("");
      try {
        const data = await apiRequest(`/exception-cases/summary?${query}`);
        if (!cancelled) setSummary(data);
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || "异常处置摘要加载失败");
      }
    }
    loadSummary();
    return () => {
      cancelled = true;
    };
  }, [JSON.stringify(params)]);

  const formatted = formatExceptionCaseSummary(summary);

  return (
    <div className="detail-note">
      <span>{title}</span>
      {error ? <p>{error}</p> : null}
      {!error ? (
        <>
          <p>
            <strong className={formatted.className}>{formatted.label}</strong>
          </p>
          {summary?.tips?.length ? (
            <ul className="compact-list">
              {summary.tips.map((tip, index) => (
                <li key={`${formatTip(tip)}-${index}`}>{formatTip(tip)}</li>
              ))}
            </ul>
          ) : null}
          <p>{EXCEPTION_CASE_BOUNDARY_TEXT}</p>
          <button className="link-button" onClick={() => navigateTo("exception-cases")} type="button">
            查看异常处置
          </button>
        </>
      ) : null}
    </div>
  );
}
