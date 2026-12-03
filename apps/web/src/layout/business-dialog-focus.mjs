// Give both existing business forms and read-only record dialogs one focus stack.
export function manageBusinessDialogFocus(main) {
  if (!main) return;
  const selector = '.modal-panel[role="dialog"][aria-modal="true"]';
  const controls = 'button,a[href],input:not([type="hidden"]),select,textarea,summary,[tabindex],[contenteditable="true"]';
  const root = document.documentElement;
  let stack = [];
  let pending = null;
  let inertSiblings = new Set();

  function rendered(node) {
    return node?.isConnected && node.getClientRects().length > 0 &&
      getComputedStyle(node).visibility !== "hidden" && !node.closest('[hidden],[aria-hidden="true"]');
  }
  const enabled = node => rendered(node) && !node.matches(":disabled") && !node.closest("[inert]");
  function closeButton(panel) {
    return [...panel.querySelectorAll("button")].find(button => button.closest(selector) === panel &&
      (button.hasAttribute("data-dialog-dismiss") || /^(关闭(?:弹窗|窗口|对话框)?|取消)$/.test((button.getAttribute("aria-label") || button.textContent).trim())));
  }
  function focusInside(panel) {
    const entry = [...panel.querySelectorAll(controls)].find(node => enabled(node) && node.tabIndex >= 0);
    if (entry) entry.focus({preventScroll:true});
    else { panel.tabIndex = -1;panel.focus({preventScroll:true}); }
  }
  function capture(node) {
    if (!node) return null;
    const positions = [];
    for (let parent=node.parentElement;parent;parent=parent.parentElement) {
      if (parent.scrollTop || parent.scrollLeft || parent===document.scrollingElement)
        positions.push([parent,parent.scrollLeft,parent.scrollTop]);
    }
    const row = node.closest("tr,.record-card,li,article");
    return {node,positions,route:location.href,row};
  }
  function restore(origin,top) {
    if (!origin || origin.route!==location.href) return;
    for (const [node,left,topOffset] of origin.positions) {
      if (node.isConnected && (node.scrollTop!==topOffset || node.scrollLeft!==left)) node.scrollTo({left,top:topOffset,behavior:"instant"});
    }
    if (enabled(origin.node) && (!top || top.contains(origin.node))) origin.node.focus({preventScroll:true});
    else if (top) focusInside(top);
    else {
      const alternative = origin.row?.isConnected && [...origin.row.querySelectorAll(controls)].find(enabled);
      (alternative || main).focus({preventScroll:true});
    }
  }
  function clearInert() {
    for (const el of inertSiblings) el.inert=false;
    inertSiblings.clear();
  }
  function isolate(panel) {
    // Inert only sibling branches. This also works for fields located inside the original form.
    for(let child=panel;child && child!==document.body;child=child.parentElement) {
      for(const sibling of child.parentElement?.children || []) {
        if(sibling!==child && !sibling.inert && !sibling.matches("script,style,link,[role=status],[aria-live]")) {
          sibling.inert=true; inertSiblings.add(sibling);
        }
      }
    }
  }
  function sync() {
    const previous=stack, last=previous.at(-1);
    const mounted=[...main.querySelectorAll(selector)].filter(panel=>!panel.closest("[hidden]") && closeButton(panel));
    let next=previous.filter(entry=>mounted.includes(entry.panel));
    for(const panel of mounted) {
      if(next.some(item=>item.panel===panel)) continue;
      const backdrop=panel.closest(".modal-backdrop");
      const origin=pending || capture(document.activeElement?.closest(controls));
      next.push({panel,backdrop,origin});pending=null;
    }
    const top=next.at(-1);
    if(top===last && next.length===previous.length) return;
    clearInert();
    for (const removed of previous.filter(entry=>!next.includes(entry))) {
      if(typeof removed.backdrop?.hidePopover==="function" && removed.backdrop.matches(":popover-open")) removed.backdrop.hidePopover();
    }
    for(const entry of next.filter(entry=>!previous.includes(entry))) {
      const layer=entry.backdrop;
      if(layer && typeof layer.showPopover==="function") {
        layer.setAttribute("popover","manual");
        if (!layer.matches(":popover-open")) layer.showPopover();
      }
    }
    stack=next;
    root.classList.toggle("has-business-dialog",!!top);
    if(top) isolate(top.panel);
    if(top && !previous.includes(top)) {
      if (!top.panel.contains(document.activeElement)) focusInside(top.panel);
    } else if (last) {
      const closed=previous.filter(entry=>!next.includes(entry));
      // Closing nested layers together should return to the outer opener still on the page.
      const target=closed.find(entry=>entry.origin?.node?.isConnected && (!top || top.panel.contains(entry.origin.node)));
      restore((target || last).origin,top?.panel);
    }
  }
  function remember(event) {
    const target=event.target.closest?.(controls+',tr,[role="button"]');
    if (target && (main.contains(target) || target.matches('[aria-haspopup="dialog"]'))) {
      pending=capture(target);
    }
  }
  function keydown(event) {
    const panel=stack.at(-1)?.panel;
    if (!panel || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if(event.key==="Escape") {
      const close=closeButton(panel);
      if(close && !close.disabled) {event.preventDefault();close.click();}
      return;
    }
    if(event.key!=="Tab") return;
    const items=[...panel.querySelectorAll(controls)].filter(node=>node.tabIndex>=0 && enabled(node));
    const first=items[0],last=items.at(-1),active=document.activeElement;
    if(!first || active===panel || !panel.contains(active) || (event.shiftKey?active===first:active===last)) {
      event.preventDefault();(event.shiftKey?last:first)?.focus({preventScroll:true});
    }
  }
  const observer=new MutationObserver(changes=>{
    if(changes.some(change=>change.type==="attributes" ||
      [...change.addedNodes,...change.removedNodes].some(node=>node.nodeType===1 &&
        (node.matches(selector) || node.querySelector(selector))))) sync();
  });
  document.addEventListener("click",remember,true);
  document.addEventListener("keydown",keydown);
  observer.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:["role","hidden","aria-modal"]});
  sync();
  return ()=>{
    observer.disconnect();clearInert();root.classList.remove("has-business-dialog");
    document.removeEventListener("click",remember,true);document.removeEventListener("keydown",keydown);
  };
}
