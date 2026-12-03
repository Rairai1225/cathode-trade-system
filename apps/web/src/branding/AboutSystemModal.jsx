import FirstUseGuides from "../trial/FirstUseGuides";
import {
  buildAboutSystemContent,
  getBrandingBoundaryText,
} from "./branding-utils.mjs";
import {
  buildP1TrialSummary,
  getP1TrialBoundaryText,
} from "../trial/trial-utils.mjs";

export default function AboutSystemModal({ onClose }) {
  const about = buildAboutSystemContent();
  const trial = buildP1TrialSummary();

  return (
    <div className="modal-backdrop about-system-backdrop" role="presentation">
      <section className="modal-panel wide-modal about-system-modal" role="dialog" aria-modal="true" aria-label="关于系统">
        <div className="modal-header">
          <div>
            <span className="field-label">关于系统</span>
            <h3>{about.name}</h3>
          </div>
          <button data-dialog-dismiss="true" className="ghost-button compact" onClick={onClose} type="button">
            关闭
          </button>
        </div>

        <div className="about-system-body">
          <div className="about-system-hero">
            <span className="status-badge success">{about.version}</span>
            <p>{about.positioning}</p>
          </div>

          <section>
            <h4>一笔订单怎么加工</h4>
            <p>{about.goal}</p>
          </section>

          <section>
            <h4>可以查什么</h4>
            <p>{about.collaboration}</p>
            <div className="about-capability-list">
              {about.capabilities.map((capability) => (
                <span key={capability}>{capability}</span>
              ))}
            </div>
          </section>

          <section className="about-boundary">
            <h4>办理海关手续</h4>
            <p>{getBrandingBoundaryText()}</p>
          </section>

          <section className="about-trial">
            <h4>第一次使用</h4>
            <p>{trial.goal}</p>
            <FirstUseGuides />
            <p>{getP1TrialBoundaryText()}</p>
          </section>

          <section className="about-contribution">
            <h4>关于演示数据</h4>
            <p>{about.contribution}</p>
          </section>
        </div>
      </section>
    </div>
  );
}
