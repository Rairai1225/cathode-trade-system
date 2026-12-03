import React, { useSyncExternalStore } from "react";
import { getLocale, registerCatalogs, subscribeLocale, translateUI } from "./i18n/locale.mjs";
import { LocaleContext } from "./i18n/language-menu.mjs";
import "./i18n/language.css";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./components/modal-reflow.css";

const catalogs = import.meta.glob(["./i18n/catalog-*.mjs", "!./i18n/*.test.mjs"], { eager: true, import: "default" });
registerCatalogs(...Object.values(catalogs));
function LocalizedApp() {
  const locale = useSyncExternalStore(subscribeLocale, getLocale);
  React.useEffect(() => { document.title = translateUI("三元正极进料加工系统", locale); }, [locale]);
  return <LocaleContext.Provider value={locale}><App locale={locale} /></LocaleContext.Provider>;
}
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <LocalizedApp />
  </React.StrictMode>,
);
