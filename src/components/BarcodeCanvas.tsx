import React, { useEffect, useMemo, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { buildQrMatrix, isQrFormat } from '../utils/qrMatrix';

interface BarcodeCanvasProps {
  code: string;
  /** Symbology the voucher was scanned in; QR vouchers are redrawn as QR. */
  format?: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  className?: string;
}

export const BarcodeCanvas: React.FC<BarcodeCanvasProps> = ({
  code,
  format,
  height = 84,
  width = 2,
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const isQr = isQrFormat(format);
  const qr = useMemo(() => (isQr ? buildQrMatrix(code.trim()) : null), [isQr, code]);

  useEffect(() => {
    const svg = svgRef.current;
    if (isQr || !svg || !code.trim()) return;

    const cleanCode = code.trim();
    const isEan13 = /^\d{13}$/.test(cleanCode);
    const isEan8 = /^\d{8}$/.test(cleanCode);
    const adaptiveWidth =
      cleanCode.length >= 26
        ? Math.min(width, 1.05)
        : cleanCode.length >= 22
        ? Math.min(width, 1.25)
        : cleanCode.length >= 18
        ? Math.min(width, 1.45)
        : cleanCode.length >= 14
        ? Math.min(width, 1.7)
        : width;

    const commonOpts = {
      width: adaptiveWidth,
      height,
      displayValue,
      font: 'JetBrains Mono, monospace',
      fontSize: cleanCode.length >= 26 ? 11 : cleanCode.length >= 22 ? 12 : cleanCode.length >= 18 ? 13 : 15,
      textMargin: 8,
      margin: 12,
      background: '#FFFFFF',
      lineColor: '#111814',
    };

    try {
      if (isEan13) {
        JsBarcode(svg, cleanCode, { ...commonOpts, format: 'EAN13' });
        return;
      }
      if (isEan8) {
        JsBarcode(svg, cleanCode, { ...commonOpts, format: 'EAN8' });
        return;
      }
      JsBarcode(svg, cleanCode, { ...commonOpts, format: 'CODE128' });
    } catch {
      // Fallback to CODE128 if check digit in EAN13/EAN8 doesn't match strict spec
      try {
        JsBarcode(svg, cleanCode, { ...commonOpts, format: 'CODE128' });
      } catch {
        // Fallback SVG remains clean if code contains unsupported characters
      }
    }
  }, [code, isQr, height, width, displayValue]);

  if (isQr) {
    return (
      <div className={`flex items-center justify-center bg-white rounded-xl overflow-hidden ${className}`}>
        {qr ? (
          <svg
            viewBox={`0 0 ${qr.size} ${qr.size}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={`Kod QR ${code}`}
            className="max-w-full h-auto"
            style={{ width: displayValue ? 240 : 140 }}
          >
            <rect width={qr.size} height={qr.size} fill="#FFFFFF" />
            <path d={qr.path} fill="#000000" />
          </svg>
        ) : (
          <p className="p-4 text-center text-xs text-[#991B1B]">
            Nie można narysować tego kodu QR — pokaż oryginalny wydruk.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center bg-white rounded-xl overflow-hidden ${className}`}>
      <svg ref={svgRef} className="max-w-full h-auto" aria-label={`Kod kreskowy ${code}`} />
    </div>
  );
};
