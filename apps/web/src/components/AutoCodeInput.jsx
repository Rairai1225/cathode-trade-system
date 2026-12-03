import { generateBusinessCode } from "./usability-utils.mjs";

export default function AutoCodeInput({
  existingCodes = [],
  hint,
  label,
  onChange,
  placeholder,
  prefix,
  value,
}) {
  function generateCode() {
    if (
      String(value || "").trim() &&
      !window.confirm("当前编号已有内容，自动生成会覆盖当前编号。是否继续？")
    ) {
      return;
    }
    onChange(generateBusinessCode(prefix, existingCodes));
  }

  return (
    <label>
      {label}
      <div className="inline-input-action">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder || `可手动填写，或点击自动生成 ${prefix}-YYYYMM-001`}
        />
        <button className="ghost-button compact" onClick={generateCode} type="button">
          自动生成
        </button>
      </div>
      <span className="field-help">{hint || "编号用于内部识别，可自动生成，也可按公司规则手动修改。"}</span>
    </label>
  );
}
