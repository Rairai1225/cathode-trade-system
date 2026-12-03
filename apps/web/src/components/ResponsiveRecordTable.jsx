import "./responsive-record-table.css";

export function RecordCell({ label, actions = false, children }) {
  return (
    <td role="cell" className={actions ? "record-actions-cell" : undefined}>
      {label && <span className="record-field-label" aria-hidden="true">{label}</span>}
      {children}
    </td>
  );
}

export default function ResponsiveRecordTable({ label, columns, children }) {
  return (
    <div className="table-wrap responsive-records">
      <table className="data-table" role="table" aria-label={label}>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((column) => <th key={column} scope="col" role="columnheader">{column}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  );
}
