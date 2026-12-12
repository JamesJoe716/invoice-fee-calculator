import { parseBillingText } from "./billing-text.js?v=5";
import { parseCents } from "./quote.js?v=2";

// Decode locally before OCR so clipboard images and phone screenshots use the same path.
async function prepareImage(file) {
  if (file.type === "image/svg+xml") throw new Error("Use a raster screenshot");
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(1, 8192 / Math.max(width, height), Math.sqrt(8000000 / (width * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Keep the second pass bounded even on phones with large screenshots.
function buyerLabels(text) {
  const compact = text.replace(/[ \t]+/g, "");
  return Number(/(?:名称|全称|抬头)[:：]/.test(compact)) +
    Number(/(?:税号|识别号|信用代码)[:：]/.test(compact));
}

export function shouldRetry(text, width, height) {
  return width * height <= 1800000 && Math.max(width, height) <= 2048 && buyerLabels(text) < 2;
}

export function chooseReading(original, retry) {
  if (buyerLabels(retry) <= buyerLabels(original)) return original;
  const cents = value => parseCents(value)?.toString() ?? "";
  const first = parseBillingText(original, cents, true);
  const second = parseBillingText(retry, cents, true);
  // A cropped or reordered second pass must not silently replace known
  // buyer details, drop an amount, or turn multiple buyers into one.
  if (first.message || second.message) return original;
  const key = value => value?.normalize("NFKC").replace(/\s/g, "");
  for (const [name, value] of Object.entries(first.fields)) {
    if (key(second.fields[name]) !== key(value)) return original;
  }
  return retry;
}

export async function readBillingImage(file, active, onProgress) {
  const canvas = await prepareImage(file);
  let worker;
  let retrying = false;
  try {
    if (!active()) return "";
    const { default: Tesseract } = await import("./ocr-v7/tesseract.esm.min.js");
    const assets = new URL("./ocr-v7/", import.meta.url);
    if (!active()) return "";
    // Language downloads can fail before createWorker resolves; its error callback reports that stage.
    worker = await new Promise((resolve, reject) => {
      Tesseract.createWorker("chi_sim+eng", Tesseract.OEM.LSTM_ONLY, {
        workerPath: new URL("worker.min.js", assets).href,
        corePath: assets.href,
        langPath: new URL("models/", assets).href,
        cachePath: "invoice-ocr-v7-fast",
        workerBlobURL: false,
        errorHandler: reject,
        logger(event) {
          if (event.status === "recognizing text") onProgress(Math.round(event.progress * 100), retrying);
        }
      }).then(resolve, reject);
    });
    if (!active()) return "";
    await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });
    const original = (await worker.recognize(canvas)).data.text;
    if (!active() || !shouldRetry(original, canvas.width, canvas.height)) return original;
    retrying = true;
    // A second layout pass can join a split label. Enlarging already
    // legible text makes it harder to distinguish Chinese strokes.
    const scale = Math.min(2, 800 / canvas.width, Math.sqrt(3200000 / (canvas.width * canvas.height)));
    const block = scale > 1 ? document.createElement("canvas") : canvas;
    try {
      if (block !== canvas) {
        block.width = Math.round(canvas.width * scale);
        block.height = Math.round(canvas.height * scale);
        block.getContext("2d").drawImage(canvas, 0, 0, block.width, block.height);
      }
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK });
      const retry = (await worker.recognize(block)).data.text;
      return chooseReading(original, retry);
    } catch {
      return original;
    } finally {
      if (block !== canvas) block.width = block.height = 1;
    }
  } finally {
    canvas.width = canvas.height = 1;
    if (worker) await worker.terminate();
  }
}
