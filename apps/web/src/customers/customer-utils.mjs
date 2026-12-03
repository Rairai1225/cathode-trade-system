function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function optionValue(item) {
  return item?.value || item?.label || "";
}

export function normalizeDictionaryItems(data) {
  return (data?.items || []).map((item) => ({
    label: item.label || item.value,
    value: optionValue(item),
  }));
}

export function buildQueryString(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function createEmptyCustomerForm() {
  return {
    code: "",
    name: "",
    countryOrRegion: "",
    customerType: "",
    ownerId: "",
    status: "",
    remark: "",
  };
}

export function customerToForm(customer) {
  return {
    code: customer?.code || "",
    name: customer?.name || "",
    countryOrRegion: customer?.countryOrRegion || "",
    customerType: customer?.customerType || "",
    ownerId: customer?.ownerId || "",
    status: customer?.status || "",
    remark: customer?.remark || "",
  };
}

export function validateCustomerForm(form) {
  const errors = [];
  if (!cleanText(form.code)) errors.push("请填写客户编号");
  if (!cleanText(form.name)) errors.push("请填写客户名称");
  if (!cleanText(form.countryOrRegion)) errors.push("请填写国家/地区");
  if (!cleanText(form.customerType)) errors.push("请选择客户类型");
  if (!cleanText(form.status)) errors.push("请选择客户状态");
  return errors;
}

export function mapCustomerFormToPayload(form) {
  return {
    code: cleanText(form.code),
    name: cleanText(form.name),
    countryOrRegion: cleanText(form.countryOrRegion),
    customerType: cleanText(form.customerType),
    ownerId: nullableText(form.ownerId),
    status: cleanText(form.status),
    remark: nullableText(form.remark),
  };
}

export function createEmptyContactForm(customerId = "") {
  return {
    customerId,
    name: "",
    role: "",
    phone: "",
    email: "",
    isPrimary: false,
    status: "启用",
    remark: "",
  };
}

export function contactToForm(contact, fallbackCustomerId = "") {
  return {
    customerId: contact?.customerId || fallbackCustomerId,
    name: contact?.name || "",
    role: contact?.role || "",
    phone: contact?.phone || "",
    email: contact?.email || "",
    isPrimary: Boolean(contact?.isPrimary),
    status: contact?.status || "启用",
    remark: contact?.remark || "",
  };
}

export function validateContactForm(form) {
  const errors = [];
  if (!cleanText(form.customerId)) errors.push("请选择所属客户");
  if (!cleanText(form.name)) errors.push("请填写联系人姓名");
  if (!cleanText(form.role)) errors.push("请填写联系人角色");
  return errors;
}

export function mapContactFormToPayload(form) {
  return {
    customerId: cleanText(form.customerId),
    name: cleanText(form.name),
    role: cleanText(form.role),
    phone: nullableText(form.phone),
    email: nullableText(form.email),
    isPrimary: Boolean(form.isPrimary),
    status: cleanText(form.status) || "启用",
    remark: nullableText(form.remark),
  };
}

export function createEmptyEntityForm(mainCustomerId = "") {
  return {
    mainCustomerId,
    subjectName: "",
    subjectCountryOrRegion: "",
    subjectType: "",
    isFinalUserOrActualFactory: false,
    isDomesticRelatedProcessor: false,
    inconsistencyReason: "",
    riskNote: "",
    status: "启用",
    remark: "",
  };
}

export function entityToForm(entity, fallbackCustomerId = "") {
  return {
    mainCustomerId: entity?.mainCustomerId || fallbackCustomerId,
    subjectName: entity?.subjectName || "",
    subjectCountryOrRegion: entity?.subjectCountryOrRegion || "",
    subjectType: entity?.subjectType || "",
    isFinalUserOrActualFactory: Boolean(entity?.isFinalUserOrActualFactory),
    isDomesticRelatedProcessor: Boolean(entity?.isDomesticRelatedProcessor),
    inconsistencyReason: entity?.inconsistencyReason || "",
    riskNote: entity?.riskNote || "",
    status: entity?.status || "启用",
    remark: entity?.remark || "",
  };
}

export function validateEntityForm(form) {
  const errors = [];
  if (!cleanText(form.mainCustomerId)) errors.push("请选择主客户");
  if (!cleanText(form.subjectName)) errors.push("请填写关联主体名称");
  if (!cleanText(form.subjectCountryOrRegion)) errors.push("请填写主体国家/地区");
  if (!cleanText(form.subjectType)) errors.push("请选择主体类型");
  return errors;
}

export function mapEntityFormToPayload(form) {
  return {
    mainCustomerId: cleanText(form.mainCustomerId),
    subjectName: cleanText(form.subjectName),
    subjectCountryOrRegion: cleanText(form.subjectCountryOrRegion),
    subjectType: cleanText(form.subjectType),
    isFinalUserOrActualFactory: Boolean(form.isFinalUserOrActualFactory),
    isDomesticRelatedProcessor: Boolean(form.isDomesticRelatedProcessor),
    inconsistencyReason: nullableText(form.inconsistencyReason),
    riskNote: nullableText(form.riskNote),
    status: cleanText(form.status) || "启用",
    remark: nullableText(form.remark),
  };
}
