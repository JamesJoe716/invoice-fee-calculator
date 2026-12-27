import { parseBillingText } from "./billing-text.js?v=5";

function valuesForMethod(fields, method) {
  const { orderAmount, invoiceAmount, ...values } = fields;
  if (invoiceAmount && (method === "specified" || !orderAmount)) {
    values.amount = invoiceAmount;
    values.method = "specified";
  } else if (orderAmount) {
    values.amount = orderAmount;
    if (method === "specified") values.method = "order";
  }
  return values;
}

export function prepareImport(current, fields, defaults) {
  // Compare against the live fields, including edits made outside the paste box.
  const key = value => value.normalize("NFKC").replace(/\s/g, "").toUpperCase();
  const switched = ["name", "tax"].some(field =>
    fields[field] && current[field].trim() && key(fields[field]) !== key(current[field]));
  const incoming = valuesForMethod(fields, switched ? defaults.method : current.method);
  return { switched, values: switched ? { ...defaults, ...incoming } : incoming };
}

export function createMembershipLookup(plans) {
  const key = name => name.normalize("NFKC").toLowerCase().replace(/\s+/g, "")
    .replace(/^chatgpt/, "gpt").replace(/^pro(?=\d)/, "gptpro");
  const memberships = new Map();
  for (const [plan, tier] of Object.entries(plans)) {
    for (const [platform, name] of Object.entries(tier.names)) {
      memberships.set(key(platform + name), { platform, plan });
    }
    if (tier.legacyGPT) memberships.set(key("GPT" + tier.legacyGPT), { platform: "GPT", plan });
  }
  return name => memberships.get(key(name));
}

export function enableBillingImport({ calculator, billingForm, plans, formatAmount, onImport, setBusy, openDetails }) {
  const find = id => document.getElementById(id);
  const source = find("billing-source");
  const status = find("import-status");
  const clear = find("clear-billing-source");
  const edit = find("edit-source");
  const fileInput = find("billing-image");
  const targets = {
    name: find("billing-name"), tax: find("billing-tax"), item: find("billing-item"),
    quantity: find("billing-quantity"), note: find("billing-note"), amount: find("amount"),
    method: calculator.elements.method, platform: calculator.elements.platform, plan: calculator.elements.plan,
    seal: calculator.querySelector('[value="明细盖章"]'),
    special: calculator.querySelector('[value="专票"]')
  };
  const names = { name: "名称", tax: "税号", item: "品名", quantity: "数量", note: "备注", seal: "明细盖章", special: "专票", plan: "会员类型" };
  const lookupMembership = createMembershipLookup(plans);
  const snapshot = () => Object.fromEntries(Object.keys(targets).map(key => [key, read(key)]));
  // Default form values can differ from a browser-restored draft.
  const defaults = Object.fromEntries(Object.entries(targets).map(([key, field]) => {
    if (field.type === "checkbox") return [key, field.defaultChecked ? "是" : "否"];
    if (field instanceof RadioNodeList) return [key, Array.from(field).find(input => input.defaultChecked).value];
    return [key, field.defaultValue];
  }));
  let version = 0;
  let timer;
  let imageQueue = Promise.resolve();

  function read(key) {
    const field = targets[key];
    if (field.type === "checkbox") return field.checked ? "是" : "否";
    return field.value;
  }

  function write(key, value) {
    const field = targets[key];
    if (field.type === "checkbox") field.checked = value === "是";
    else field.value = value;
    field.removeAttribute?.("aria-invalid");
  }

  function parse(text, fromImage = false) {
    const result = parseBillingText(text, formatAmount, fromImage);
    const { membership, ...fields } = result.fields;
    if (membership) {
      const selection = lookupMembership(membership);
      if (selection) Object.assign(fields, selection);
      else result.message += "请手动选择会员平台和档位。";
    }
    return { fields, message: result.message };
  }

  function setSource(open) {
    const focusEdit = !open && document.activeElement === source;
    source.hidden = !open;
    edit.hidden = !source.value.trim();
    edit.setAttribute("aria-expanded", String(open));
    edit.textContent = open ? "收起原文" : "查看原文";
    if (focusEdit) edit.focus({ preventScroll: true });
  }
  edit.addEventListener("click", () => {
    setSource(source.hidden);
    if (!source.hidden) source.focus({ preventScroll: true });
  });
  source.labels[0].addEventListener("click", () => setSource(true));

  // Keep the draft on a failed import, but don't let the previous customer's
  // details masquerade as the new result.
  function showFailure(message) {
    const existing = Boolean(read("name").trim() || read("tax").trim());
    source.setAttribute("aria-invalid", String(existing));
    status.textContent = message + (existing ? "原资料已保留。请重试或清空原文后继续。" : "");
  }

  function apply(text, beforeImage, compact = false) {
    const { fields, message } = parse(text, Boolean(beforeImage));
    if (!Object.keys(fields).length) {
      showFailure(message || "未识别到开票资料，可以给名称、税号或金额加上标签再试。");
      return;
    }
    // Protect edits made while the image worker was running.
    const changed = new Set(Object.keys(targets).filter(key => beforeImage && read(key) !== beforeImage[key]));
    if (changed.has("amount") || changed.has("method")) {
      changed.add("amount");
      changed.add("method");
    }
    if (changed.has("platform") || changed.has("plan")) {
      changed.add("platform");
      changed.add("plan");
    }
    if (changed.has("name") || changed.has("tax")) {
      showFailure("识别期间抬头或税号已被修改。");
      return;
    }

    const { values, switched } = prepareImport(snapshot(), fields, defaults);
    const filled = [];
    for (const [key, value] of Object.entries(values)) {
      if (changed.has(key)) continue;
      write(key, value);
      if (names[key] && fields[key]) filled.push(names[key]);
    }
    onImport({ switched, fromImage: Boolean(beforeImage), keys: Object.keys(values).filter(
      key => !changed.has(key) && (fields[key] || (key === "amount" && values.amount))
    ) });
    if (values.amount && !changed.has("amount")) {
      const kind = read("method") === "specified" ? "指定开票金额" : "订单金额";
      filled.push(kind + "（" + values.amount + " 元）");
    }
    const summary = filled.length ? "已填入" + filled.join("、") + "。" : "";
    const review = beforeImage ? "请核对截图识别结果。" : "";
    const notice = switched ? "已更换抬头，其他未提供的资料已重置。" : "";
    status.textContent = notice + summary + message + (changed.size ? "已保留识别期间的手动修改。" : "") + review;
    if (!message && (beforeImage || compact)) setSource(false);
  }

  function invalidate() {
    clearTimeout(timer);
    source.removeAttribute("aria-invalid");
    return ++version;
  }

  function useText(text, compact = false) {
    invalidate();
    source.value = text;
    setSource(true);
    clear.hidden = !text;
    if (text.trim()) apply(text, null, compact);
    else status.textContent = "文字和截图都在你的设备上识别。";
    setBusy(false);
  }

  function useImage(file) {
    const current = invalidate();
    setBusy(true);
    const before = snapshot();
    const active = () => current === version;
    source.value = "";
    setSource(true);
    clear.hidden = false;
    status.textContent = "正在载入本机截图识别工具…";
    // Run one image worker at a time. A later paste always takes precedence.
    imageQueue = imageQueue.then(async () => {
      if (!active()) return;
      const { readBillingImage } = await import("./billing-ocr.js?v=6");
      if (!active()) return;
      const text = await readBillingImage(file, active, (progress, retrying) => {
        if (active()) status.textContent = (retrying ? "正在复核文字 " : "正在本机识别截图 ") + progress + "%…";
      });
      if (!active()) return;
      source.value = text.trim();
      setSource(true);
      if (source.value) apply(source.value, before);
      else showFailure("没有读到清晰文字。可以换一张截图，或直接粘贴文字。");
    }).catch(() => {
      if (active()) showFailure("截图未能识别，请换用 PNG 或 JPG 截图，或直接粘贴文字。");
    }).finally(() => {
      if (active()) setBusy(false);
    });
  }

  function handlePaste(event) {
    const directField = [targets.name, targets.tax, targets.item, targets.quantity, targets.amount].includes(event.target);
    if (event.target !== source && !directField) return;
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const text = clipboard.getData("text/plain");
    const imageItem = Array.from(clipboard.items || []).find(item => item.type.startsWith("image/"));
    const file = imageItem?.getAsFile() || Array.from(clipboard.files || []).find(item => item.type.startsWith("image/"));
    if (file && (!text.trim() || !Object.keys(parse(text).fields).length)) {
      event.preventDefault();
      if (event.target === targets.amount) openDetails();
      useImage(file);
    } else if (text.trim()) {
      if (directField) {
        const result = parse(text);
        if (Object.keys(result.fields).length < 2 && !result.message) return;
      }
      event.preventDefault();
      if (event.target === targets.amount) openDetails();
      useText(text, true);
    }
  }
  billingForm.addEventListener("paste", handlePaste);
  targets.amount.addEventListener("paste", handlePaste);
  function scheduleTyping() {
    invalidate();
    setBusy(true);
    clear.hidden = !source.value;
    timer = setTimeout(() => useText(source.value), 300);
  }
  source.addEventListener("input", event => { if (!event.isComposing) scheduleTyping(); });
  source.addEventListener("compositionend", scheduleTyping);
  clear.addEventListener("click", () => {
    useText("");
    source.focus();
  });
  find("pick-billing-image").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (file) useImage(file);
  });
  return { reset() { useText(""); }, expand() { setSource(true); } };
}
