import PageGuide from "./PageGuide";
import "./operational-guide.css";

export default function OperationalGuide({ title, content }) {
  return (
    <details className="operational-guide">
      <summary>{title}</summary>
      <PageGuide {...content} embedded limitationLabel="适用边界" />
    </details>
  );
}
