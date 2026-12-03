import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import { loadLedgerOptions } from "./ledger-options.mjs";

export function useLedgerOptions(sources) {
  const [options, setOptions] = useState(() =>
    Object.fromEntries(Object.keys(sources).map(key => [key, []]))
  );
  const [optionError, setOptionError] = useState("");
  const latest = useRef(0);

  const reloadOptions = useCallback(async () => {
    const revision = ++latest.current;
    setOptionError("");
    const result = await loadLedgerOptions(sources, apiRequest);
    if (latest.current !== revision) return;
    setOptions(result.options);
    if (result.unavailable.length) setOptionError(result.unavailable.join("、") + "选项加载失败。");
  }, [sources]);

  useEffect(() => {
    void reloadOptions();
    return () => { ++latest.current; };
  }, [reloadOptions]);

  return { options, optionError, reloadOptions };
}

export function LedgerOptionsNotice({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="section-error" role="alert">
      {error} <button className="ghost-button compact" type="button" onClick={onRetry}>重试筛选选项</button>
    </div>
  );
}
