export function billingReview(data) {
  // The message and the visual preview always come from the same ordered fields.
  const rows = [
    ["name", "名称", data.name.trim()],
    ["tax", "税号", data.tax.trim()],
    ["item", "品名", data.item.trim()],
    ["quantity", "数量", data.quantity.trim()],
    ["membership", "会员类型", data.membership],
    ["seal", "是否需要明细盖章", data.seal ? "是" : "否"],
    ["special", "是否需要专票", data.special ? "是" : "否"],
    ["total", "总金额", data.total],
    ["fee", "补费", data.fee],
    ["note", "发票的备注", data.note.trim()]
  ];
  const missing = rows.filter(([key, , value]) => !value && ["name", "tax", "item", "quantity"].includes(key))
    .map(([key]) => key);
  if (!data.total || !data.fee) missing.unshift("amount");
  // A reminder only. Treat unfamiliar identifiers as user data, not as invalid.
  const tax = data.tax.trim();
  const taxHint = tax && (!/^[A-Za-z0-9]+$/.test(tax) || ![15, 18, 20].includes(tax.length))
    ? "税号格式较少见，请对照原件核对字符和位数。" : "";
  const text = missing.length ? "" : rows.map(([, label, value]) => label + "：" + value).join("\n");
  return { rows, missing, text, taxHint };
}
