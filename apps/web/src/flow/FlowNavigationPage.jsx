import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import {
  FLOW_NAVIGATION_STATUS_UNAVAILABLE_TEXT,
  buildFlowStatusCards,
  getFlowStepTagClass,
  getFlowStepTagLabel,
  getFlowSteps,
} from "./flow-utils.mjs";

function useFlowSummary(path) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ loading: true, data: null });

  useEffect(() => {
    let active = true;
    apiRequest(path).then(
      (data) => { if (active) setResult({ loading: false, data }); },
      () => { if (active) setResult({ loading: false, data: null }); }
    );
    return () => { active = false; };
  }, [path, attempt]);

  function retry() {
    setResult((previous) => ({ ...previous, loading: true }));
    setAttempt((previous) => previous + 1);
  }

  return { ...result, retry };
}

function StatusCards({ cards, sources }) {
  const incomplete = Object.entries(sources).filter(([key, source]) =>
    !source.loading && cards.some((card) => card.source === key && card.value === null)
  );
  return (
    <>
      <section className="summary-grid" aria-label="保税流程状态" aria-live="polite">
        {cards.map((card) => (
          <div className={`summary-card ${card.tone || ""}`.trim()} key={card.key}>
            <span>{card.label}</span>
            <strong>{card.value ?? (sources[card.source].loading ? "正在加载" : "暂不可用")}</strong>
          </div>
        ))}
      </section>
      {incomplete.length > 0 && (
        <div className="section-error">
          <span role="status">{FLOW_NAVIGATION_STATUS_UNAVAILABLE_TEXT}</span>
          {incomplete.map(([key, source]) => (
            <button type="button" className="ghost-button compact" key={key} onClick={source.retry}>
              重试{source.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function LinkButtons({ primaryLink, secondaryLinks }) {
  const { canViewPage } = usePermissions();
  const visible = link => canViewPage(link.hash.slice(2));
  return (
    <div className="flow-link-groups">
      {visible(primaryLink) && <a className="primary-button compact-link" href={primaryLink.hash}>{primaryLink.label}</a>}
      <div className="dashboard-actions flow-secondary-links">
        {secondaryLinks.filter(visible).map((link) => (
          <a className="ghost-button compact" href={link.hash} key={link.hash}>{link.label}</a>
        ))}
      </div>
    </div>
  );
}

function FlowStepCard({ index, step }) {
  return (
    <article className="flow-step-card">
      <div className="flow-step-marker" aria-label={`步骤 ${index + 1}`}>
        {index + 1}
      </div>
      <div className="flow-step-content">
        <div className="flow-step-header">
          <div>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </div>
          <div className="flow-step-tags">
            {step.tags.map((tag) => (
              <span className={getFlowStepTagClass(tag)} key={tag}>{getFlowStepTagLabel(tag)}</span>
            ))}
          </div>
        </div>

        <div className="flow-step-grid">
          <div>
            <span className="field-label">负责部门</span>
            <strong>{step.owner}</strong>
          </div>
          <div>
            <span className="field-label">注意事项</span>
            <strong>{step.notice}</strong>
          </div>
        </div>

        <div className="flow-actions-block">
          <span className="field-label">关键动作</span>
          <div className="flow-action-list">
            {step.actions.map((action) => (
              <span key={action}>{action}</span>
            ))}
          </div>
        </div>

        <LinkButtons primaryLink={step.primaryLink} secondaryLinks={step.secondaryLinks} />
      </div>
    </article>
  );
}

export default function FlowNavigationPage() {
  const { canViewPage } = usePermissions();
  const p1Summary = useFlowSummary("/dashboard/p1-summary");
  const alertsSummary = useFlowSummary("/p1/alerts/summary");
  const steps = useMemo(() => getFlowSteps(), []);
  const statusCards = buildFlowStatusCards({
    p1Summary: p1Summary.data,
    alertsSummary: alertsSummary.data,
  });
  const sources = {
    p1Summary: { ...p1Summary, label: "业务摘要" },
    alertsSummary: { ...alertsSummary, label: "预警摘要" },
  };

  return (
    <div className="page-stack flow-navigation-page">
      <PageGuide {...pageGuideContent.flowNavigation} />

      <div className="info-surface module-surface">
        <strong>使用方式</strong>
        <p>先找到要办理的步骤，再点按钮进入对应页面。</p>
      </div>

      <StatusCards cards={statusCards} sources={sources} />

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>进料加工业务流程</h2>
            <p>每一步列出了负责部门、需要登记的内容，以及何时更新库存。</p>
          </div>
          {canViewPage("p1-alerts") && <a className="ghost-button compact" href="#/p1-alerts">查看业务异常提醒</a>}
        </div>
        <div className="flow-steps">
          {steps.map((step, index) => (
            <FlowStepCard index={index} key={step.key} step={step} />
          ))}
        </div>
      </section>
    </div>
  );
}
