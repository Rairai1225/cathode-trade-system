import FirstUseGuides from "../trial/FirstUseGuides";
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
  "在网页上可以查看业务记录，在微信小程序里可以查看进度。现场扫码和打印标签需要配套的手持终端和打印机。";

export default function AboutSystemPage() {
  const about = buildAboutSystemContent();
  const trial = buildP1TrialSummary();

  return (
    <section className="about-system-pilot" aria-labelledby="about-system-pilot-title">
      <header className="about-system-pilot__header">
        <h1 className="about-system-pilot__title" id="about-system-pilot-title">
          {about.name}
        </h1>
        <p className="about-system-pilot__subtitle">{about.positioning}</p>
        <p className="about-system-pilot__version">
          <span className="about-system-pilot__version-value">{about.version}</span>
        </p>
      </header>

      <div className="about-system-pilot__body">
        <section
          className="about-system-pilot__section"
          aria-labelledby="about-system-pilot-purpose"
        >
          <div className="about-system-pilot__section-heading">
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-purpose"
            >
              一笔订单怎么加工
            </h2>
          </div>
          <p className="about-system-pilot__copy">{about.goal}</p>
        </section>

        <section
          className="about-system-pilot__section"
          aria-labelledby="about-system-pilot-capabilities"
        >
          <div className="about-system-pilot__section-heading">
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-capabilities"
            >
              可以查什么
            </h2>
          </div>
          <p className="about-system-pilot__copy">{about.collaboration}</p>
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
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-boundary"
            >
              办理海关手续
            </h2>
          </div>
          <p className="about-system-pilot__copy">{getBrandingBoundaryText()}</p>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--trial"
          aria-labelledby="about-system-pilot-trial"
        >
          <div className="about-system-pilot__section-heading">
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-trial"
            >
              第一次使用
            </h2>
          </div>
          <p className="about-system-pilot__copy">{trial.goal}</p>
          <FirstUseGuides />
          <p className="about-system-pilot__trial-boundary">
            {getP1TrialBoundaryText()}
          </p>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--cross-end"
          aria-labelledby="about-system-pilot-cross-end"
        >
          <div className="about-system-pilot__section-heading">
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-cross-end"
            >
              网页、小程序与手持终端
            </h2>
          </div>
          <p className="about-system-pilot__copy">{CROSS_END_BOUNDARY}</p>
        </section>

        <section
          className="about-system-pilot__section about-system-pilot__section--contribution"
          aria-labelledby="about-system-pilot-contribution"
        >
          <div className="about-system-pilot__section-heading">
            <h2
              className="about-system-pilot__section-title"
              id="about-system-pilot-contribution"
            >
              关于演示数据
            </h2>
          </div>
          <p className="about-system-pilot__copy">{about.contribution}</p>
        </section>
      </div>
    </section>
  );
}
