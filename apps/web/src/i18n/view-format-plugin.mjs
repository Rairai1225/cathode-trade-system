// Apply locale at display boundaries. Do not change data passed to forms or APIs.
import { parseSync } from "rolldown/utils";
export function viewFormatPlugin() {
  return {
    name: "trade-view-format", enforce: "pre",
    transform(source, id) {
      const file = id.split("?")[0];
      if (!/\/apps\/web\/src\/.*\.(?:jsx?|mjs)$/.test(file) || file.includes("/i18n/")) return;
      const edits = [];
      const rawField = /^(?:remark|remarks|notes?|memo|fileName|email|phone|address|.*(?:NameSnapshot|NoSnapshot|Code|BatchNo|OrderNo|LocationName)|customerName|companyName|supplierName|carrierName|buyerName|productName|materialName|projectName|stockLocation|descriptionText)$/;
      const snippet = n => source.slice(n.start,n.end);
      function isRaw(n) {
        if (!n) return false;
        if (n.type==="ChainExpression") return isRaw(n.expression);
        if (n.type==="CallExpression" && ["display","show","cleanText","formatText"].includes(n.callee.name)) return isRaw(n.arguments[0]);
        if (n.type!=="MemberExpression" || n.computed) return false;
        const prop=n.property.name;
        return rawField.test(prop) || (prop==="name" && !/role|menu|section|label|action|field|tab|config|permission|brand|^about$|system_?info|system_?about/i.test(snippet(n.object)));
      }
      function protectChild(n) {
        if (isRaw(n)) { edits.push([n.start,n.end,"__tradeOriginal("+snippet(n)+")"]);return; }
        // A composite option can contain both an author-entered name and a translated role.
        if (n?.type === "TemplateLiteral" && n.expressions.some(isRaw)) {
          const parts = [];
          n.quasis.forEach((quasi,index) => {
            if (quasi.value.cooked) parts.push(JSON.stringify(quasi.value.cooked));
            const expression = n.expressions[index];
            if (expression) parts.push(isRaw(expression) ? "__tradeOriginal("+snippet(expression)+")" : "String("+snippet(expression)+")");
          });
          edits.push([n.start,n.end,"["+parts.join(",")+"]"]);
          return;
        }
        if (n?.type==="LogicalExpression" && ["||","??"].includes(n.operator)) { protectChild(n.left);protectChild(n.right); }
        if (n?.type==="ConditionalExpression") { protectChild(n.consequent);protectChild(n.alternate); }
      }
      function visit(n,parent) {
        if (!n || typeof n!=="object") return;
        if (n.type==="JSXExpressionContainer" && parent?.type==="JSXElement") {
          const tag=parent.openingElement.name.name;
          if (typeof tag==="string" && /^[a-z]/.test(tag) && tag!=="textarea") protectChild(n.expression);
        }
        if (["CallExpression","NewExpression"].includes(n.type) && n.callee?.type==="MemberExpression") {
          const method=n.callee.property?.name,arg=n.arguments[0];
          const nativeMessage = n.callee.object?.name === "window" && ["confirm","alert","prompt"].includes(method);
          const notification = n.callee.object?.name === "toast" && ["success","error","info","warning","loading"].includes(method);
          if (arg && (nativeMessage || notification)) edits.push([arg.start,arg.end,"__tradeTranslate("+snippet(arg)+")"]);
          if (arg?.type==="Literal" && arg.value==="zh-CN" && (/^toLocale/.test(method)||n.callee.object?.name==="Intl")) edits.push([arg.start,arg.end,"__tradeLocale()"]);
        }
        for (const v of Object.values(n)) {
          if (Array.isArray(v)) for (const child of v) visit(child,n);
          else if (v && typeof v==="object" && v.type) visit(v,n);
        }
      }
      visit(parseSync(file,source).program,null);
      if (!edits.length) return;
      let result=source;
      for (const [a,b,text] of edits.sort((x,y)=>y[0]-x[0])) result=result.slice(0,a)+text+result.slice(b);
      return {code:'import {getLocale as __tradeLocale, translateUI as __tradeTranslate} from "@trade-locale/core";\nimport {originalValue as __tradeOriginal} from "@trade-locale/host";\n'+result,map:null};
    },
  };
}
