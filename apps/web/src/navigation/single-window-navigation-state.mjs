export function getCollapsibleSectionLabels(sections = []) {
  return sections.filter((section) => section.collapsible).map((section) => section.label);
}

export function getCurrentCollapsibleGroupLabel(currentRouteKey, sections = []) {
  const currentSection = sections.find((section) => (
    section.collapsible && section.items.some((item) => item.key === currentRouteKey)
  ));
  return currentSection?.label || "";
}

export function normalizeTemporaryGroupLabel(
  temporaryExpandedGroupLabel,
  currentRouteKey,
  sections = [],
) {
  const allowedLabels = new Set(getCollapsibleSectionLabels(sections));
  const currentGroupLabel = getCurrentCollapsibleGroupLabel(currentRouteKey, sections);

  if (
    !allowedLabels.has(temporaryExpandedGroupLabel)
    || temporaryExpandedGroupLabel === currentGroupLabel
  ) {
    return "";
  }

  return temporaryExpandedGroupLabel;
}

export function getExpandedGroupLabels({
  currentRouteKey,
  sections = [],
  temporaryExpandedGroupLabel = "",
} = {}) {
  const currentGroupLabel = getCurrentCollapsibleGroupLabel(currentRouteKey, sections);
  const normalizedTemporaryLabel = normalizeTemporaryGroupLabel(
    temporaryExpandedGroupLabel,
    currentRouteKey,
    sections,
  );

  return [currentGroupLabel, normalizedTemporaryLabel].filter(Boolean);
}

export function toggleTemporaryGroupLabel({
  currentRouteKey,
  sections = [],
  sectionLabel,
  temporaryExpandedGroupLabel = "",
} = {}) {
  const allowedLabels = new Set(getCollapsibleSectionLabels(sections));
  const currentGroupLabel = getCurrentCollapsibleGroupLabel(currentRouteKey, sections);

  if (!allowedLabels.has(sectionLabel) || sectionLabel === currentGroupLabel) {
    return normalizeTemporaryGroupLabel(
      temporaryExpandedGroupLabel,
      currentRouteKey,
      sections,
    );
  }

  return temporaryExpandedGroupLabel === sectionLabel ? "" : sectionLabel;
}
