// Keep list context with the browser entry and user who selected the record.
export function readRecordWorkspace(page, userId) {
  const saved = window.history.state?.recordWorkspaces?.[page];
  return saved?.userId === userId && saved?.hash === window.location.hash ? saved : {};
}

export function rememberRecordWorkspace(page, userId, values) {
  const hash = window.location.hash;
  if (hash.replace(/^#\/?/, "").split("?")[0] !== page) return;
  const entries = window.history.state?.recordWorkspaces || {};
  const saved = { ...readRecordWorkspace(page, userId), ...values, hash, userId };
  window.history.replaceState({ ...window.history.state, recordWorkspaces: { ...entries, [page]: saved } }, "");
}
