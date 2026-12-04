import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Boxes, ChevronDown, ClipboardCheck, FolderOpen, Gauge, Layers3, LayoutDashboard,
  ListTree, ScanLine, Settings2, Workflow, X,
} from "lucide-react";
import { getShortSystemName } from "../branding/branding-utils.mjs";
import { MOBILE_NAVIGATION_MEDIA_QUERY } from "../mobile-navigation-utils.mjs";
import {
  expandGroup,
  getCurrentCollapsibleGroupLabel,
  toggleGroup,
} from "./single-window-navigation-state.mjs";
import "./GlobalNavigation.css";

const groupIcons = {
  "总览与驾驶舱": Gauge, "业务主线": Workflow, "现场操作": ScanLine,
  "风险与协同": ClipboardCheck, "资料与合规": FolderOpen, "基础资料": Boxes, "系统管理": Settings2,
};

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mediaQuery = window.matchMedia(query);
    const handleChange = (event) => setMatches(event.matches);
    setMatches(mediaQuery.matches);
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [query]);

  return matches;
}

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(
    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )).filter((element) => element.getClientRects().length > 0 && !element.closest('[hidden], [aria-hidden="true"]'));
}

// Keep the current scroll offset reachable when collapsing removes the bottom of the menu.
function preserveMenuScroll(container) {
  if (container.scrollTop > 0) {
    container.style.setProperty("--menu-scroll-floor", `${Math.ceil(container.scrollTop + container.clientHeight)}px`);
  } else {
    container.style.removeProperty("--menu-scroll-floor");
  }
}

function trimMenuScrollFloor(event) {
  const container = event.currentTarget;
  const floor = Number.parseFloat(container.style.getPropertyValue("--menu-scroll-floor"));
  if (container.clientHeight > 0 && container.scrollTop + container.clientHeight < floor) {
    preserveMenuScroll(container);
  }
}

export function useSingleWindowNavigation({
  currentRouteKey,
  sections,
  workspaceRef,
  contentRef,
  onNavigate,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isMobile = useMediaQuery(MOBILE_NAVIGATION_MEDIA_QUERY);
  const triggerRef = useRef(null);
  const drawerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const menuScrollRef = useRef(null);
  const currentItemRef = useRef(null);
  const drawerWasOpenRef = useRef(false);
  const focusAfterCloseRef = useRef("trigger");
  const previousBodyOverflowRef = useRef("");
  const previousRouteRef = useRef(currentRouteKey);
  const menuDestinationRef = useRef(null);
  const revealCurrentItemRef = useRef(false);

  const currentGroupLabel = useMemo(
    () => getCurrentCollapsibleGroupLabel(currentRouteKey, sections),
    [currentRouteKey, sections],
  );
  const [expandedGroupLabels, setExpandedGroupLabels] = useState(
    () => expandGroup([], currentGroupLabel),
  );

  const closeDrawer = useCallback((focusTarget = "trigger") => {
    focusAfterCloseRef.current = focusTarget;
    setDrawerOpen(false);
  }, []);

  const openDrawer = useCallback(() => {
    focusAfterCloseRef.current = "trigger";
    setDrawerOpen(true);
  }, []);

  const toggleMenuGroup = useCallback((sectionLabel) => {
    revealCurrentItemRef.current = false;
    if (menuScrollRef.current) preserveMenuScroll(menuScrollRef.current);
    setExpandedGroupLabels((labels) => toggleGroup(labels, sectionLabel));
  }, []);

  const navigateFromMenu = useCallback((routeKey) => {
    menuDestinationRef.current = routeKey === currentRouteKey ? null : routeKey;
    revealCurrentItemRef.current = false;
    if (isMobile) closeDrawer("content");
    onNavigate(routeKey);
  }, [closeDrawer, currentRouteKey, isMobile, onNavigate]);

  useLayoutEffect(() => {
    revealCurrentItemRef.current = menuDestinationRef.current !== currentRouteKey;
    menuDestinationRef.current = null;
    setExpandedGroupLabels((labels) => expandGroup(labels, currentGroupLabel));
  }, [currentGroupLabel, currentRouteKey]);

  useEffect(() => {
    if (previousRouteRef.current === currentRouteKey) return;
    previousRouteRef.current = currentRouteKey;
    if (drawerOpen) closeDrawer("content");
  }, [closeDrawer, currentRouteKey, drawerOpen]);

  useEffect(() => {
    if (isMobile) return;
    if (drawerOpen) closeDrawer("content");
  }, [closeDrawer, drawerOpen, isMobile]);

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;

    if (!isMobile || !drawerOpen) {
      if (workspace) workspace.inert = false;
      if (drawerWasOpenRef.current) {
        drawerWasOpenRef.current = false;
        document.body.style.overflow = previousBodyOverflowRef.current;
        const focusTarget = focusAfterCloseRef.current === "content"
          ? contentRef.current
          : triggerRef.current;
        focusTarget?.focus({ preventScroll: true });
      }
      return undefined;
    }

    drawerWasOpenRef.current = true;
    previousBodyOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    if (workspace) workspace.inert = true;
    const frame = window.requestAnimationFrame(() => {
      if (!drawerRef.current?.contains(document.activeElement)) {
        closeButtonRef.current?.focus({ preventScroll: true });
      }
    });

    return () => {
      window.cancelAnimationFrame(frame);
      if (workspace) workspace.inert = false;
    };
  }, [contentRef, drawerOpen, isMobile, workspaceRef]);

  useEffect(() => {
    if (!isMobile || !drawerOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer("trigger");
        return;
      }
      if (event.key !== "Tab") return;

      const focusableElements = getFocusableElements(drawerRef.current);
      if (focusableElements.length === 0) {
        event.preventDefault();
        closeButtonRef.current?.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [closeDrawer, drawerOpen, isMobile]);

  useLayoutEffect(() => {
    const container = menuScrollRef.current;
    const currentItem = currentItemRef.current;
    if (!revealCurrentItemRef.current || !container || !currentItem?.getClientRects().length) return;

    revealCurrentItemRef.current = false;
    const containerRect = container.getBoundingClientRect();
    const itemRect = currentItem.getBoundingClientRect();
    if (itemRect.top < containerRect.top) {
      container.scrollTop -= containerRect.top - itemRect.top;
    } else if (itemRect.bottom > containerRect.bottom) {
      container.scrollTop += itemRect.bottom - containerRect.bottom;
    }
  }, [currentGroupLabel, currentRouteKey, drawerOpen, expandedGroupLabels, isMobile]);

  useEffect(() => () => {
    if (workspaceRef.current) workspaceRef.current.inert = false;
    if (drawerWasOpenRef.current) {
      document.body.style.overflow = previousBodyOverflowRef.current;
    }
  }, [workspaceRef]);

  return {
    closeButtonRef,
    closeDrawer,
    currentGroupLabel,
    currentItemRef,
    drawerOpen,
    drawerRef,
    expandedGroupLabels,
    isMobile,
    menuScrollRef,
    navigateFromMenu,
    openDrawer,
    toggleGroup: toggleMenuGroup,
    triggerRef,
  };
}

export default function GlobalNavigation({
  currentRouteKey,
  navigation,
  sections,
}) {
  const expandedLabels = new Set(navigation.expandedGroupLabels);

  return (
    <>
      <aside
        aria-hidden={navigation.isMobile && !navigation.drawerOpen ? "true" : undefined}
        aria-label={navigation.isMobile ? "主菜单抽屉" : undefined}
        aria-modal={navigation.isMobile && navigation.drawerOpen ? "true" : undefined}
        className={navigation.drawerOpen
          ? "global-navigation-sidebar global-navigation-sidebar--open"
          : "global-navigation-sidebar"}
        id="primary-navigation-drawer"
        ref={navigation.drawerRef}
        role={navigation.isMobile ? "dialog" : undefined}
      >
        <div className="global-navigation-brand">
          <div aria-hidden="true" className="global-navigation-brand__mark"><Layers3 size={24} strokeWidth={1.6} /></div>
          <div className="global-navigation-brand__copy" aria-label={getShortSystemName()}>
            <strong>三元正极</strong>
            <span>进料加工系统</span>
          </div>
          <button
            aria-label="关闭主菜单"
            className="global-navigation-close"
            onClick={() => navigation.closeDrawer("trigger")}
            ref={navigation.closeButtonRef}
            title="关闭主菜单"
            type="button"
          >
            <X aria-hidden="true" size={19} />
          </button>
        </div>

        <nav
          aria-label="主菜单"
          className="global-navigation-menu"
          onScroll={trimMenuScrollFloor}
          ref={navigation.menuScrollRef}
        >
          {sections.map((section, sectionIndex) => {
            const isCollapsible = Boolean(section.collapsible);
            const GroupIcon = groupIcons[section.label] || ListTree;
            const isExpanded = !isCollapsible || expandedLabels.has(section.label);
            const itemsId = `global-navigation-section-${sectionIndex}`;

            return (
              <section aria-label={section.label} className="global-navigation-section" data-fixed={!isCollapsible || undefined} key={section.label}>
                {isCollapsible ? (
                  <button
                    aria-controls={itemsId}
                    aria-expanded={isExpanded}
                    className="global-navigation-section__toggle"
                    onClick={() => navigation.toggleGroup(section.label)}
                    type="button"
                  >
                    <GroupIcon aria-hidden="true" className="global-navigation-group-icon" size={18} strokeWidth={1.7} />
                    <span>{section.label}</span>
                    <ChevronDown aria-hidden="true" className="global-navigation-section__chevron" size={15} />
                  </button>
                ) : null}

                <div
                  className="global-navigation-section__items"
                  hidden={!isExpanded}
                  id={itemsId}
                >
                  {section.items.map((item) => {
                    const isCurrent = item.key === currentRouteKey;
                    return (
                      <button
                        aria-current={isCurrent ? "page" : undefined}
                        className={isCurrent
                          ? "global-navigation-item global-navigation-item--current"
                          : "global-navigation-item"}
                        key={item.key}
                        onClick={() => navigation.navigateFromMenu(item.key)}
                        ref={isCurrent ? navigation.currentItemRef : undefined}
                        type="button"
                      >
                        {!isCollapsible && <LayoutDashboard aria-hidden="true" size={18} strokeWidth={1.7} />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </nav>
      </aside>

      {navigation.isMobile && navigation.drawerOpen ? (
        <button
          aria-label="关闭主菜单"
          className="global-navigation-overlay"
          onClick={() => navigation.closeDrawer("trigger")}
          tabIndex="-1"
          type="button"
        />
      ) : null}
    </>
  );
}
