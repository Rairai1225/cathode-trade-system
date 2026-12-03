function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

export function yesNo(value) {
  return value ? "是" : "否";
}

export function createEmptyDictionaryForm() {
  return {
    category: "",
    label: "",
    value: "",
    isEnabled: true,
    sortOrder: "0",
    remark: "",
  };
}

export function dictionaryToForm(item) {
  return {
    category: item?.category || "",
    label: item?.label || "",
    value: item?.value || "",
    isEnabled: item?.isEnabled !== false,
    sortOrder: item?.sortOrder === undefined || item?.sortOrder === null ? "0" : String(item.sortOrder),
    remark: item?.remark || "",
  };
}

export function validateDictionaryForm(form) {
  const errors = [];
  if (!cleanText(form.category)) errors.push("请填写字典类别");
  if (!cleanText(form.label)) errors.push("请填写字典名称");
  if (!cleanText(form.value)) errors.push("请填写字典值");

  const sortOrder = cleanText(form.sortOrder);
  if (sortOrder && !Number.isInteger(Number(sortOrder))) {
    errors.push("排序必须是整数");
  }

  return errors;
}

export function mapDictionaryFormToPayload(form) {
  const sortOrder = cleanText(form.sortOrder);
  return {
    category: cleanText(form.category),
    label: cleanText(form.label),
    value: cleanText(form.value),
    isEnabled: Boolean(form.isEnabled),
    sortOrder: sortOrder ? Number(sortOrder) : 0,
    remark: nullableText(form.remark),
  };
}

export function deriveDictionaryCategoryOptions(items = []) {
  const seen = new Set();
  return items
    .map((item) => cleanText(item?.category))
    .filter((category) => {
      if (!category || seen.has(category)) return false;
      seen.add(category);
      return true;
    })
    .map((category) => ({ label: category, value: category }));
}

export function buildDictionaryCautionTips(form, original) {
  const tips = [];
  if (original && cleanText(form.category) !== cleanText(original.category)) {
    tips.push("字典类别变更会影响相关页面读取下拉选项，请谨慎");
  }
  if (original && cleanText(form.value) !== cleanText(original.value)) {
    tips.push("字典值变更可能影响已有业务数据的筛选和展示，请谨慎");
  }
  if (form?.isEnabled === false) {
    tips.push("停用后可能影响相关页面下拉选项和筛选");
  }
  return tips;
}
