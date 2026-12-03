import { createContext, createElement as h, useContext, useEffect, useId, useRef, useState } from "react";
import { Globe, Check } from "lucide-react";
import { getLocale, languages, setLocale } from "./locale.mjs";

export const LocaleContext = createContext("zh-CN");
const menuNames = { "zh-CN": "选择界面语言", en: "Choose interface language", ja: "表示言語を選択" };

export function LanguageMenu() {
  const locale = useContext(LocaleContext);
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const menuId = useId();
  const title = menuNames[locale];
  function close() {
    setOpen(false); trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  function keys(event) {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault();setOpen(true); }
      return;
    }
    if (event.key === "Escape") { event.preventDefault();event.stopPropagation();close();return; }
    const items = [...root.current.querySelectorAll('[role="menuitemradio"]')];
    const index = items.indexOf(document.activeElement);
    const target = { ArrowDown: (index+1)%items.length, ArrowUp: (index-1+items.length)%items.length, Home: 0, End: items.length-1 }[event.key];
    if (target !== undefined) { event.preventDefault();items[target].focus(); }
  }
  return h("div",{className:"language-picker",ref:root,onKeyDown:keys,onBlur:event=>{ if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }},
    h("button",{ref:trigger,type:"button",className:"language-trigger",title,"aria-label":title,"aria-haspopup":"menu","aria-expanded":open,"aria-controls":open?menuId:undefined,onClick:()=>setOpen(!open)},h(Globe,{size:18,"aria-hidden":"true",strokeWidth:1.7})),
    open && h("div",{className:"language-menu",id:menuId,role:"menu","aria-label":title},Object.entries(languages).map(([code,name])=>
      h("button",{key:code,lang:code,type:"button",role:"menuitemradio","aria-checked":locale===code,tabIndex:locale===code?0:-1,onClick:()=>{setLocale(code);close();}},
        name, code===getLocale() && h(Check,{size:16,"aria-hidden":"true"})))));
}
