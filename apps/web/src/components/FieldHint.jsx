export default function FieldHint({ children }) {
  if (!children) return null;
  return <span className="field-help">{children}</span>;
}
