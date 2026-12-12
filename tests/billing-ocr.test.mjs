import test from "node:test";
import assert from "node:assert/strict";
import { chooseReading, shouldRetry } from "../docs/billing-ocr.js";

const noisy = "Bh\n7,\ni\n示例科技有限公司\n税号 : 913101151234567890\n订单金额 : 140.00";
const clean = "名称：示例科技有限公司\n税号：913101151234567890\n订单金额：140.00";

test("a wide crop with broken Chinese labels can be retried as a block without merging OCR passes", () => {
  assert.equal(shouldRetry(noisy, 800, 270), true);
  assert.equal(shouldRetry(clean, 800, 270), false);
  assert.equal(chooseReading(noisy, clean), clean);
});

test("extra labels never trump a valid tax ID, order, or a multiple-buyer warning", () => {
  assert.equal(chooseReading(noisy, clean.replace("7890", "7898")), noisy);
  assert.equal(chooseReading(noisy, clean.replace("140.00", "740.00")), noisy);
  assert.equal(chooseReading(noisy, clean.split("\n").slice(0, 2).join("\n")), noisy);
  const duplicate = "名称：模拟甲公司\n名称：模拟乙公司";
  assert.equal(chooseReading(duplicate, clean), duplicate);
  assert.equal(shouldRetry(noisy, 1920, 1920), false);
});
