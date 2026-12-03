import { countAlertItems } from "../dashboard/dashboard-utils.mjs";

export function DashboardSection({ title, subtitle, resource, emptyText, children }) {
  const itemCount =
    typeof resource?.data?.total === "number"
      ? resource.data.total
      : resource?.data
        ? countAlertItems(resource.data.items || resource.data)
        : 0;

  return (
    <section className="dashboard-section">
      <div className="dashboard-section-header">
        <div>
          <h3>{title}</h3>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {!resource?.loading && !resource?.error ? <span>{itemCount} 项</span> : null}
      </div>

      {resource?.loading ? <div className="section-state">正在加载</div> : null}
      {resource?.error ? <div className="section-error">{resource.error}</div> : null}
      {!resource?.loading && !resource?.error && itemCount === 0 ? (
        <div className="section-empty">{emptyText || "暂无数据"}</div>
      ) : null}
      {!resource?.loading && !resource?.error && itemCount > 0 ? children : null}
    </section>
  );
}
