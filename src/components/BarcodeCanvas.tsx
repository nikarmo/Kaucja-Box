import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeCanvasProps {
  code: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  className?: string;
}

export const BarcodeCanvas: React.FC<BarcodeCanvasProps> = ({
  code,
  height = 84,
  width = 2,
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !code.trim()) return;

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
  }, [code, height, width, displayValue]);

  return (
    <div className={`flex items-center justify-center bg-white rounded-xl overflow-hidden ${className}`}>
      <svg ref={svgRef} className="max-w-full h-auto" aria-label={`Kod kreskowy ${code}`} />
    </div>
  );
};
