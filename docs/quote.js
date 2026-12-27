export const plans = {
  plus: { names: { GPT: "Plus", Gemini: "Pro" }, rate: 7, orderExample: "140", invoiceExample: "200" },
  pro5: { names: { GPT: "Pro100", Gemini: "Ultra 5x" }, legacyGPT: "Pro 5x", rate: 6, orderExample: "610", invoiceExample: "800" },
  pro20: { names: { GPT: "Pro200", Gemini: "Ultra 20x" }, legacyGPT: "Pro 20x", rate: 5, orderExample: "1010", invoiceExample: "1200" },
  pro500: { names: { GPT: "Pro500" }, legacyGPT: "Pro 50x", rate: 4, orderExample: "500", invoiceExample: "1000" }
};
export const methods = {
  order: "只开订单金额",
  included: "补费也算进发票",
  specified: "指定含税开票金额"
};
export const methodHints = {
  order: "按订单金额开票，补费另付。",
  included: "开票金额包含订单金额和补费。",
  specified: "直接填写想开出的含税金额，补费另付。"
};
const numberFormat = new Intl.NumberFormat("zh-CN");

export function parseCents(raw) {
  const value = raw.normalize("NFKC").trim().replace(/^¥\s*/, "").replace(/\s*元$/, "");
  const match = /^(?:(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/.exec(value);
  if (!match) return null;
  const whole = (match[1] || "0").replace(/,/g, "");
  const fraction = (match[2] || match[3] || "").padEnd(2, "0");
  return BigInt(whole) * 100n + BigInt(fraction);
}

// Both arguments are nonnegative integers. Half-cent ties round up.
function roundedQuotient(numerator, denominator) {
  return (numerator + denominator / 2n) / denominator;
}

function quote(cents, rate, method) {
  const percent = BigInt(rate);
  if (method === "included") {
    const invoice = roundedQuotient(cents * 100n, 100n - percent);
    return { invoice, fee: invoice - cents };
  }
  return { invoice: cents, fee: roundedQuotient(cents * percent, 100n) };
}

export function money(cents, groupThousands = true) {
  const whole = cents / 100n;
  return (groupThousands ? numberFormat.format(whole) : whole.toString()) + "." + String(cents % 100n).padStart(2, "0");
}

export function exampleAmount(plan, method) {
  return method === "specified" ? plan.invoiceExample : plan.orderExample;
}

export function calculate(cents, rate, method) {
  if (method === "specified") return { ...quote(cents, rate, method), comparison: null };
  const comparison = {
    order: quote(cents, rate, "order"),
    included: quote(cents, rate, "included")
  };
  return { ...comparison[method], comparison };
}

// An order and a requested face value describe different amounts. Only show
// the user's real figure on choices where the input has the same meaning.
export function guideAmounts(cents, rate, current, plan) {
  return Object.fromEntries(Object.keys(methods).map(method => {
    const example = cents === null || (current === "specified") !== (method === "specified");
    const input = example ? parseCents(exampleAmount(plan, method)) : cents;
    return [method, { ...quote(input, rate, method), input, example }];
  }));
}
