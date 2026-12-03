import common from "./common.mjs";

export const languages = { "zh-CN": "简体中文", en: "English", ja: "日本語" };
export const preferenceKey = "cathode-trade-language";
const dictionary = new Map();
let patterns = [];
const cache = new Map();
const listeners = new Set();
function readPreference() {
  try { return localStorage.getItem(preferenceKey); } catch { return null; }
}
let current = readPreference();
if (!Object.hasOwn(languages, current)) current = "zh-CN";
export const getLocale = () => current;
export function subscribeLocale(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function setLocale(locale, persist = true) {
  if (!Object.hasOwn(languages, locale)) return;
  if (persist) { try { localStorage.setItem(preferenceKey, locale); } catch { /* Private browsing. */ } }
  if (locale === current) return;
  current = locale;
  if (typeof document !== "undefined") document.documentElement.lang = current;
  for (const listener of listeners) listener();
}
if (typeof window !== "undefined") {
  document.documentElement.lang = current;
  window.addEventListener("storage", event => {
    if (event.key === preferenceKey) setLocale(event.newValue || "zh-CN", false);
  });
}
const normalize = value => value.trim().replace(/\s+/gu, " ");
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function registerCatalogs(...catalogs) {
  // Common entries take precedence wherever the source has one shared meaning.
  for (const catalog of [...catalogs, common]) {
    for (const [source, target] of Object.entries(catalog)) {
      if (Array.isArray(target) && target.length === 2) dictionary.set(normalize(source), target);
    }
  }
  patterns = [];
  for (const [key, translations] of dictionary) {
    if (!/\{\d+\}/.test(key)) continue;
    const parts = key.split(/(\{\d+\})/g);
    const slots = [];
    const literalLength = parts.filter(part => !/^\{\d+\}$/.test(part)).join("").length;
    if (!literalLength) continue;
    const expression = parts.map(part => {
      const m = /^\{(\d+)\}$/.exec(part);
      if (!m) return escape(part);
      slots.push(Number(m[1]));
      return "(.+?)";
    }).join("");
    patterns.push({ key, re: new RegExp("^"+expression+"$", "u"), start: parts[0], end: parts.at(-1), slots, translations, literalLength });
  }
  patterns.sort((a,b) => b.literalLength-a.literalLength);
  cache.clear();
}
registerCatalogs();
export function translateUI(value, locale = current) {
  if (typeof value !== "string" || locale === "zh-CN" || !Object.hasOwn(languages, locale) || !/[\u3400-\u9fff]/u.test(value)) return value;
  const key = normalize(value);
  const cacheKey = locale + "\0" + key;
  let translated = cache.get(cacheKey);
  if (translated === undefined) {
    const index = locale === "en" ? 0 : 1;
    translated = dictionary.get(key)?.[index];
    if (translated === undefined) {
      for (const rule of patterns) {
        if ((rule.start && !key.startsWith(rule.start)) || (rule.end && !key.endsWith(rule.end))) continue;
        const match = rule.re.exec(key);
        if (!match) continue;
        const args = [];
        rule.slots.forEach((slot,i) => { const raw=match[i + 1];args[slot] = dictionary.get(normalize(raw))?.[index] ?? raw; });
        // A count suffix can only describe a count. An arbitrary sentence ending in 条
        // should be matched as a whole or left intact rather than half translated.
        if (/^\{0\}\s*(条|个|项|笔|页|张|次|份)$/.test(rule.key) && !/^[+-]?[\d,.]+$/.test(match[1])) continue;
        let message = rule.translations[index];
        if (locale === "en") {
          // Inflect the template noun before inserting any user-provided text.
          message = message.replace(/\{(\d+)\} (records|items|rows|results|lots|batches|entries|alerts|days|weeks|months|tasks|documents|routes|labels|copies)\b/g,
            (part,slot,noun) => {
              if (Number(match[rule.slots.indexOf(Number(slot))+1]) !== 1) return part;
              const singular = ({batches:"batch",entries:"entry",copies:"copy"})[noun] || noun.slice(0,-1);
              return "{"+slot+"} "+singular;
            });
        }
        translated = message.replace(/\{(\d+)\}/g, (_,slot)=>args[slot] ?? "");
        break;
      }
    }
    // Unknown text may be author-entered or master data. Keep it verbatim.
    translated ??= key;
    if (cache.size >= 12000) cache.clear();
    cache.set(cacheKey, translated);
  }
  return translated === key ? value : value.match(/^\s*/u)[0]+translated+value.match(/\s*$/u)[0];
}

// Translate composite JSX labels as a sentence while preserving record names and markup.
export function translateChildren(value, locale) {
  if (typeof value === "string") return translateUI(value, locale);
  if (!Array.isArray(value)) return value;
  if (value.every(part => typeof part === "string" || typeof part === "number")) {
    const source = value.join("");
    const full = translateUI(source, locale);
    if (full !== source) return full;
  }
  return value.map(part => translateChildren(part, locale));
}
