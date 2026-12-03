import { jsxDEV as reactJsxDEV } from "react/jsx-dev-runtime";
import { localizedType } from "./localized-host.mjs";
export { Fragment } from "react/jsx-dev-runtime";
export const jsxDEV = (type,...args) => reactJsxDEV(localizedType(type),...args);
