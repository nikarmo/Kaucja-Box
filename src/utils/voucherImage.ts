import JsBarcode from 'jsbarcode';
import { QUIET_MODULES, resolveLinearBarcode } from './barcodeModules';
import { buildQrMatrix, isQrFormat } from './qrMatrix';
import type { SharedVoucher } from './voucherLink';
import { formatPLN, getVoucherExpiryInfo } from './voucherParser';

const WIDTH = 1080;
const CODE_WIDTH = 1000;

function drawCode({ code, format }: SharedVoucher): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  if (isQrFormat(format)) {
    const qr = buildQrMatrix(code);
    if (!qr) return null;
    const module = Math.floor(640 / qr.size);
    canvas.width = canvas.height = qr.size * module;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000000';
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size; x++) {
        if (qr.isDark(x, y)) ctx.fillRect(x * module, y * module, module, module);
      }
    }
    return canvas;
  }

  const linear = resolveLinearBarcode(code);
  if (!linear) return null;
  // Whole pixels keep the bars sharp enough for a scanner
  const width = Math.min(6, Math.floor(CODE_WIDTH / (linear.modules + 2 * QUIET_MODULES)));
  if (width < 1) return null;
  JsBarcode(canvas, code, {
    format: linear.format,
    width,
    height: 300,
    displayValue: false,
    margin: 0,
    marginLeft: QUIET_MODULES * width,
    marginRight: QUIET_MODULES * width,
    background: '#FFFFFF',
    lineColor: '#000000',
  });
  return canvas;
}

/**
 * Draws a voucher that works at the till without the app. The wording matches what the
 * receipt reader understands, so the picture can also be added from the gallery.
 */
export async function renderVoucherImage(voucher: SharedVoucher): Promise<Blob | null> {
  const codeCanvas = drawCode(voucher);
  if (!codeCanvas) return null;
  await Promise.all(
    ['700 84px "Bricolage Grotesque"', '500 40px "DM Sans"', '500 34px "JetBrains Mono"'].map((font) =>
      document.fonts.load(font, 'Aż1').catch(() => [])
    )
  );

  const expiry = getVoucherExpiryInfo(voucher);
  const codeTop = 390;
  const codeBottom = codeTop + codeCanvas.height;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = codeBottom + 330;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  const text = (value: string, y: number, font: string, color = '#141A17') => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, WIDTH / 2, y, CODE_WIDTH);
  };

  text(voucher.store, 130, '700 84px "Bricolage Grotesque", sans-serif');
  text('Kupon z butelkomatu', 195, '500 38px "DM Sans", sans-serif', '#55605A');
  text(`Kwota: ${formatPLN(voucher.amount)}`, 315, '700 84px "Bricolage Grotesque", sans-serif', '#0C6E4F');
  ctx.drawImage(codeCanvas, Math.round((WIDTH - codeCanvas.width) / 2), codeTop);
  text(voucher.code, codeBottom + 55, '500 34px "JetBrains Mono", monospace');
  text(
    expiry.dateIso ? `Ważny do: ${expiry.shortDate}` : 'Ważny bezterminowo',
    codeBottom + 150,
    '600 48px "DM Sans", sans-serif'
  );
  if (voucher.bottlesCount) {
    text(`${voucher.bottlesCount} x opakowanie`, codeBottom + 210, '500 38px "DM Sans", sans-serif', '#55605A');
  }
  text('Można go użyć tylko raz', codeBottom + 275, '500 34px "DM Sans", sans-serif', '#55605A');

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
