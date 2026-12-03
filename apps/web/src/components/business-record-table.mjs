import { Children, cloneElement, createElement, isValidElement } from "react";

function hasTag(element, tag) {
  return isValidElement(element) && (element.type?.nativeTag ?? element.type) === tag;
}

function isSingleCell(cell) {
  return Number(cell.props.colSpan ?? 1) === 1 && Number(cell.props.rowSpan ?? 1) === 1 &&
    !cell.props.hidden && !cell.props.dangerouslySetInnerHTML;
}

function headerText(cell) {
  const parts = Children.toArray(cell.props.children);
  if (!parts.every((part) => typeof part === "string" || typeof part === "number")) return "";
  return parts.join("").trim();
}

function withRole(node, role, children) {
  return cloneElement(node, { role: node.props.role ?? role }, children);
}

// Only adapt tables where every rendered cell has an unambiguous column label.
export function adaptBusinessTable(table, label, translateLabel = value => value) {
  if (!hasTag(table, "table")) return null;
  const sections = Children.toArray(table.props.children);
  if (sections.some((section) => !["caption", "colgroup", "thead", "tbody"].includes(section.type?.nativeTag ?? section.type))) return null;
  const headers = sections.filter((section) => hasTag(section, "thead"));
  const bodies = sections.filter((section) => hasTag(section, "tbody"));
  if (headers.length !== 1 || !bodies.length) return null;

  const headerRows = Children.toArray(headers[0].props.children);
  if (headerRows.length !== 1 || !hasTag(headerRows[0], "tr")) return null;
  const columns = Children.toArray(headerRows[0].props.children);
  if (!columns.length || !columns.every((cell) => hasTag(cell, "th") && isSingleCell(cell))) return null;
  const labels = columns.map(headerText);
  if (labels.some((value) => !value)) return null;

  const rows = bodies.flatMap((body) => Children.toArray(body.props.children));
  let statusRow = false;
  for (const row of rows) {
    if (!hasTag(row, "tr")) return null;
    const cells = Children.toArray(row.props.children);
    const only = cells.length === 1 ? cells[0] : null;
    if (rows.length === 1 && labels.length > 1 && hasTag(only, "td") &&
      Number(only.props.colSpan) === labels.length && Number(only.props.rowSpan ?? 1) === 1 &&
      !only.props.hidden && /^(加载中|正在加载|暂无|未找到|无匹配|没有匹配)/.test(headerText(only))) {
      statusRow = true;
      continue;
    }
    if (cells.length !== labels.length || !cells.every((cell) =>
      (hasTag(cell, "td") || hasTag(cell, "th")) && isSingleCell(cell))) return null;
  }

  const stickyAction = !statusRow && /^(操作|查看|详情)$/.test(labels.at(-1)) ? labels.length - 1 : -1;
  const content = sections.map((section) => {
    if (hasTag(section, "thead")) {
      return withRole(section, "rowgroup", withRole(headerRows[0], "row", columns.map((cell, index) =>
        cloneElement(cell, {
          role: cell.props.role ?? "columnheader", scope: cell.props.scope ?? "col",
          className: [cell.props.className, index === stickyAction && "business-record-sticky-action"].filter(Boolean).join(" "),
        }))));
    }
    if (!hasTag(section, "tbody")) return section;
    return withRole(section, "rowgroup", Children.map(section.props.children, (row) => row &&
      withRole(row, "row", Children.toArray(row.props.children).map((cell, index) => {
        if (statusRow) return cloneElement(cell, { role: cell.props.role ?? "cell" });
        const text = labels[index];
        const action = /^(操作|查看|详情)$/.test(text);
        const selection = index === 0 && /^(选择|勾选)$/.test(text);
        const identity = index === (/^(选择|勾选)$/.test(labels[0]) ? 1 : 0);
        const className = [cell.props.className, action && "record-actions-cell", index === stickyAction && "business-record-sticky-action",
          selection && "business-record-selection", identity && "business-record-identity"].filter(Boolean).join(" ");
        return cloneElement(cell, { role: cell.props.role ?? (hasTag(cell, "th") ? "rowheader" : "cell"), className },
          createElement("span", { className: "record-field-label", "aria-hidden": true }, translateLabel(text)), cell.props.children);
      }))));
  });
  return cloneElement(table, {
    role: table.props.role ?? "table",
    "aria-label": table.props["aria-label"] ?? label,
  }, content);
}
