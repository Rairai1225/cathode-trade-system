import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import {
  RAW_MATERIAL_RELABELING_STEPS,
  RELABELING_BOUNDARY_TEXT,
  RELABELING_MODULE_RELATIONSHIPS,
  RELABELING_UNSUPPORTED_ITEMS,
} from "./relabeling-guide-content.mjs";

function RelabelingStepCard({ index, step }) {
  return (
    <article className="mini-card">
      <small>步骤 {index + 1}</small>
      <h3>{step.title}</h3>
      <p>{step.owner}</p>
      <ul className="plain-list">
        {step.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </article>
  );
}

export default function RawMaterialRelabelingGuidePage() {
  return (
    <div className="page-stack relabeling-guide-page">
      <PageGuide {...pageGuideContent.rawMaterialRelabeling} limitationLabel="当前不支持" />

      <div className="info-surface module-surface">
        <strong>先看懂换标关系，再进入后续操作</strong>
        <p>{RELABELING_BOUNDARY_TEXT}</p>
      </div>

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>换标流程八步</h2>
            <p>从到货核对开始，到换标完成后进入入库确认结束。</p>
          </div>
        </div>
        <div className="two-column-grid">
          {RAW_MATERIAL_RELABELING_STEPS.map((step, index) => (
            <RelabelingStepCard index={index} key={step.title} step={step} />
          ))}
        </div>
      </section>

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>和现有模块的关系</h2>
            <p>本页只说明关系，不会替这些模块执行任何写入动作。</p>
          </div>
        </div>
        <div className="two-column-grid">
          {RELABELING_MODULE_RELATIONSHIPS.map((item) => (
            <article className="mini-card" key={item.module}>
              <small>关联模块</small>
              <h3>{item.module}</h3>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>当前不支持</h2>
            <p>这些能力留给后续二维码、标签、PDA 和供应商原标签留存任务。</p>
          </div>
        </div>
        <div className="quick-filter-row">
          {RELABELING_UNSUPPORTED_ITEMS.map((item) => (
            <span className="status-badge muted" key={item}>{item}</span>
          ))}
        </div>
      </section>
    </div>
  );
}
