import { useContext } from "react";
import { LocaleContext } from "../i18n/language-menu.mjs";
import { translateUI } from "../i18n/locale.mjs";
import { adaptBusinessTable } from "./business-record-table.mjs";
import "./responsive-record-table.css";
import "./business-record-list.css";

export default function BusinessRecordList({ children, label, className = "", ...props }) {
  const locale = useContext(LocaleContext);
  const adapted = adaptBusinessTable(children, label, text => translateUI(text, locale));
  const classes = ["table-wrap", className, adapted && "responsive-records business-record-list"].filter(Boolean).join(" ");
  return <div {...props} className={classes}>{adapted ?? children}</div>;
}
