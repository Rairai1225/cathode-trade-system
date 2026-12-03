import { P1_TRIAL_GUIDES } from "./trial-utils.mjs";

export default function FirstUseGuides() {
  return (
    <ul className="about-system-pilot__document-list">
      {P1_TRIAL_GUIDES.map(guide => (
        <li key={guide.key}>
          <details>
            <summary>{guide.label}</summary>
            <ol>
              {guide.steps.map(step => <li key={step}>{step}</li>)}
            </ol>
          </details>
        </li>
      ))}
    </ul>
  );
}
