export const MOBILE_NAVIGATION_MEDIA_QUERY = "(max-width: 860px)";

export function getMobileExpandedSectionLabel(currentRoute, sections = []) {
  const section = sections.find((item) => item.items.some((menuItem) => menuItem.key === currentRoute));
  return section?.collapsible ? section.label : "";
}

export function toggleMobileExpandedSectionLabel(currentLabel, sectionLabel, currentRoute, sections = []) {
  const section = sections.find((item) => item.label === sectionLabel);
  if (!section?.collapsible) return currentLabel;

  const currentRouteLabel = getMobileExpandedSectionLabel(currentRoute, sections);
  if (sectionLabel === currentRouteLabel && currentLabel === sectionLabel) return currentLabel;
  return currentLabel === sectionLabel ? "" : sectionLabel;
}
