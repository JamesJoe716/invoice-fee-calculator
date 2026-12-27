import assert from "node:assert/strict";
import test from "node:test";
import { createMembershipLookup, prepareImport } from "../docs/billing-import.js";
import { plans } from "../docs/quote.js";

test("current and legacy GPT names select the same tier without renaming Gemini", () => {
  const lookup = createMembershipLookup(plans);
  for (const [name, legacy, rate, gemini] of [
    ["Pro100", "Pro 5x", 6, "Ultra 5x"],
    ["Pro200", "Pro 20x", 5, "Ultra 20x"],
    ["Pro500", "Pro 50x", 4, undefined]
  ]) {
    const current = lookup("GPT " + name);
    assert.equal(current.platform, "GPT");
    const tier = plans[current.plan];
    assert.equal(tier.names.GPT, name);
    assert.equal(tier.rate, rate);
    assert.equal(tier.names.Gemini, gemini);
    for (const input of [name, "GPT " + legacy, "ChatGPT " + legacy, legacy.replace(" ", "").toLowerCase()]) {
      assert.deepEqual(lookup(input), current);
    }
    if (gemini) assert.deepEqual(lookup("Gemini " + gemini), { platform: "Gemini", plan: current.plan });
    assert.equal(lookup("Gemini " + name), undefined);
  }
});

const defaults = {
  name: "", tax: "", item: "技术服务", quantity: "1", note: "", amount: "",
  platform: "GPT", plan: "plus", method: "order", seal: "否", special: "否"
};
const typed = {
  ...defaults, name: "测试甲公司", tax: "TEST000000000001", note: "甲的备注", amount: "140.00",
  item: "甲的品名", quantity: "3", platform: "Gemini", plan: "pro20", method: "included", special: "是"
};

test("a new name and invoice amount cannot inherit a manually entered buyer's tax ID or quote", () => {
  const { values, switched } = prepareImport(typed, { name: "测试乙公司", invoiceAmount: "610.00" }, defaults);
  assert.equal(switched, true);
  assert.deepEqual({ ...typed, ...values }, { ...defaults, name: "测试乙公司", method: "specified", amount: "610.00" });
});

test("changing only the tax ID also clears an earlier buyer's name, amount and note", () => {
  const { values } = prepareImport(typed, { tax: "TEST000000000002" }, defaults);
  assert.deepEqual({ ...typed, ...values }, { ...defaults, tax: "TEST000000000002" });
});

test("supplementing the same buyer preserves edits and the method for calculating an order", () => {
  const { values, switched } = prepareImport(typed, { name: "测试 甲公司", tax: "test000000000001", orderAmount: "180.00" }, defaults);
  assert.equal(switched, false);
  assert.deepEqual({ ...typed, ...values }, { ...typed, name: "测试 甲公司", tax: "test000000000001", amount: "180.00" });
  assert.deepEqual(prepareImport(typed, { note: "补充" }, defaults).values, { note: "补充" });
});
