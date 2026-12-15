import { plans, methods, methodHints, parseCents, calculate, money, exampleAmount, guideAmounts } from "./quote.js?v=3";
import { enableBillingImport } from "./billing-import.js?v=7";
import { billingReview } from "./billing-review.js";
import { mobileFlow } from "./mobile-flow.js";

const get = id => document.getElementById(id);
const form = get("calculator");
const billing = get("billing-form");
const amount = get("amount");
const ticket = get("ticket");
const comparison = get("comparison");
const extras = Array.from(form.querySelectorAll('input[name="extra"]'));
const copyQuote = get("copy");
const copyBilling = get("billing-copy");
const makeImage = get("make-image");
const announcement = get("announcement");
const preview = get("billing-preview");
const buyerReview = get("buyer-review");
const buyerFields = [get("billing-name"), get("billing-tax")];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let currentQuote = null;
let review;
let busy = false;

function membership() {
  const { platform, plan } = form.elements;
  return platform.value + " " + plans[plan.value].names[platform.value];
}

function updateNumber(element, value) {
  if (element.textContent === value) return;
  element.textContent = value;
  if (!reduceMotion.matches && element.animate) {
    element.animate([{ opacity: .65, transform: "translateY(2px)" }, { opacity: 1, transform: "none" }], 165);
  }
}

function feedback(button, label, copied = false) {
  button.classList.toggle("copied", copied);
  button.querySelector("span").textContent = label;
  button.querySelector("use").setAttribute("href", "./assets/icons.svg?v=3#" + (copied ? "check" : "copy"));
}

function setBusy(value) {
  busy = value;
  copyQuote.disabled = makeImage.disabled = busy || !currentQuote;
  copyBilling.disabled = get("preview-toggle").disabled = busy;
  flow.dock();
  if (review) renderReview();
}

function render() {
  const { platform, plan, method } = form.elements;
  for (const input of plan) {
    const name = plans[input.value].names[platform.value];
    const label = input.labels[0];
    input.disabled = label.hidden = !name;
    if (name) label.querySelector("strong").textContent = name;
  }
  if (!plans[plan.value]?.names[platform.value]) plan.value = "plus";
  const tier = plans[plan.value];
  const selected = extras.filter(option => option.checked);
  const rate = tier.rate + selected.length * 2;
  const extrasText = selected.map(option => option.value).join("、") || "无";
  const label = method.value === "specified" ? "指定含税开票金额" : "订单金额";
  const cents = parseCents(amount.value);
  const result = cents === null ? null : calculate(cents, rate, method.value);
  const invalid = !result && Boolean(amount.value.trim());
  const error = invalid ? "请输入有效的非负金额，最多保留两位小数。" : "";
  const invoice = result ? money(result.invoice) : "—";
  const fee = result ? money(result.fee) : "";
  get("method-description").textContent = !result ? methodHints[method.value] :
    method.value === "included" ? "票面 ¥" + invoice + "，其中补费 ¥" + fee + "。" :
    (method.value === "specified" ? "按指定金额" : "按订单原价") + "开票，另补 ¥" + fee + "。";
  get("amount-label").textContent = label;
  get("clear-amount").hidden = !amount.value;
  get("example").textContent = "填入示例 ¥" + exampleAmount(tier, method.value);
  get("amount-error").textContent = error;
  get("amount-error").hidden = !invalid;
  amount.setAttribute("aria-invalid", String(invalid));
  get("amount-box").classList.toggle("invalid", invalid);
  get("amount-prompt").hidden = Boolean(result);
  get("amount-prompt").textContent = invalid ? "请检查输入金额" : "输入金额开始试算";
  get("fee-row").hidden = !result;
  ticket.classList.toggle("compact", invoice.length > 6);
  ticket.classList.toggle("long", invoice.length > 9);
  updateNumber(get("invoice"), invoice);
  updateNumber(get("fee"), fee);
  get("plan-summary").textContent = membership();
  get("method-summary").textContent = methods[method.value];
  get("extras-summary").textContent = extrasText;
  get("rate-summary").textContent = rate + "%";
  get("rate-breakdown").textContent = selected.length ? tier.rate + "%" + " + 2%".repeat(selected.length) : "";
  get("input-summary-label").textContent = label;
  get("input-summary").textContent = result ? "¥" + money(cents) : (invalid ? "金额格式有误" : "待输入");

  const comparing = Boolean(result?.comparison);
  comparison.hidden = !comparing;
  get("method-line").hidden = comparing;
  get("specified-fee").hidden = !result || comparing;
  get("specified-fee").querySelector("dd").textContent = result && !comparing ? "¥" + fee : "";
  ticket.classList.toggle("comparing", comparing);
  for (const button of comparison.querySelectorAll("button")) {
    const key = button.dataset.method;
    const pair = result?.comparison?.[key];
    button.setAttribute("aria-pressed", String(key === method.value));
    button.children[1].textContent = pair ? "¥" + money(pair.invoice) : "";
    button.children[2].textContent = pair ? "¥" + money(pair.fee) : "";
  }

  // Only estimate data may enter the shareable receipt.
  currentQuote = result ? {
    membership: membership(), rate: rate + "%", method: methods[method.value],
    extras: extrasText, inputLabel: label, input: money(cents), invoice, fee
  } : null;
  copyQuote.disabled = makeImage.disabled = busy || !result;
  feedback(copyQuote, "复制计算结果");
  get("manual-copy").hidden = true;
  get("copy-text").value = "";
  get("billing-total").value = result ? money(result.invoice, false) : "";
  get("billing-fee").value = result ? money(result.fee, false) : "";
  renderReview();
  get("bar-invoice").textContent = "¥" + invoice;
  get("bar-fee").textContent = "¥" + fee;
  get("selection-plan").textContent = [membership(), methods[method.value], ...selected.map(o => o.value)].join(" · ");
  get("selection-totals").textContent = result ? "开票 ¥" + invoice + "　补费 ¥" + fee : "请填写" + label;
  get("adjust-amount").textContent = result ? "修改" : "去试算";
  flow.dock();
  announcement.textContent = result ? "开票金额 " + invoice + " 元，应补费用 " + fee + " 元。" : error;
}

get("clear-amount").addEventListener("click", () => {
  amount.value = "";
  updateAmount();
  amount.focus();
});

function updateAmount() {
  get("billing-total").closest(".billing-field").classList.remove("needs-review");
  render();
}
amount.addEventListener("input", updateAmount);
form.addEventListener("change", event => { if (event.target !== amount) render(); });
form.addEventListener("submit", event => {
  event.preventDefault();
  if (currentQuote) {
    amount.blur();
    get("amounts").scrollIntoView({ block: "nearest" });
  }
});
for (const button of comparison.querySelectorAll("button")) {
  button.addEventListener("click", () => {
    form.elements.method.value = button.dataset.method;
    render();
  });
}
get("example").addEventListener("click", () => {
  amount.value = exampleAmount(plans[form.elements.plan.value], form.elements.method.value);
  updateAmount();
});

function moveTo(field) {
  flow.reveal(field);
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center" });
}

function copyLabel() {
  if (get("billing-source").getAttribute("aria-invalid") === "true") return "检查导入原文";
  if (get("reviewed-image").hidden || review?.missing.length || !buyerReview.hidden) return "复制开票资料";
  return preview.getClientRects().length ? "确认并复制" : "核对并复制";
}

function renderReview() {
  const value = key => get("billing-" + key).value;
  review = billingReview({
    name: value("name"), tax: value("tax"), item: value("item"), quantity: value("quantity"),
    membership: membership(), seal: extras[0].checked, special: extras[1].checked,
    total: value("total"), fee: value("fee"), note: value("note")
  });
  get("tax-hint").textContent = review.taxHint;
  get("tax-hint").hidden = !review.taxHint;
  const missing = review.missing.length;
  const badge = get("completeness");
  const highlight = billing.querySelector(".needs-review");
  const failedImport = get("billing-source").getAttribute("aria-invalid") === "true";
  get("reviewed-image").hidden = get("review-prompt").hidden = failedImport || !highlight;
  const check = review.taxHint || !buyerReview.hidden || highlight;
  badge.textContent = busy ? "识别中" : failedImport ? "导入未成功" : missing ? "还缺 " + missing + " 项" : check ? "请核对" : "资料已填齐";
  badge.classList.toggle("ready", !busy && !failedImport && !missing && !check);
  get("mobile-status").textContent = badge.textContent;
  get("mobile-status").classList.toggle("ready", badge.classList.contains("ready"));
  const rows = document.createDocumentFragment();
  for (const [key, label, content] of review.rows) {
    const line = document.createElement("div");
    line.dataset.field = key;
    const term = document.createElement("dt");
    term.textContent = label;
    const data = document.createElement("dd");
    const isPrice = key === "total" || key === "fee";
    if (content) {
      data.textContent = (isPrice ? "¥" : "") + content;
      if (!failedImport && get("billing-" + key)?.closest(".needs-review")) data.className = "from-image";
    } else if (key === "note" || key === "fee") {
      data.textContent = key === "note" ? "无" : "待计算";
      data.className = "subdued";
    } else {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = isPrice ? "去试算" : "去填写";
      edit.setAttribute("aria-label", "填写" + (isPrice ? get("amount-label").textContent : label));
      edit.addEventListener("click", () => moveTo(isPrice ? amount : get("billing-" + key)));
      data.append(edit);
    }
    line.append(term, data);
    rows.append(line);
  }
  preview.replaceChildren(rows);
  feedback(copyBilling, copyLabel());
  get("billing-manual").hidden = true;
  get("billing-copy-text").value = "";
  get("billing-status").textContent = "";
}

// Editing a complete buyer by hand can be a spelling correction. Keep edits
// intact, but require a deliberate review before copying that combination.
let previousPair = null;
for (const field of buyerFields) {
  field.addEventListener("focus", () => {
    if (buyerReview.hidden && buyerFields.every(input => input.value.trim())) {
      previousPair = buyerFields.map(input => input.value.trim());
    }
  });
}
billing.addEventListener("input", event => {
  const field = event.target;
  field.removeAttribute("aria-invalid");
  field.closest(".billing-field")?.classList.remove("needs-review");
  if (previousPair && buyerFields.includes(field)) {
    buyerReview.hidden = buyerFields.every((input, i) => input.value.trim() === previousPair[i]);
  }
  if (field !== get("billing-source")) renderReview();
});
get("confirm-buyer").addEventListener("click", () => {
  previousPair = null;
  buyerReview.hidden = true;
  renderReview();
  moveTo(copyBilling);
});

function confirmImage() {
  clearHighlights();
  get("import-status").textContent = "已核对截图，可继续编辑或复制开票资料。";
  renderReview();
}
get("reviewed-image").addEventListener("click", confirmImage);

async function copyMessage(text, field, button, isCurrent) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    if (!isCurrent()) return false;
    const manual = field.closest(".manual-copy");
    manual.hidden = false;
    field.value = text;
    field.focus();
    field.select();
    try {
      if (!document.execCommand("copy")) return false;
    } catch {
      return false;
    }
    manual.hidden = true;
    field.value = "";
    button.focus();
  }
  return isCurrent();
}

copyQuote.addEventListener("click", async () => {
  const q = currentQuote;
  if (!q || busy) return;
  const text = [
    q.membership + "（补费 " + q.rate + "） · " + q.method,
    "附加开票要求：" + q.extras,
    q.inputLabel + "：" + q.input + " 元",
    "开票金额：" + q.invoice + " 元",
    "应补费用：" + q.fee + " 元"
  ].join("\n");
  if (await copyMessage(text, get("copy-text"), copyQuote, () => q === currentQuote)) {
    feedback(copyQuote, "已复制结果", true);
    flow.dock();
    announcement.textContent = "计算结果已复制。";
  }
});

billing.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  renderReview();
  if (get("billing-source").getAttribute("aria-invalid") === "true") {
    importer.expand();
    moveTo(get("billing-source"));
    return;
  }
  if (review.missing.length) {
    const key = review.missing[0];
    const field = key === "amount" ? amount : get("billing-" + key);
    const message = key === "amount" ? "请先输入有效的" + get("amount-label").textContent + "。" :
      "请填写" + field.labels[0].textContent + "。";
    field.setAttribute("aria-invalid", "true");
    get("billing-status").textContent = message;
    moveTo(field);
    field.setCustomValidity(message);
    field.reportValidity();
    field.setCustomValidity("");
    return;
  }
  if (!buyerReview.hidden) {
    get("billing-status").textContent = "请先核对修改后的抬头和税号。";
    moveTo(get("confirm-buyer"));
    return;
  }
  if (!get("reviewed-image").hidden) {
    if (!preview.getClientRects().length) return flow.openPreview();
    confirmImage();
  }
  const { text } = review;
  const copied = await copyMessage(text, get("billing-copy-text"), copyBilling, () => text === review.text && !busy);
  if (text !== review.text || busy) return;
  if (copied) feedback(copyBilling, "已复制开票资料", true);
  get("billing-status").textContent = copied ? "可以粘贴发给开票人了。" : "请长按或选中上方文字复制。";
});

const importer = enableBillingImport({
  calculator: form, billingForm: billing, plans, setBusy,
  openDetails: () => flow.openDetails(),
  onImport({ switched, fromImage, keys }) {
    if (switched) {
      previousPair = null;
      buyerReview.hidden = true;
      clearHighlights();
    }
    for (const key of keys) {
      const id = key === "amount" ? "total" : key;
      get("billing-" + id)?.closest(".billing-field")?.classList.toggle("needs-review", fromImage);
    }
    render();
  },
  formatAmount(value) {
    const cents = parseCents(value);
    return cents === null ? "" : money(cents, false);
  }
});
const flow = mobileFlow({
  form, billing, amount, copy: copyQuote, importBox: importer,
  onPreviewChange() {
    if (!copyBilling.classList.contains("copied")) get("billing-copy-label").textContent = copyLabel();
  }
});

function clearHighlights() {
  for (const entry of billing.querySelectorAll(".needs-review")) entry.classList.remove("needs-review");
  for (const field of billing.querySelectorAll("[aria-invalid]")) field.removeAttribute("aria-invalid");
}

function connectDialog(dialog, button) {
  const close = dialog.querySelector(".close");
  button.addEventListener("click", () => {
    dialog.showModal();
    close.focus({ preventScroll: true });
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

for (const plan of Object.values(plans)) {
  const row = get("rule-rates").insertRow();
  for (const value of [plan.names.GPT, plan.names.Gemini ?? "—", plan.rate + "%"]) {
    row.insertCell().textContent = value;
  }
}
connectDialog(get("rules"), get("open-rules"));
const guide = get("guide");
connectDialog(guide, get("choose-help"));
get("choose-help").addEventListener("click", () => {
  const { plan, method } = form.elements;
  const tier = plans[plan.value];
  const rate = tier.rate + extras.filter(input => input.checked).length * 2;
  const choices = guideAmounts(parseCents(amount.value), rate, method.value, tier);
  get("guide-context").textContent = membership() + " · 当前补费比例 " + rate + "%";
  for (const button of guide.querySelectorAll("[data-choice]")) {
    const key = button.dataset.choice;
    const data = choices[key];
    const basis = key === "specified" ? "指定 ¥" : "订单 ¥";
    button.setAttribute("aria-pressed", String(key === method.value));
    button.querySelector("b").textContent = (data.example ? "示例 · " : "") + basis + money(data.input) +
      (key === "included" ? "，开票 ¥" + money(data.invoice) : "") + "，补 ¥" + money(data.fee);
  }
});
for (const button of guide.querySelectorAll("[data-choice]")) {
  button.addEventListener("click", () => {
    const changedBasis = (form.elements.method.value === "specified") !== (button.dataset.choice === "specified");
    form.elements.method.value = button.dataset.choice;
    guide.close();
    render();
    if (changedBasis || !currentQuote) {
      moveTo(amount);
      amount.select();
    }
  });
}
connectDialog(get("reset-dialog"), get("start-over"));
get("reset-confirm").addEventListener("click", () => {
  get("reset-dialog").close();
  form.reset();
  billing.reset();
  importer.reset();
  previousPair = null;
  buyerReview.hidden = true;
  clearHighlights();
  render();
  announcement.textContent = "已清空，可填写下一笔。";
  flow.reveal(amount);
  amount.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
});

const imageDialog = get("image-dialog");
const image = get("receipt-image");
const download = get("download-image");
const copyImage = get("copy-image");
let receipt;
connectDialog(imageDialog, makeImage);
makeImage.addEventListener("click", async () => {
  const quote = currentQuote;
  const status = get("image-status");
  status.textContent = "正在生成图片…";
  try {
    const { receiptPNG } = await import("./receipt-image.js?v=2");
    const png = await receiptPNG(quote, ticket.querySelector(".printer"), document.querySelector(".brand-mark"));
    if (!imageDialog.open || quote !== currentQuote) return;
    receipt = png;
    image.src = download.href = URL.createObjectURL(png);
    image.alt = quote.membership + "，开票金额 " + quote.invoice + " 元，应补费用 " + quote.fee + " 元";
    image.hidden = download.hidden = false;
    copyImage.hidden = !navigator.clipboard?.write || !window.ClipboardItem;
    feedback(copyImage, "复制图片");
    status.textContent = "手机上也可以长按图片保存或转发。";
  } catch {
    status.textContent = "清单图生成失败，请重试或使用「复制计算结果」。";
  }
});
copyImage.addEventListener("click", async () => {
  const blob = receipt;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    if (receipt === blob) {
      feedback(copyImage, "图片已复制", true);
      get("image-status").textContent = "已复制，可以粘贴到聊天窗口。";
    }
  } catch {
    if (receipt === blob) get("image-status").textContent = "无法复制图片，请保存图片或长按转发。";
  }
});
imageDialog.addEventListener("close", () => {
  if (receipt) URL.revokeObjectURL(download.href);
  receipt = null;
  image.removeAttribute("src");
  download.removeAttribute("href");
  image.hidden = copyImage.hidden = download.hidden = true;
});
render();
