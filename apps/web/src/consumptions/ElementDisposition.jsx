const categories = [
  ["productKg", "成品归属", "product"],
  ["closingKg", "期末在制", "closing"],
  ["recoveredKg", "回收物", "recovery"],
  ["confirmedLossKg", "认定损耗", "loss"],
  ["pendingKg", "待核余量", "pending"],
];

const fmt = (n) => n.toLocaleString("zh-CN", { maximumFractionDigits: 9 });

export default function ElementDisposition({ snapshot, amount, element }) {
  const values = { ...snapshot.values, pendingKg: snapshot.pendingKg };
  if (![snapshot.values?.openingKg, amount, ...categories.map(([k]) => values[k])]
      .every((n) => Number.isFinite(n) && n >= 0)) return null;
  const input = snapshot.values.openingKg + amount;
  const sum = categories.reduce((n, [k]) => n + values[k], 0);
  if (!Number.isFinite(input) || input <= 0 || Math.abs(sum - input) > Math.max(1e-8, input * 1e-9)) return null;
  return <figure className="cu-distribution">
    <figcaption><strong>可归集元素的去向</strong><span>期初在制 ＋ 本期投入　{fmt(input)} kg {element}</span></figcaption>
    <div className="cu-strip" aria-hidden="true">{categories.map(([key, , tone]) =>
      <span key={key} className={`cu-fill cu-fill-${tone}`} style={{ width: `${100 * values[key] / input}%` }} />)}</div>
    <ul className="cu-legend">{categories.map(([key, label, tone]) =>
      <li key={key}><span className={`cu-swatch cu-fill-${tone}`} aria-hidden="true" /><span>{label}</span>
        <strong>{fmt(values[key])} <small>kg {element}</small></strong></li>)}</ul>
  </figure>;
}
