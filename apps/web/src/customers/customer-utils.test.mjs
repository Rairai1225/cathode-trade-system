import test from "node:test";
import assert from "node:assert/strict";
import {
  buildQueryString,
  createEmptyContactForm,
  createEmptyCustomerForm,
  createEmptyEntityForm,
  mapContactFormToPayload,
  mapCustomerFormToPayload,
  mapEntityFormToPayload,
  validateContactForm,
  validateCustomerForm,
  validateEntityForm,
} from "./customer-utils.mjs";

test("buildQueryString keeps filled filters and skips blanks", () => {
  assert.equal(
    buildQueryString({ page: 1, pageSize: 10, keyword: "ABC", status: "", customerType: null }),
    "?page=1&pageSize=10&keyword=ABC",
  );
});

test("customer form validation requires core customer fields", () => {
  const form = createEmptyCustomerForm();
  assert.deepEqual(validateCustomerForm(form), [
    "请填写客户编号",
    "请填写客户名称",
    "请填写国家/地区",
    "请选择客户类型",
    "请选择客户状态",
  ]);
});

test("customer payload trims text and turns empty owner into null", () => {
  const payload = mapCustomerFormToPayload({
    ...createEmptyCustomerForm(),
    code: " CUS-100 ",
    name: " 测试客户 ",
    countryOrRegion: " 模拟地区 A ",
    customerType: "海外最终客户",
    status: "合作中",
    ownerId: "",
  });

  assert.equal(payload.code, "CUS-100");
  assert.equal(payload.name, "测试客户");
  assert.equal(payload.ownerId, null);
});

test("contact validation requires customer, name and role", () => {
  assert.deepEqual(validateContactForm(createEmptyContactForm()), [
    "请选择所属客户",
    "请填写联系人姓名",
    "请填写联系人角色",
  ]);
});

test("contact payload preserves boolean primary flag", () => {
  const payload = mapContactFormToPayload({
    ...createEmptyContactForm(),
    customerId: "customer-1",
    name: " Kim ",
    role: " 业务 ",
    isPrimary: true,
  });

  assert.equal(payload.name, "Kim");
  assert.equal(payload.role, "业务");
  assert.equal(payload.isPrimary, true);
});

test("entity validation requires main customer and subject basics", () => {
  assert.deepEqual(validateEntityForm(createEmptyEntityForm()), [
    "请选择主客户",
    "请填写关联主体名称",
    "请填写主体国家/地区",
    "请选择主体类型",
  ]);
});

test("entity payload maps boolean flags", () => {
  const payload = mapEntityFormToPayload({
    ...createEmptyEntityForm(),
    mainCustomerId: "customer-1",
    subjectName: " 委外工厂 ",
    subjectCountryOrRegion: " 中国 ",
    subjectType: "国内关联加工厂",
    isDomesticRelatedProcessor: true,
  });

  assert.equal(payload.subjectName, "委外工厂");
  assert.equal(payload.isFinalUserOrActualFactory, false);
  assert.equal(payload.isDomesticRelatedProcessor, true);
});
