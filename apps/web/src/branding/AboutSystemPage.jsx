import {
  buildAboutSystemContent,
  getBrandingBoundaryText,
} from "./branding-utils.mjs";
import {
  buildP1TrialSummary,
  getP1TrialBoundaryText,
} from "../trial/trial-utils.mjs";
import "./AboutSystemPage.css";

const CROSS_END_BOUNDARY =
  "网页、移动端与打印使用虚构业务场景。移动扫码和实物打印可在设备上单独核验。";

export default function AboutSystemPage() {
  const about = buildAboutSystemContent();
  const trial = buildP1TrialSummary();

  return (
    <section className="about-system-pilot" aria-labelledby="about-system-pilot-title">
      <header className="about-system-pilot__header">
        <p className="about-system-pilot__eyebrow">系统说明</p>
        <h1 className="about-system-pilot__title" id="about-system-pilot-title">
          {about.name}
        </h1>
        <p className="about-system-pilot__subtitle">{about.subtitle}</p>
        <p className="about-system-pilot__version">
          <span className="about-system-pilot__version-label">当前版本</span>
          <span className="about-system-pilot__version-value">{about.version}</span>
        </p>
      </header>

      <div className="about-system-pilot__body">
        <section
          className="about-system-pilot__section"
          aria-labelledby="about-system-pilot-purpose"
        >
          <div className="about-system-pilot__section-heading">
            <p className="about-system-pilot__section-kicker">平台概览</p>
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-purpose"
            >
              系统定位与建设目标
            </h2>
          </div>
          <div className="about-system-pilot__purpose-grid">
            <article className="about-system-pilot__card">
              <p className="about-system-pilot__card-index">01</p>
              <h3 className="about-system-pilot__card-title">系统定位</h3>
              <p className="about-system-pilot__copy">{about.positioning}</p>
            </article>
            <article className="about-system-pilot__card">
              <p className="about-system-pilot__card-index">02</p>
              <h3 className="about-system-pilot__card-title">建设目标</h3>
              <p className="about-system-pilot__copy">{about.goal}</p>
            </article>
          </div>
        </section>

        <section
          className="about-system-pilot__section"
          aria-labelledby="about-system-pilot-capabilities"
        >
          <div className="about-system-pilot__section-heading">
            <p className="about-system-pilot__section-kicker">能力范围</p>
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-capabilities"
            >
              当前能力
            </h2>
          </div>
          <ul className="about-system-pilot__capability-list">
            {about.capabilities.map((capability) => (
              <li className="about-system-pilot__capability" key={capability}>
                {capability}
              </li>
            ))}
          </ul>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--boundary"
          aria-labelledby="about-system-pilot-boundary"
        >
          <div className="about-system-pilot__section-heading">
            <p className="about-system-pilot__section-kicker">事实边界</p>
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-boundary"
            >
              合规与业务边界
            </h2>
          </div>
          <p className="about-system-pilot__copy">{getBrandingBoundaryText()}</p>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--trial"
          aria-labelledby="about-system-pilot-trial"
        >
          <div className="about-system-pilot__section-heading">
            <p className="about-system-pilot__section-kicker">试用说明</p>
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-trial"
            >
              内部试用与资料
            </h2>
          </div>
          <p className="about-system-pilot__copy">{trial.goal}</p>
          <dl className="about-system-pilot__document-list">
            {trial.documents.map((document) => (
              <div className="about-system-pilot__document" key={document.key}>
                <dt className="about-system-pilot__document-label">
                  {document.label}
                </dt>
                <dd className="about-system-pilot__document-path">
                  <code className="about-system-pilot__code">{document.href}</code>
                </dd>
              </div>
            ))}
          </dl>
          <p className="about-system-pilot__trial-boundary">
            {getP1TrialBoundaryText()}
          </p>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--cross-end"
          aria-labelledby="about-system-pilot-cross-end"
        >
          <div className="about-system-pilot__section-heading">
            <p className="about-system-pilot__section-kicker">跨端边界</p>
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-cross-end"
            >
              各端能力以独立基线为准
            </h2>
          </div>
          <p className="about-system-pilot__copy">{CROSS_END_BOUNDARY}</p>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--contribution"
          aria-labelledby="about-system-pilot-contribution"
        >
          <div className="about-system-pilot__section-heading">
            <p className="about-system-pilot__section-kicker">协作信息</p>
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-contribution"
            >
              项目推动
            </h2>
          </div>
          <div className="about-system-pilot__contribution-list">
            <p className="about-system-pilot__contribution-item">
              {about.contribution}
            </p>
            <p className="about-system-pilot__contribution-item">
              {about.collaboration}
            </p>
          </div>
        </section>
      </div>
    </section>
  );
}
