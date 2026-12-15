import assert from "node:assert/strict";
import test from "node:test";
import { calculate, money, parseCents, plans, guideAmounts } from "../docs/quote.js";

test("the selected order, comparison and image quote agree down to the cent", () => {
  const amount = parseCents("￥１４０元");
  const quote = calculate(amount, 7, "included");
  assert.equal(money(quote.invoice), "150.54");
  assert.equal(money(quote.fee), "10.54");
  assert.deepEqual(quote.comparison, {
    order: { invoice: 14000n, fee: 980n },
    included: { invoice: 15054n, fee: 1054n }
  });
});

test("a specified invoice total is never presented as an order comparison", () => {
  assert.deepEqual(calculate(20000n, 7, "specified"), { invoice: 20000n, fee: 1400n, comparison: null });
});

test("Pro500 is exclusive to GPT and charges 4% of the invoice", () => {
  const plan = plans.pro500;
  assert.deepEqual(plan.names, { GPT: "Pro500" });
  assert.equal(plan.rate, 4);
  const amount = parseCents("500");
  const result = calculate(amount, plan.rate, "order");
  assert.deepEqual(result.comparison.order, { invoice: 50000n, fee: 2000n });
  assert.deepEqual(result.comparison.included, { invoice: 52083n, fee: 2083n });
  assert.equal(calculate(amount, plan.rate, "specified").fee, 2000n);
});

test("all 84 combinations keep the selected fee and comparison consistent, including half cents", () => {
  let count = 0;
  for (const plan of Object.values(plans)) {
    for (const name of Object.values(plan.names)) {
      assert.ok(name);
      for (const method of ["order", "included", "specified"]) {
        for (const extra of [0, 2, 2, 4]) {
          const rate = plan.rate + extra;
          for (const amount of [0, 1, 50, 101, 14000, 62475, 1000000]) {
            const result = calculate(BigInt(amount), rate, method);
            const invoice = method === "included" ? Math.round(amount * 100 / (100 - rate)) : amount;
            assert.equal(result.invoice, BigInt(invoice));
            assert.equal(result.fee, BigInt(method === "included" ? invoice - amount : Math.round(amount * rate / 100)));
            if (method !== "specified") assert.equal(result.comparison[method].fee, result.fee);
          }
          count++;
        }
      }
    }
  }
  assert.equal(count, 84);
  assert.equal(parseCents("1,234.56"), 123456n);
  assert.equal(parseCents("140.005"), null);
  assert.equal(parseCents(""), null);
  assert.equal(parseCents("-1"), null);
});

test("the choice guide distinguishes an entered invoice total from an order example", () => {
  const guide = guideAmounts(20000n, 7, "specified", plans.plus);
  assert.equal(guide.order.input, 14000n);
  assert.equal(guide.included.invoice, 15054n);
  assert.equal(guide.specified.input, 20000n);
  assert.equal(guide.specified.example, false);
  assert.equal(guide.included.example, true);
});
