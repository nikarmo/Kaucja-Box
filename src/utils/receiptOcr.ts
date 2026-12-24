import { createWorker, type Worker } from 'tesseract.js';
import { estimateBarcodeDeskewAngles } from './barcodeDecoder';

export interface ReceiptOcrResult {
  store?: string;
  amount?: number;
  bottlesCount?: number;
  rawText: string;
}

const STORE_OCR_PATTERNS: Array<{ name: string; patterns: RegExp[] }> = [
  { name: 'Lidl', patterns: [/\blidl\b/i, /lidl\.pl/i, /7811897358/, /jankowice/i] },
  {
    name: 'Biedronka',
    patterns: [
      /biedronk/i,
      /jeronimo/i,
      /martins/i,
      /kostrzyn/i,
      /[zż]niwna/i,
      /7791011327/,
      /biedronka\.pl/i,
    ],
  },
  { name: 'Kaufland', patterns: [/kaufland/i, /8992367273/] },
  { name: 'Żabka', patterns: [/[zż]abk/i, /5223071241/] },
  { name: 'Netto', patterns: [/\bnetto\b/i, /8510005425/] },
  { name: 'Auchan', patterns: [/auchan/i, /5260309174/] },
  { name: 'Carrefour', patterns: [/carrefour/i, /9370008168/] },
  { name: 'Dino', patterns: [/\bdino\b/i, /marketdino/i, /6211766191/] },
  { name: 'Stokrotka', patterns: [/stokrotk/i, /7122215623/] },
  { name: 'Polomarket', patterns: [/polomarket/i, /5562755674/] },
  { name: 'Aldi', patterns: [/\baldi\b/i, /aldi\.pl/i] },
  { name: 'Lewiatan', patterns: [/lewiatan/i] },
  { name: 'Intermarché', patterns: [/intermarch/i] },
  { name: 'E.Leclerc', patterns: [/leclerc/i] },
  { name: 'Rossmann', patterns: [/rossmann/i] },
];

let workerPromise: Promise<Worker> | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng').catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

function parsePlnNumber(raw: string): number | null {
  const normalized = raw.replace(/\s+/g, '').replace(',', '.');
  const val = Number.parseFloat(normalized);
  if (!Number.isFinite(val) || val <= 0 || val > 500) return null;
  return Math.round(val * 100) / 100;
}

export function parseReceiptOcrText(rawText: string): ReceiptOcrResult {
  const result: ReceiptOcrResult = { rawText };
  const cleanText = rawText.replace(/\r/g, '');
  const lines = cleanText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Detect store name
  for (const entry of STORE_OCR_PATTERNS) {
    if (entry.patterns.some((re) => re.test(cleanText))) {
      result.store = entry.name;
      break;
    }
  }

  // 2. Detect bottle/item count (e.g. "1x Butelka kaucja", "13 x Butelka plastikowa", "4x Puszka")
  let bottlesSum = 0;
  for (const line of lines) {
    const itemMatch = line.match(/\b(\d{1,3})\s*[x×]\s*(?:butelk|puszk|opakow|szkl|pet|kauc)/i);
    if (itemMatch) {
      const n = Number.parseInt(itemMatch[1], 10);
      if (n > 0 && n <= 500) bottlesSum += n;
    }
  }
  if (bottlesSum > 0) {
    result.bottlesCount = bottlesSum;
  }

  // 3. Detect refund amount (explicitly ignore T&C lines like "zakupy za 2 zł + wartość" or dates/NIPs)
  const isBoilerplateLine = (line: string) =>
    /regulamin|wa[zż]ny|zakup|dni\s+od|www\.|nip|bdo|ul\.|tel\.|20\d{2}/i.test(line);

  const amountRegex = /(?:^|[^\d])(\d{1,3}[.,]\d{2})(?=$|[^\d])/g;

  // Priority A: Lines with explicit total keywords (SUMA, RAZEM, ZWROT, KWOTA, RABAT, DO WYPŁATY, PLN)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isBoilerplateLine(line)) continue;
    if (/(?:suma|razem|zwrot|kwota|warto[sś][cć]|do\s*wyp|rabat|\bpln\b)/i.test(line)) {
      const matches = [...line.matchAll(amountRegex)];
      if (matches.length > 0) {
        const val = parsePlnNumber(matches[matches.length - 1][1]);
        if (val !== null) {
          result.amount = val;
          return result;
        }
      }
      // Check immediate next line if total value sits on the line below "SUMA:"
      const nextLine = lines[i + 1];
      if (nextLine && !isBoilerplateLine(nextLine)) {
        const nextMatches = [...nextLine.matchAll(amountRegex)];
        if (nextMatches.length > 0) {
          const val = parsePlnNumber(nextMatches[nextMatches.length - 1][1]);
          if (val !== null) {
            result.amount = val;
            return result;
          }
        }
      }
    }
  }

  // Priority B: Deposit item lines ("1x Butelka kaucja 0.50", "1x Puszka 0.50", "Butelka plastikowa 0,05")
  const itemAmounts: number[] = [];
  for (const line of lines) {
    if (isBoilerplateLine(line)) continue;
    if (/(?:butelk|puszk|kauc|opakow|pet|szkl)/i.test(line)) {
      const matches = [...line.matchAll(amountRegex)];
      if (matches.length > 0) {
        const val = parsePlnNumber(matches[matches.length - 1][1]);
        if (val !== null) itemAmounts.push(val);
      }
    }
  }
  if (itemAmounts.length > 0) {
    const total = itemAmounts.reduce((a, b) => a + b, 0);
    result.amount = Math.round(total * 100) / 100;
    return result;
  }

  // Priority C: Standalone decimal PLN amounts on non-boilerplate lines (e.g. summary row "1   0.50")
  const fallbackAmounts: number[] = [];
  for (const line of lines) {
    if (isBoilerplateLine(line)) continue;
    // Skip lines that look like long barcodes or dates
    if (/\d{8,}/.test(line) || /\d{2}\.\d{2}\.\d{4}/.test(line)) continue;
    const matches = [...line.matchAll(amountRegex)];
    for (const m of matches) {
      const val = parsePlnNumber(m[1]);
      if (val !== null) fallbackAmounts.push(val);
    }
  }
  if (fallbackAmounts.length > 0) {
    result.amount = Math.max(...fallbackAmounts);
  }

  return result;
}

/**
 * Prepares a deskewed, contrast-enhanced grayscale image (max 1500px) and runs
 * client-side Tesseract OCR to extract store name, refund amount, and bottle count.
 */
export async function extractReceiptDataFromBlob(
  blob: Blob,
  rotationDeg?: number
): Promise<ReceiptOcrResult> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Nie udało się wczytać zdjęcia do OCR.'));
      el.src = url;
    });

    const maxDim = 1500;
    const scale = Math.min(1.5, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const bctx = baseCanvas.getContext('2d', { willReadFrequently: true });
    if (!bctx) return { rawText: '' };
    bctx.drawImage(img, 0, 0, w, h);

    // Determine deskew angle: use provided angle from barcode decoder, or auto-estimate via Sobel
    let angle = rotationDeg ?? 0;
    if (rotationDeg === undefined) {
      const peaks = estimateBarcodeDeskewAngles(bctx.getImageData(0, 0, w, h));
      const best = peaks.find((a) => Math.abs(a) >= 7 && Math.abs(a) <= 48);
      if (best !== undefined) {
        angle = best;
      }
    }

    const renderOcrCanvas = (deg: number): HTMLCanvasElement => {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const rw = Math.max(1, Math.ceil(w * cos + h * sin));
      const rh = Math.max(1, Math.ceil(w * sin + h * cos));

      const canvas = document.createElement('canvas');
      canvas.width = rw;
      canvas.height = rh;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return canvas;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, rw, rh);
      ctx.translate(rw / 2, rh / 2);
      if (deg !== 0) {
        ctx.rotate(rad);
      }
      ctx.filter = 'grayscale(100%) contrast(135%)';
      ctx.drawImage(baseCanvas, -w / 2, -h / 2, w, h);
      return canvas;
    };

    const worker = await getOcrWorker();
    const firstPass = await worker.recognize(renderOcrCanvas(angle));
    let parsed = parseReceiptOcrText(firstPass.data.text || '');

    // If receipt had perspective tilt so barcode angle differed slightly from text baseline,
    // refine deskew by +7° toward steeper tilt when first OCR pass missed both store & amount.
    if (!parsed.store && parsed.amount === undefined && Math.abs(angle) >= 6 && Math.abs(angle) <= 45) {
      const refinedAngle = angle + Math.sign(angle) * 7;
      const secondPass = await worker.recognize(renderOcrCanvas(refinedAngle));
      const refined = parseReceiptOcrText(secondPass.data.text || '');
      if (refined.store || refined.amount !== undefined || refined.bottlesCount !== undefined) {
        parsed = refined;
      }
    }

    return parsed;
  } catch {
    return { rawText: '' };
  } finally {
    URL.revokeObjectURL(url);
  }
}
