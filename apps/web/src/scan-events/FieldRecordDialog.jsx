import RecordDialog from "../components/RecordDialog.jsx";

export default function FieldRecordDialog({ viewer, title, children }) {
  return (
    <RecordDialog open={viewer.open} title={title} onClose={viewer.close}>
      {viewer.error ? (
        <div className="empty-panel" role="alert">
          <p>{viewer.error}</p>
          <button className="ghost-button" onClick={() => viewer.load(viewer.selectedItem)} type="button">重试</button>
        </div>
      ) : children}
    </RecordDialog>
  );
}
