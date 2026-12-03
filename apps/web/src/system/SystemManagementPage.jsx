import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

const pageConfig = {
  "system-users": {
    title: "用户管理",
    description: "维护内部试用账号、部门、角色和启停状态。第一版统一使用演示密码，不接 OA / SSO。",
    endpoint: "/users",
    columns: [
      ["name", "姓名", "no"],
      ["email", "邮箱", "no"],
      ["department", "部门", "no"],
      ["role", "角色"],
      ["status", "状态"],
    ],
  },
  "system-roles": {
    title: "角色管理",
    description: "查看角色定义和权限数量。第一版支持基础权限配置，复杂组织继承留到后续阶段。",
    endpoint: "/roles",
    columns: [
      ["code", "角色编码", "no"],
      ["name", "角色名称"],
      ["status", "状态"],
      ["permissions", "权限数"],
    ],
  },
  "system-permissions": {
    title: "权限说明",
    description: "查看页面、按钮、系统和日志权限编码，以及默认角色权限矩阵。",
    endpoint: "/permissions",
    columns: [
      ["code", "权限编码", "no"],
      ["name", "权限名称"],
      ["category", "类别"],
      ["menuKey", "菜单", "no"],
      ["actionKey", "动作", "no"],
    ],
  },
  "audit-login-logs": {
    title: "登录日志",
    description: "记录登录成功、登录失败、失败原因、角色、IP 和浏览器信息。",
    endpoint: "/audit/login-logs",
    columns: [
      ["createdAt", "时间", "no"],
      ["email", "邮箱", "no"],
      ["roleName", "角色"],
      ["loginResult", "结果"],
      ["failureReason", "失败原因"],
    ],
  },
  "audit-operation-logs": {
    title: "操作日志",
    description: "记录系统管理和关键页面操作，便于内部审计和问题追溯。",
    endpoint: "/audit/operation-logs",
    columns: [
      ["createdAt", "时间", "no"],
      ["userNameSnapshot", "用户", "no"],
      ["module", "模块"],
      ["actionName", "动作"],
      ["result", "结果"],
    ],
  },
  "audit-business-logs": {
    title: "业务日志",
    description: "记录确认入库、外发出库、生产关务确认、出口出库、任务风险闭环等关键业务动作。",
    endpoint: "/audit/business-logs",
    columns: [
      ["createdAt", "时间", "no"],
      ["userNameSnapshot", "用户", "no"],
      ["module", "模块"],
      ["businessEventType", "事件类型"],
      ["actionName", "动作"],
      ["targetCode", "对象编号", "no"],
      ["result", "结果"],
    ],
  },
};

function formatCell(value) {
  if (Array.isArray(value)) return String(value.length);
  if (value === null || value === undefined || value === "") return "-";
  if (String(value).match(/^\d{4}-\d{2}-\d{2}T/)) return String(value).slice(0, 19).replace("T", " ");
  return String(value);
}

function getItems(routeKey, data) {
  if (!data) return [];
  if (routeKey === "system-permissions") return data.permissions || [];
  return data.items || [];
}

export default function SystemManagementPage({ routeKey }) {
  const config = pageConfig[routeKey] || pageConfig["system-users"];
  const [keyword, setKeyword] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const path = useMemo(() => {
    const query = keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : "";
    return `${config.endpoint}${query}`;
  }, [config.endpoint, keyword]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiRequest(path)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message || "加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const items = getItems(routeKey, data);

  return (
    <section className="system-page">
      <div className="page-heading">
        <p className="eyebrow">系统管理</p>
        <h2>{config.title}</h2>
        <p>{config.description}</p>
      </div>

      <div className="module-surface">
        <div className="toolbar-row">
          <label>
            关键词
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索用户、角色、动作或对象" />
          </label>
          <button className="ghost-button" onClick={() => setKeyword("")} type="button">
            重置
          </button>
        </div>

        {loading ? <div className="section-empty">正在加载</div> : null}
        {error ? <div className="form-error">{error}</div> : null}
        {!loading && !error ? (
          <BusinessRecordList label={config.title}>
            <table className="data-table">
              <thead>
                <tr>
                  {config.columns.map(([, label]) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id || item.code}>
                    {config.columns.map(([field, , translate]) => (
                      <td key={field} translate={translate}>{formatCell(item[field])}</td>
                    ))}
                  </tr>
                ))}
                {!items.length ? (
                  <tr>
                    <td colSpan={config.columns.length}>暂无记录</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </BusinessRecordList>
        ) : null}
      </div>
    </section>
  );
}
