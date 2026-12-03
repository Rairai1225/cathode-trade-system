export default function ReferenceOptionsNotice({ canLoadDirectory, error, label = "基础资料", loading, onRetry }) {
  if (loading) return <div className="section-state compact-state">正在加载{label}完整目录</div>;
  if (error) {
    return (
      <div className="section-error">
        <span>{error}</span>
        {onRetry ? <button className="link-button" onClick={onRetry} type="button">重新加载</button> : null}
      </div>
    );
  }
  if (!canLoadDirectory) return <div className="field-hint">当前仅显示本页上下文及原记录中的{label}选项。</div>;
  return null;
}
