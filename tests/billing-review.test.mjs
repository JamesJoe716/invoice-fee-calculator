import test from "node:test";
import assert from "node:assert/strict";
import { billingReview } from "../docs/billing-review.js";

const details = {
  name: "示例甲", tax: "TEST00000000000001", item: "服务费", quantity: "1",
  membership: "GPT Plus", seal: false, special: true, total: "153.85", fee: "13.85", note: "一行\n二行"
};

test("a complete preview copies the existing ten fields with both totals and the full note", () => {
  const review = billingReview(details);
  assert.deepEqual(review.missing, []);
  assert.equal(review.text, [
    "名称：示例甲", "税号：TEST00000000000001", "品名：服务费", "数量：1", "会员类型：GPT Plus",
    "是否需要明细盖章：否", "是否需要专票：是", "总金额：153.85", "补费：13.85", "发票的备注：一行\n二行"
  ].join("\n"));
});

test("one missing amount counts once, optional notes never block copying, unusual tax IDs get a reminder", () => {
  const incomplete = billingReview({ ...details, name: " ", tax: "", total: "", fee: "", note: "" });
  assert.deepEqual(incomplete.missing, ["amount", "name", "tax"]);
  assert.equal(incomplete.text, "");
  assert.equal(incomplete.taxHint, "");
  const unusual = billingReview({ ...details, tax: "AB12", note: "" });
  assert.match(unusual.taxHint, /核对/);
  assert.match(unusual.text, /税号：AB12/);
  assert.equal(billingReview(details).taxHint, "");
});
