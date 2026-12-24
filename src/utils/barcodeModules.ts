import JsBarcode from 'jsbarcode';

/** White margin on each side of a 1D code, in modules. */
export const QUIET_MODULES = 10;

export type LinearFormat = 'EAN13' | 'EAN8' | 'CODE128';

function countModules(code: string, format: LinearFormat, displayValue: boolean): number | null {
  const target: { encodings?: Array<{ data: string }> } = {};
  try {
    JsBarcode(target, code, { format, displayValue });
  } catch {
    return null;
  }
  return target.encodings?.reduce((sum, part) => sum + part.data.length, 0) || null;
}

/**
 * Picks the 1D symbology for a code; CODE-128 when it is not a valid EAN.
 * Printing the digits widens EAN-13, whose first digit stands beside the bars.
 */
export function resolveLinearBarcode(
  code: string,
  displayValue = false
): { format: LinearFormat; modules: number } | null {
  const preferred: LinearFormat | null = /^\d{13}$/.test(code)
    ? 'EAN13'
    : /^\d{8}$/.test(code)
    ? 'EAN8'
    : null;
  for (const format of preferred ? [preferred, 'CODE128' as const] : ['CODE128' as const]) {
    const modules = countModules(code, format, displayValue);
    if (modules) return { format, modules };
  }
  return null;
}

/**
 * Widest bar width (CSS px) that fits the available width while keeping every
 * bar a whole number of device pixels, so scanners see sharp, even bars.
 */
export function fitModuleWidth(modules: number, availablePx: number, pixelRatio: number): number {
  const devicePx = Math.floor((availablePx * pixelRatio) / (modules + 2 * QUIET_MODULES));
  return Math.min(4, Math.max(1, devicePx) / pixelRatio);
}
