import { Children, cloneElement, createElement as h, forwardRef, useContext, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LanguageMenu, LocaleContext } from "../i18n/language-menu.mjs";
import { translateUI } from "../i18n/locale.mjs";

function DialogFrame({ open, title, onClose, children, className = "", id }) {
  const locale = useContext(LocaleContext);
  const heading = useId();
  const dismiss = translateUI("关闭",locale);
  return h("div", {
    className:"modal-backdrop record-backdrop", hidden:!open,
    onClick:event=>event.stopPropagation(),
  }, h("section", {
    className:"modal-panel record-dialog "+className,
    role:open?"dialog":undefined, "aria-modal":open||undefined, "aria-labelledby":heading, id,
  },
    h("header",{className:"modal-header record-dialog-header"},
      h("h2",{id:heading},typeof title==="string"?translateUI(title,locale):title),
      h(LanguageMenu),
      h("button",{type:"button",className:"record-dialog-close","data-dialog-dismiss":"true",
        "aria-label":dismiss,title:dismiss,onClick:onClose},h("span",{"aria-hidden":"true"},"×"))),
    h("div",{className:"modal-body record-dialog-body"},children)));
}

export function RecordDialog({ open, title, onClose, children, className, ...props }) {
  if (!open) return null;
  const frame = h(DialogFrame,{open,title,onClose,className,id:props.id},children);
  const main = typeof document === "undefined" ? null : document.querySelector("main.content-area");
  return main ? createPortal(frame,main) : frame;
}

// Keep disclosed fields mounted inside their original form. The focus manager puts
// the open backdrop in the browser's top layer without relocating form controls.
export const DisclosureDialog = forwardRef(function DisclosureDialog({children,onToggle,...props},forwardedRef) {
  const [open,setOpen] = useState(false);
  const details = useRef(null);
  const dialogId = useId();
  const parts = Children.toArray(children);
  const index = parts.findIndex(part => part?.type === "summary" || part?.type?.nativeTag === "summary");
  if(index < 0) return h("details",{...props,ref:forwardedRef,onToggle},children);
  const summary = parts[index];
  function assignRef(node) {
    details.current=node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if(forwardedRef) forwardedRef.current=node;
  }
  function toggle(event) {
    setOpen(event.currentTarget.open);
    onToggle?.(event);
  }
  function close() {
    if(details.current) details.current.open=false;
    setOpen(false);
  }
  return h("details",{...props,ref:assignRef,onToggle:toggle,"data-dialog-disclosure":""},
    cloneElement(summary,{"aria-haspopup":"dialog","aria-controls":dialogId,"aria-expanded":open,
      onClick:event=>{
        summary.props.onClick?.(event);
        if(event.defaultPrevented)return;
        event.preventDefault();
        details.current.open=true;
        setOpen(true);
      }}),
    h(DialogFrame,{id:dialogId,open,onClose:close,title:summary.props.children},
      parts.filter((_,i)=>i!==index)));
});
