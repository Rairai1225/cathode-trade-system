import "./operational-guide.css";

export default function PageGuide({ title = "用途与操作说明", embedded = false, limitationLabel = "适用范围", owner, impact, limitations, purpose, tag }) {
  const fields = [
    ["页面用途", purpose],
    ["主要维护", owner],
    ["影响范围", impact],
    [limitationLabel, limitations],
  ].filter(([, text]) => text);

  const content = (
    <div className="guide-content">
      {tag && <p className="guide-topic">{tag}</p>}
      <dl className="guide-fields">
        {fields.map(([label, text]) => (
          <div key={label}><dt>{label}</dt><dd>{text}</dd></div>
        ))}
      </dl>
    </div>
  );
  if (embedded) return content;
  return <details className="operational-guide"><summary>{title}</summary>{content}</details>;
}
