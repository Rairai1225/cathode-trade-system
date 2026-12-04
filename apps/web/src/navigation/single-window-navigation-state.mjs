export function getCurrentCollapsibleGroupLabel(currentRouteKey, sections = []) {
  const currentSection = sections.find((section) => (
    section.collapsible && section.items.some((item) => item.key === currentRouteKey)
  ));
  return currentSection?.label || "";
}

export function expandGroup(expandedLabels, sectionLabel) {
  if (!sectionLabel || expandedLabels.includes(sectionLabel)) return expandedLabels;
  return [...expandedLabels, sectionLabel];
}

export function toggleGroup(expandedLabels, sectionLabel) {
  if (expandedLabels.includes(sectionLabel)) {
    return expandedLabels.filter((label) => label !== sectionLabel);
  }
  return expandGroup(expandedLabels, sectionLabel);
}
