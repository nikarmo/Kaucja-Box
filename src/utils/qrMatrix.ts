import QRCode from 'qrcode';

/** Quiet zone required by the QR spec, in modules. */
const QUIET_ZONE = 4;

export interface QrMatrix {
  /** Side length in modules, including the quiet zone. */
  size: number;
  isDark: (x: number, y: number) => boolean;
  /** SVG path covering all dark modules (1 unit = 1 module). */
  path: string;
}

export function isQrFormat(format?: string): boolean {
  return /^QR/i.test(format ?? '');
}

/** Returns null when the text is empty or too long to fit in a QR code. */
export function buildQrMatrix(text: string): QrMatrix | null {
  if (!text) return null;
  try {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const n = modules.size;
    const isDark = (x: number, y: number) => {
      const col = x - QUIET_ZONE;
      const row = y - QUIET_ZONE;
      return col >= 0 && row >= 0 && col < n && row < n && Boolean(modules.get(row, col));
    };
    const size = n + QUIET_ZONE * 2;
    let path = '';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (isDark(x, y)) path += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { size, isDark, path };
  } catch {
    return null;
  }
}
