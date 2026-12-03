import { ledgerDictionaryDefaults } from "packages-shared/business-enums";
import { normalizeDictionaryItems } from "../customers/customer-utils.mjs";

// A category name selects a dictionary. Directory lookups use their existing API paths.
export async function loadLedgerOptions(sources, request) {
  const entries = Object.entries(sources);
  const results = await Promise.allSettled(entries.map(async ([, source]) => {
    const category = typeof source === "string" ? source : null;
    const path = category ? `/dictionaries/by-type/${category}?enabled=all` : source.path;
    const data = await request(path);
    if (!Array.isArray(data?.items)) throw new Error("选项列表不完整");
    if (!category) return data.items;
    // Older synthetic stores have no rows for these categories. A configured
    // category with zero enabled rows must stay empty.
    const items = data.items.length
      ? data.items.filter(item => item.isEnabled)
      : ledgerDictionaryDefaults[category].map(value => ({ value }));
    return normalizeDictionaryItems({ items });
  }));
  const options = {};
  const unavailable = [];
  results.forEach((result, index) => {
    const [key, source] = entries[index];
    if (result.status === "fulfilled") options[key] = result.value;
    else {
      options[key] = [];
      unavailable.push(typeof source === "string" ? source : source.label);
    }
  });
  return { options, unavailable };
}
