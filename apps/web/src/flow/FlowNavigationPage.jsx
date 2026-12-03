import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import {
  FLOW_NAVIGATION_STATUS_UNAVAILABLE_TEXT,
  buildFlowStatusCards,
  getFlowStepTagClass,
  getFlowStepTagLabel,
  getFlowSteps,
} from "./flow-utils.mjs";

const FLOW_INTERNAL_NOTE = "当前流程导航用于内部试用和跨部门对齐，后续正式操作仍以对应业务页面和关务复核结果为准。";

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
  return (
    <div className="flow-link-groups">
      <a className="primary-button compact-link" href={primaryLink.hash}>{primaryLink.label}</a>
      <div className="dashboard-actions flow-secondary-links">
        {secondaryLinks.map((link) => (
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
      <PageGuide {...pageGuideContent.flowNavigation} limitationLabel="P1 暂不支持" />

      <div className="info-surface module-surface">
        <strong>使用方式</strong>
        <p>本页只负责说明流程和跳转入口，不会新增、确认、删除、冲正或修改任何业务数据。</p>
        <p>具体数据维护、确认动作和异常处理仍在对应业务页面完成。</p>
      </div>

      <StatusCards cards={statusCards} sources={sources} />

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>P1 主闭环流程</h2>
            <p>按步骤理解系统用途，再进入对应页面处理数据。</p>
          </div>
          <a className="ghost-button compact" href="#/p1-alerts">直接查看倒挂预警</a>
        </div>
        <div className="flow-steps">
          {steps.map((step, index) => (
            <FlowStepCard index={index} key={step.key} step={step} />
          ))}
        </div>
        <div className="flow-brand-note">
          <p>本流程由业务端牵头梳理，结合关务、仓库、生产/工艺等部门协同需求，形成进料加工主链路内部管理路径。</p>
          <span>{FLOW_INTERNAL_NOTE}</span>
        </div>
      </section>
    </div>
  );
}
