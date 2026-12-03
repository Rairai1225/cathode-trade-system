import { createElement, forwardRef, Fragment, useContext } from "react";
import { LocaleContext, LanguageMenu } from "./language-menu.mjs";
import { translateUI } from "./locale.mjs";

import { DisclosureDialog } from "../components/record-dialog.mjs";
import { readingSegments } from "../components/reading-segments.mjs";

const types = new Map();
const statusCopy = {
  "启用": [["Active","有効"],["Activate","有効にする"]],
  "停用": [["Inactive","無効"],["Deactivate","無効にする"]],
  "禁用": [["Disabled","無効"],["Disable","無効にする"]],
};
// The same Chinese label can be a state or an instruction.
function displayChild(value, locale, tag, buttonRole) {
  if (typeof value === "string" && Object.hasOwn(statusCopy,value) && locale !== "zh-CN") {
    return statusCopy[value][tag === "button" || buttonRole ? 1 : 0][locale === "en" ? 0 : 1];
  }
  return localChildren(value,locale);
}

const localizable = new Set("a abbr article aside b blockquote button caption code dd details dialog div dl dt em fieldset figcaption footer form h1 h2 h3 h4 h5 h6 header i input label legend li main nav ol optgroup option output p pre section select small span strong summary table tbody td textarea th thead time tr ul".split(" "));
function localChildren(value, locale) {
  if (typeof value === "string") return translateUI(value, locale);
  if (!Array.isArray(value)) return value;
  if (value.every(part => typeof part === "string" || typeof part === "number")) {
    const source = value.join("");
    const full = translateUI(source, locale);
    if (full !== source) return full;
  }
  return value.map(part => localChildren(part, locale));
}
export function originalValue(value) {
  return typeof value === "string" && value ? createElement(Fragment, null, value) : value;
}
// React uses option text as its submission value when a value was omitted.
function sourceOptionText(child) {
  if (typeof child === "string" || typeof child === "number") return String(child);
  if (child == null || typeof child === "boolean") return "";
  if (child.type === Fragment) return sourceOptionText(child.props.children);
  if (Array.isArray(child)) {
    const pieces = child.map(sourceOptionText);
    if (pieces.every(piece => piece !== undefined)) return pieces.join("");
  }
}
export function localizedType(tag) {
  if (tag === "details") return DisclosureDialog;
  if (!localizable.has(tag)) return tag;
  if (types.has(tag)) return types.get(tag);
  const LocalElement = forwardRef(function LocalElement(props,ref) {
    const locale = useContext(LocaleContext);
    const result = { ...props, ...(ref ? {ref} : {}) };
    if (tag === "button" && /^(关闭(?:弹窗|窗口|对话框)?|取消)$/.test(props["aria-label"] || props.children)) {
      result["data-dialog-dismiss"]="true";
    }
    if (locale !== "zh-CN" && props.translate !== "no") {
      for (const attr of ["aria-label","aria-description","aria-valuetext","placeholder","title","alt","label"]) {
        if (typeof props[attr] === "string") result[attr]=translateUI(props[attr],locale);
      }
      // An unlabeled option's implicit value is its original text, in every language.
      if (tag === "option" && props.value == null) result.value=sourceOptionText(props.children);
      if (tag !== "textarea" && props.children !== undefined) result.children=displayChild(props.children,locale,tag,props.role === "button");
    }
    if (typeof result.children === "string" && (tag === "p" || tag === "dd" || (tag === "div" && /(?:boundary|notice|guide|explanation|policy|description)/.test(props.className || "")))) {
      const segments = readingSegments(result.children);
      if (segments.length > 1) result.children = segments.map((sentence,index) =>
        createElement("span",{className:"reading-segment",key:index},sentence));
    }
    if (typeof props.className === "string" && props.className.split(/\s+/).includes("modal-header")) {
      const parts = Array.isArray(result.children) ? [...result.children] : [result.children];
      // Put the language selector next to the dialog's existing close control.
      parts.splice(Math.max(1,parts.length - 1),0,createElement(LanguageMenu,{key:"dialog-locale"}));
      return createElement(tag,result,...parts);
    }
    return createElement(tag,result);
  });
  LocalElement.nativeTag=tag;
  LocalElement.displayName="Localized("+tag+")";
  types.set(tag,LocalElement);
  return LocalElement;
}
