import React, { useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { QUIET_MODULES, fitModuleWidth, resolveLinearBarcode } from '../utils/barcodeModules';
import { buildQrMatrix, isQrFormat } from '../utils/qrMatrix';

interface BarcodeCanvasProps {
  code: string;
  /** Symbology the voucher was scanned in; QR vouchers are redrawn as QR. */
  format?: string;
  height?: number;
  /** Side of a QR code in CSS px, or any CSS width. */
  qrSize?: number | string;
  displayValue?: boolean;
  className?: string;
}

export const BarcodeCanvas: React.FC<BarcodeCanvasProps> = ({
  code,
  format,
  height = 84,
  qrSize = 240,
  displayValue = true,
  className = '',
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [available, setAvailable] = useState(0);
  const cleanCode = code.trim();
  const isQr = isQrFormat(format);
  const qr = useMemo(() => (isQr ? buildQrMatrix(cleanCode) : null), [isQr, cleanCode]);
  const linear = useMemo(
    () => (isQr || !cleanCode ? null : resolveLinearBarcode(cleanCode, displayValue)),
    [isQr, cleanCode, displayValue]
  );

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setAvailable(box.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !linear || available === 0) return;
    const width = fitModuleWidth(linear.modules, available, window.devicePixelRatio || 1);
    const margin = QUIET_MODULES * width;
    JsBarcode(svg, cleanCode, {
      format: linear.format,
      width,
      height,
      displayValue,
      font: 'JetBrains Mono, monospace',
      fontSize: cleanCode.length >= 26 ? 11 : cleanCode.length >= 22 ? 12 : cleanCode.length >= 18 ? 13 : 15,
      textMargin: 8,
      marginTop: 12,
      marginBottom: 12,
      marginLeft: margin,
      marginRight: margin,
      background: '#FFFFFF',
      lineColor: '#000000',
    });
  }, [linear, cleanCode, available, height, displayValue]);

  return (
    <div
      ref={boxRef}
      data-theme="light"
      className={`w-full flex items-center justify-center bg-white rounded-xl overflow-hidden ${className}`}
    >
      {qr ? (
        <svg
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`Kod QR ${code}`}
          className="max-w-full h-auto"
          style={{ width: qrSize }}
        >
          <rect width={qr.size} height={qr.size} fill="#FFFFFF" />
          <path d={qr.path} fill="#000000" />
        </svg>
      ) : linear ? (
        <svg ref={svgRef} className="max-w-full h-auto" aria-label={`Kod kreskowy ${code}`} />
      ) : (
        <p className="p-4 text-center text-xs text-danger">
          Nie można narysować tego kodu — pokaż oryginalny wydruk.
        </p>
      )}
    </div>
  );
};
