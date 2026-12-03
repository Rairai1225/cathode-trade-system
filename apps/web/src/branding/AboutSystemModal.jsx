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
          <button className="ghost-button compact" onClick={onClose} type="button">
            关闭
          </button>
        </div>

        <div className="about-system-body">
          <div className="about-system-hero">
            <span className="status-badge success">{about.version}</span>
            <p>{about.subtitle}</p>
          </div>

          <div className="about-system-grid">
            <section>
              <h4>系统定位</h4>
              <p>{about.positioning}</p>
            </section>
            <section>
              <h4>建设目标</h4>
              <p>{about.goal}</p>
            </section>
          </div>

          <section>
            <h4>当前能力</h4>
            <div className="about-capability-list">
              {about.capabilities.map((capability) => (
                <span key={capability}>{capability}</span>
              ))}
            </div>
          </section>

          <section className="about-boundary">
            <h4>边界说明</h4>
            <p>{getBrandingBoundaryText()}</p>
          </section>

          <section className="about-trial">
            <h4>内部试用说明</h4>
            <p>{trial.goal}</p>
            <div className="about-trial-docs">
              {trial.documents.map((document) => (
                <span key={document.key}>{document.label}：{document.href}</span>
              ))}
            </div>
            <p>{getP1TrialBoundaryText()}</p>
          </section>

          <section className="about-contribution">
            <h4>项目推动</h4>
            <p>{about.contribution}</p>
            <p>{about.collaboration}</p>
          </section>
        </div>
      </section>
    </div>
  );
}
