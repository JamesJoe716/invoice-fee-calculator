// Draw only the public estimate. Never rasterize the form or the page.
export async function receiptPNG({ membership, rate, method, extras, inputLabel, input, invoice, fee }, printer, mark) {
  const canvas = document.createElement("canvas");
  canvas.width = 420 * 3;
  canvas.height = 556 * 3;
  const ctx = canvas.getContext("2d");
  ctx.scale(3, 3);
  await document.fonts?.ready;
  if (!printer.complete) await printer.decode().catch(() => {});

  const ink = "#17223d";
  const slate = "#62708b";
  const blue = "#354ff0";
  function text(value, x, y, size, weight, color, maxWidth, align = "left") {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = weight + " " + size + 'px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(value, x, y, maxWidth);
  }
  function gradient(y1, y2, from, to) {
    const paint = ctx.createLinearGradient(20, y1, 400, y2);
    paint.addColorStop(0, from);
    paint.addColorStop(1, to);
    return paint;
  }
  // The two half circles form the tear line in the paper.
  function paper() {
    ctx.beginPath();
    ctx.moveTo(42, 20);
    ctx.arcTo(400, 20, 400, 42, 22);
    ctx.lineTo(400, 463);
    ctx.arc(400, 473, 10, -Math.PI / 2, Math.PI / 2, true);
    ctx.arcTo(400, 536, 378, 536, 22);
    ctx.arcTo(20, 536, 20, 514, 22);
    ctx.lineTo(20, 483);
    ctx.arc(20, 473, 10, Math.PI / 2, -Math.PI / 2, true);
    ctx.arcTo(20, 20, 42, 20, 22);
    ctx.closePath();
  }
  ctx.fillStyle = gradient(0, 556, "#e3ecff", "#f0eeff");
  ctx.fillRect(0, 0, 420, 556);
  ctx.save();
  ctx.shadowColor = "rgba(35,55,136,.15)";
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = "#fff";
  paper();
  ctx.fill();
  ctx.restore();

  ctx.save();
  paper();
  ctx.clip();
  ctx.fillStyle = gradient(20, 207, "#235af3", "#7357fb");
  ctx.fillRect(20, 20, 380, 187);
  ctx.strokeStyle = "rgba(255,255,255,.09)";
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.moveTo(40, 207 + i * 7);
    ctx.bezierCurveTo(225, 180 + i * 9, 240, 24 + i * 7, 410, 34 + i * 6);
    ctx.stroke();
  }
  const showPrinter = printer.naturalWidth && invoice.length <= 9;
  if (showPrinter) {
    const width = invoice.length <= 6 ? 155 : 126;
    const height = width * printer.naturalHeight / printer.naturalWidth;
    ctx.save();
    ctx.translate(390 - width / 2, 112);
    ctx.rotate(.08);
    ctx.drawImage(printer, -width / 2, -height / 2, width, height);
    ctx.restore();
  }
  const space = !showPrinter ? 332 : invoice.length <= 6 ? 188 : 214;
  text("开票金额", 46, 67, 16, 580, "#fff", space);
  text("¥ " + invoice, 44, 124, invoice.length <= 6 ? 44 : 34, 730, "#fff", space);
  text("应补费用", 46, 171, 15, 550, "#fff", 68);
  text("¥ " + fee, 119, 173, 24, 700, "#fff2ac", space - 73);
  ctx.restore();

  text("费用明细", 46, 248, 19, 680, ink, 160);
  ctx.fillStyle = "#adbcd8";
  let left = 298;
  for (const width of [1,3,1,2,4,1,2,1,3,4,1,1,2,3,2,1,2,1,3]) {
    ctx.fillRect(left, 232, width, 17);
    left += width + 2;
  }
  const rows = [
    ["会员类型", membership], ["开票方式", method], ["附加要求", extras],
    [inputLabel, "¥ " + input], ["合计补费比例", rate]
  ];
  rows.forEach(([label, value], index) => {
    const y = 289 + index * 37;
    text(label, 46, y, 15, 450, slate, 126);
    text(value, 374, y, index === 4 ? 19 : 16, 630, index === 4 ? blue : ink, 196, "right");
  });
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = "#c6d0e7";
  ctx.beginPath();
  ctx.moveTo(45, 473);
  ctx.lineTo(375, 473);
  ctx.stroke();
  if (mark?.naturalWidth) ctx.drawImage(mark, 45, 493, 26, 26);
  text("开票助手", mark?.naturalWidth ? 78 : 46, 512, 16, 680, blue, 118);
  text("费用试算单 · 仅供核对", 374, 511, 13, 450, slate, 200, "right");
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG encoding failed")), "image/png");
  });
}
