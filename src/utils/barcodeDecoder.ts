import {
  prepareZXingModule,
  readBarcodes,
  type ReadInputBarcodeFormat,
  type ReaderOptions,
} from 'zxing-wasm/reader';
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export interface DecodedBarcode {
  text: string;
  format: string;
}

const ZXING_FORMATS: ReadInputBarcodeFormat[] = [
  'Code128',
  'EAN13',
  'EAN8',
  'ITF',
  'Code39',
  'UPCA',
  'UPCE',
  'QRCode',
  'DataBar',
  'DataBarExp',
];

const NATIVE_FORMATS = [
  'code_128',
  'ean_13',
  'ean_8',
  'itf',
  'code_39',
  'upc_a',
  'upc_e',
  'qr_code',
];

let wasmPrepared = false;

export function ensureZXingReady(): void {
  if (wasmPrepared) return;
  wasmPrepared = true;
  prepareZXingModule({
    overrides: {
      locateFile: (fileName: string) => {
        if (fileName.endsWith('.wasm')) return zxingWasmUrl;
        return fileName;
      },
    },
  });
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string; format: string }>>;
}

let cachedNativeDetector: NativeBarcodeDetector | null | undefined;

function getNativeBarcodeDetector(): NativeBarcodeDetector | null {
  if (cachedNativeDetector !== undefined) return cachedNativeDetector;
  try {
    const Ctor = (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => NativeBarcodeDetector })
      .BarcodeDetector;
    if (typeof Ctor === 'function') {
      cachedNativeDetector = new Ctor({ formats: NATIVE_FORMATS });
      return cachedNativeDetector;
    }
  } catch {
    // Fallback to ZXing WASM
  }
  cachedNativeDetector = null;
  return null;
}

function normalizeFormatName(raw: string): string {
  const upper = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper.includes('CODE128')) return 'CODE_128';
  if (upper.includes('EAN13')) return 'EAN_13';
  if (upper.includes('EAN8')) return 'EAN_8';
  if (upper.includes('CODE39')) return 'CODE_39';
  if (upper.includes('ITF')) return 'ITF';
  if (upper.includes('UPCA')) return 'UPC_A';
  if (upper.includes('UPCE')) return 'UPC_E';
  if (upper.includes('QR')) return 'QR_CODE';
  return raw.toUpperCase();
}

/**
 * Strips AIM symbology identifiers (e.g. "]C1", "]C0", "]E0", "]I0", "]Q1")
 * returned by Android BarcodeDetector / GS1-128 scanners, ASCII FNC1/GS control
 * characters, and GS1 HRI parentheses around numeric application identifiers.
 */
export function sanitizeBarcodeText(raw: string): string {
  let clean = raw.trim();
  // Remove AIM Symbology Identifier prefix like ]C1, ]C0, ]E0, ]I0, ]Q1, ]d2
  clean = clean.replace(/^\][A-Za-z][0-9A-Za-z]/, '');
  // Remove ASCII control characters (including GS 0x1D / FNC1)
  clean = clean.replace(/[\u0000-\u001F\u007F]/g, '');
  // If GS1 HRI formatted purely with digits & parentheses e.g. "(20)10(00)002000501125216299"
  if (/^[\d()]+$/.test(clean) && clean.includes('(')) {
    clean = clean.replace(/[()]/g, '');
  }
  return clean.trim();
}

interface RectBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Automatically locates dense 1D barcode bands on thermal receipts by finding
 * regions with strong horizontal edges (vertical bars) and low vertical edges.
 */
function find1DBarcodeCandidates(img: ImageData): RectBox[] {
  const { width, height, data } = img;
  if (width < 80 || height < 40) return [];

  const stepY = Math.max(2, Math.floor(height / 220));
  const gh = Math.floor(height / stepY);
  const binW = Math.max(2, Math.floor(width / 380));
  const gw = Math.floor(width / binW);
  if (gh < 6 || gw < 16) return [];

  const grid = new Float32Array(gw * gh);

  const luma = (x: number, y: number): number => {
    const i = (y * width + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };

  for (let gy = 1; gy < gh - 1; gy++) {
    const y = gy * stepY;
    for (let x = 2; x < width - 2; x++) {
      const gxDiff = Math.abs(luma(x + 1, y) - luma(x - 1, y));
      const gyDiff = Math.abs(luma(x, y + stepY) - luma(x, y - stepY));
      const s = gxDiff - gyDiff * 1.4;
      if (s > 18) {
        const bx = Math.min(gw - 1, Math.floor(x / binW));
        grid[gy * gw + bx] += s;
      }
    }
  }

  const rowScore = new Float32Array(gh);
  let peakRow = 0;
  let peakVal = 0;
  for (let gy = 0; gy < gh; gy++) {
    let sum = 0;
    const rowOff = gy * gw;
    for (let gx = 0; gx < gw; gx++) sum += grid[rowOff + gx];
    rowScore[gy] = sum;
    if (sum > peakVal) {
      peakVal = sum;
      peakRow = gy;
    }
  }

  if (peakVal <= 0) return [];

  let topRow = peakRow;
  let botRow = peakRow;
  while (topRow > 0 && rowScore[topRow - 1] >= peakVal * 0.4) topRow--;
  while (botRow < gh - 1 && rowScore[botRow + 1] >= peakVal * 0.4) botRow++;

  const spanRows = Math.max(2, botRow - topRow + 1);
  const midTop = topRow + Math.floor(spanRows * 0.2);
  const midBot = Math.max(midTop + 1, botRow - Math.floor(spanRows * 0.2));

  const colScore = new Float32Array(gw);
  let rawPeak = 0;
  for (let gx = 0; gx < gw; gx++) {
    let s = 0;
    for (let gy = midTop; gy <= midBot; gy++) s += grid[gy * gw + gx];
    colScore[gx] = s;
    if (s > rawPeak) rawPeak = s;
  }

  const rad = Math.max(5, Math.floor(gw * 0.02));
  const smooth = new Float32Array(gw);
  let maxSmooth = 0;
  for (let gx = 0; gx < gw; gx++) {
    let s = 0;
    let cnt = 0;
    for (let d = -rad; d <= rad; d++) {
      const j = gx + d;
      if (j >= 0 && j < gw) {
        s += colScore[j];
        cnt++;
      }
    }
    smooth[gx] = s / cnt;
    if (smooth[gx] > maxSmooth) maxSmooth = smooth[gx];
  }

  const thresh = maxSmooth * 0.16;
  let bestX0 = 0;
  let bestX1 = gw - 1;
  let bestSpan = 0;
  let curStart = -1;
  for (let gx = 0; gx < gw; gx++) {
    if (smooth[gx] >= thresh) {
      if (curStart === -1) curStart = gx;
    } else if (curStart !== -1) {
      if (gx - curStart > bestSpan) {
        bestSpan = gx - curStart;
        bestX0 = curStart;
        bestX1 = gx;
      }
      curStart = -1;
    }
  }
  if (curStart !== -1 && gw - curStart > bestSpan) {
    bestX0 = curStart;
    bestX1 = gw - 1;
  }

  const edgeThresh = rawPeak * 0.15;
  let tightX0 = bestX0;
  let tightX1 = bestX1;
  while (tightX0 < tightX1 && colScore[tightX0] < edgeThresh) tightX0++;
  while (tightX1 > tightX0 && colScore[tightX1] < edgeThresh) tightX1--;

  const x0 = Math.max(0, (tightX0 - 1) * binW);
  const x1 = Math.min(width, (tightX1 + 2) * binW);
  const fullY0 = topRow * stepY;
  const fullY1 = (botRow + 1) * stepY;
  const bh = Math.max(12, fullY1 - fullY0);

  if (x1 - x0 < 40) return [];

  return [
    { x0, x1, y0: Math.round(fullY0 + bh * 0.2), y1: Math.round(fullY0 + bh * 0.8) },
    { x0, x1, y0: Math.round(fullY0 + bh * 0.1), y1: Math.round(fullY0 + bh * 0.5) },
    { x0, x1, y0: Math.round(fullY0 + bh * 0.45), y1: Math.round(fullY0 + bh * 0.85) },
  ];
}

/**
 * Vertically averages a 1D barcode strip to eliminate thermal-printer grain,
 * strips dark hand/background outside the white paper edge, adds clean white
 * quiet-zone margins, and upscales horizontally for sub-pixel bar precision.
 */
function buildEnhanced1DStrip(
  img: ImageData,
  box: RectBox,
  scaleX = 2.5,
  trimOutsidePaper = true
): ImageData {
  const { width, data } = img;
  const cw = Math.max(10, box.x1 - box.x0);
  const ch = Math.max(6, box.y1 - box.y0);

  const colAvg = new Float32Array(cw);
  let minV = 255;
  let maxV = 0;

  for (let x = 0; x < cw; x++) {
    let sum = 0;
    for (let y = 0; y < ch; y++) {
      const i = ((box.y0 + y) * width + (box.x0 + x)) * 4;
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const v = sum / ch;
    colAvg[x] = v;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  let left = 0;
  let right = cw - 1;
  if (trimOutsidePaper) {
    const whiteLevel = minV + (maxV - minV) * 0.72;
    const maxEdgeScan = Math.floor(cw * 0.15);
    if (colAvg[0] < whiteLevel) {
      for (let x = 0; x < maxEdgeScan; x++) {
        if (colAvg[x] >= whiteLevel) {
          left = x;
          break;
        }
      }
    }
    if (colAvg[cw - 1] < whiteLevel) {
      for (let x = cw - 1; x >= cw - 1 - maxEdgeScan; x--) {
        if (colAvg[x] >= whiteLevel) {
          right = x;
          break;
        }
      }
    }
  }

  const subW = Math.max(10, right - left + 1);
  const padX = Math.max(70, Math.round(subW * scaleX * 0.14));
  const scaledW = Math.round(subW * scaleX);
  const nw = scaledW + padX * 2;
  const nh = 68;
  const range = Math.max(1, maxV - minV);
  const out = new Uint8ClampedArray(nw * nh * 4);
  out.fill(255);

  for (let x = 0; x < scaledW; x++) {
    const sx = left + x / scaleX;
    const ix = Math.min(cw - 2, Math.floor(sx));
    const fx = sx - ix;
    const v = colAvg[ix] * (1 - fx) + colAvg[ix + 1] * fx;
    const byte = Math.round(Math.max(0, Math.min(1, (v - minV) / range)) * 255);
    for (let y = 8; y < nh - 8; y++) {
      const di = (y * nw + (padX + x)) * 4;
      out[di] = byte;
      out[di + 1] = byte;
      out[di + 2] = byte;
    }
  }

  return new ImageData(out, nw, nh);
}

async function runZxing(imageData: ImageData, extra?: Partial<ReaderOptions>): Promise<DecodedBarcode | null> {
  ensureZXingReady();
  const results = await readBarcodes(imageData, {
    tryHarder: true,
    tryRotate: true,
    tryInvert: true,
    tryDownscale: true,
    textMode: 'Plain',
    formats: ZXING_FORMATS,
    maxNumberOfSymbols: 1,
    ...extra,
  });

  const valid = results.find((r) => r.isValid && r.text.trim().length > 0);
  if (!valid) return null;
  const cleaned = sanitizeBarcodeText(valid.text);
  if (!cleaned) return null;
  return {
    text: cleaned,
    format: normalizeFormatName(valid.format),
  };
}

/**
 * Decodes a barcode from an HTMLCanvasElement using:
 * 1. Native hardware BarcodeDetector (if available on Android Chrome/WebView)
 * 2. ZXing-C++ WASM direct scan
 * 3. Thermal Receipt 1D Booster (auto-locates dense 1D bars, trims dark background,
 *    adds white quiet-zone padding, averages vertical noise, and upscales)
 */
export async function decodeBarcodeFromCanvas(
  canvas: HTMLCanvasElement,
  options?: { runThermalBooster?: boolean }
): Promise<DecodedBarcode | null> {
  // 1. Hardware BarcodeDetector (Android ML Kit / Chrome)
  const nativeDetector = getNativeBarcodeDetector();
  if (nativeDetector) {
    try {
      const detected = await nativeDetector.detect(canvas);
      const hit = detected.find((d) => d.rawValue && d.rawValue.trim().length > 0);
      if (hit) {
        const cleaned = sanitizeBarcodeText(hit.rawValue);
        if (cleaned) {
          return {
            text: cleaned,
            format: normalizeFormatName(hit.format),
          };
        }
      }
    } catch {
      // Fall through to ZXing WASM
    }
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // 2. Direct ZXing-C++ WASM pass
  const direct = await runZxing(imageData);
  if (direct) return direct;

  // 3. Thermal Receipt 1D Booster (handles dense 19-digit Lidl/RVM CODE-128 barcodes)
  if (options?.runThermalBooster !== false) {
    const candidates = find1DBarcodeCandidates(imageData);
    for (const box of candidates) {
      for (const trimOutsidePaper of [true, false]) {
        const strip = buildEnhanced1DStrip(imageData, box, 2.5, trimOutsidePaper);
        const hit = await runZxing(strip, { tryRotate: false, tryDownscale: false, minLineCount: 2 });
        if (hit) return hit;
      }
    }
  }

  return null;
}

/**
 * Decodes a barcode from an uploaded photo (handles upright + 90-degree rotated photos).
 */
export async function decodeBarcodeFromFile(file: File): Promise<DecodedBarcode | null> {
  ensureZXingReady();

  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Nie udało się wczytać zdjęcia.'));
      el.src = imgUrl;
    });

    // Keep high resolution (up to 2200px) so dense 19-digit CODE-128 bars remain distinct
    const maxDim = 2200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    // Upright pass (Native + ZXing + Thermal 1D Booster)
    const upright = await decodeBarcodeFromCanvas(canvas, { runThermalBooster: true });
    if (upright) return upright;

    // 90-degree rotated pass in case user photographed receipt sideways
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = h;
    rotCanvas.height = w;
    const rctx = rotCanvas.getContext('2d', { willReadFrequently: true });
    if (!rctx) return null;
    rctx.translate(h / 2, w / 2);
    rctx.rotate(Math.PI / 2);
    rctx.drawImage(img, -w / 2, -h / 2, w, h);

    return await decodeBarcodeFromCanvas(rotCanvas, { runThermalBooster: true });
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}
