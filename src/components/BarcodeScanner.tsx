import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Flashlight,
  ImageUp,
  Keyboard,
  QrCode,
  RefreshCw,
  ScanBarcode,
} from 'lucide-react';
import type { ParsedBarcodeResult } from '../types/voucher';
import { generateSampleRvmBarcode, parseDepositBarcode } from '../utils/voucherParser';

interface BarcodeScannerProps {
  onDetected: (result: ParsedBarcodeResult) => void;
  isActive: boolean;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onDetected, isActive }) => {
  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'running' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const mountedRef = useRef(true);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors if stream already stopped
    }
    scannerRef.current = null;
    if (mountedRef.current) {
      setTorchOn(false);
      setTorchSupported(false);
      setCameraState('idle');
    }
  }, []);

  const handleDecoded = useCallback(
    (decodedText: string, formatName?: string) => {
      const now = Date.now();
      const trimmed = decodedText.trim();
      if (!trimmed) return;
      if (lastScanRef.current.code === trimmed && now - lastScanRef.current.at < 2500) {
        return;
      }
      lastScanRef.current = { code: trimmed, at: now };

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(70);
      }

      const parsed = parseDepositBarcode(trimmed, formatName || 'CODE_128');
      onDetected(parsed);
    },
    [onDetected]
  );

  const startCamera = useCallback(async () => {
    if (!mountedRef.current) return;
    setErrorMessage('');
    setCameraState('starting');

    await stopCamera();

    const container = document.getElementById('kaucja-qr-reader');
    if (!container) {
      setCameraState('error');
      setErrorMessage('Nie udało się uruchomić podglądu aparatu.');
      return;
    }

    try {
      const html5QrCode = new Html5Qrcode('kaucja-qr-reader', {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const width = Math.min(Math.floor(viewfinderWidth * 0.86), 340);
            const height = Math.min(Math.floor(viewfinderHeight * 0.44), 150);
            return { width: Math.max(width, 200), height: Math.max(height, 100) };
          },
          aspectRatio: 1.333,
        },
        (decodedText, decodedResult) => {
          const fmt = decodedResult?.result?.format?.formatName;
          handleDecoded(decodedText, fmt);
        },
        () => {
          // Continuous frame scanning misses are expected
        }
      );

      if (!mountedRef.current) {
        await stopCamera();
        return;
      }

      setCameraState('running');

      // Check torch capability if supported by device camera
      try {
        const capabilities = html5QrCode.getRunningTrackCameraCapabilities();
        const torchCap = capabilities?.torchFeature?.();
        setTorchSupported(Boolean(torchCap && torchCap.isSupported()));
      } catch {
        setTorchSupported(false);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setCameraState('error');
      const raw = err instanceof Error ? err.message : String(err);
      if (/Permission|NotAllowed|denied/i.test(raw)) {
        setErrorMessage(
          'Brak dostępu do aparatu. Zezwól przeglądarce na użycie kamery albo zeskanuj kod ze zdjęcia poniżej.'
        );
      } else if (/NotFound|Requested device not found/i.test(raw)) {
        setErrorMessage(
          'Nie wykryto kamery w tym urządzeniu. Możesz wgrać zdjęcie kuponu lub wpisać numer ręcznie.'
        );
      } else {
        setErrorMessage(
          'Nie udało się uruchomić kamery. Użyj przycisku zdjęcia kuponu lub wpisz kod ręcznie.'
        );
      }
    }
  }, [handleDecoded, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (isActive && mode === 'camera') {
      const timer = window.setTimeout(() => {
        void startCamera();
      }, 120);
      return () => {
        window.clearTimeout(timer);
        void stopCamera();
      };
    } else {
      void stopCamera();
    }
  }, [isActive, mode, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const instance = scannerRef.current;
    if (!instance || !torchSupported) return;
    try {
      const next = !torchOn;
      const caps = instance.getRunningTrackCameraCapabilities();
      await caps.torchFeature().apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoBusy(true);
    setPhotoError('');

    try {
      await stopCamera();
      const fileScanner = new Html5Qrcode('kaucja-file-reader-hidden', {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      const result = await fileScanner.scanFileV2(file, false);
      fileScanner.clear();
      handleDecoded(result.decodedText, result.result?.format?.formatName);
    } catch {
      setPhotoError(
        'Nie udało się odczytać kodu ze zdjęcia. Zrób wyraźniejsze zbliżenie na sam kod kreskowy lub wpisz numer ręcznie.'
      );
      if (mode === 'camera' && isActive) {
        void startCamera();
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    const fmt = /^\d{13}$/.test(cleaned)
      ? 'EAN_13'
      : /^\d{8}$/.test(cleaned)
      ? 'EAN_8'
      : 'CODE_128';
    const parsed = parseDepositBarcode(cleaned, fmt);
    setManualCode('');
    onDetected(parsed);
  };

  return (
    <div className="space-y-4">
      {/* Hidden container for photo file scanning */}
      <div id="kaucja-file-reader-hidden" className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoUpload}
        className="hidden"
      />

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#EAEFED] rounded-xl">
        <button
          type="button"
          onClick={() => setMode('camera')}
          className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            mode === 'camera'
              ? 'bg-white text-[#111814] shadow-xs'
              : 'text-[#526058] hover:text-[#111814]'
          }`}
        >
          <Camera className="w-4 h-4 shrink-0" />
          <span>Aparat</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('manual')}
          className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            mode === 'manual'
              ? 'bg-white text-[#111814] shadow-xs'
              : 'text-[#526058] hover:text-[#111814]'
          }`}
        >
          <Keyboard className="w-4 h-4 shrink-0" />
          <span>Wpisz kod</span>
        </button>
      </div>

      {mode === 'camera' ? (
        <div className="bg-white border border-[#E2E7E4] rounded-2xl overflow-hidden">
          <div className="relative bg-[#111814] aspect-[4/3] w-full overflow-hidden flex items-center justify-center">
            <div id="kaucja-qr-reader" className="w-full h-full" />

            {/* Viewfinder Guide Overlay */}
            {cameraState === 'running' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                <div className="w-full max-w-[300px] h-[126px] rounded-xl border-2 border-white/80 relative shadow-[0_0_0_9999px_rgba(17,24,20,0.42)]">
                  <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-[2px] bg-[#22C55E]" />
                </div>
                <p className="mt-4 text-xs font-medium text-white/90 bg-black/50 px-3 py-1.5 rounded-lg">
                  Ustaw kod kreskowy z kuponu wewnątrz ramki
                </p>
              </div>
            )}

            {/* Loading Overlay */}
            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#111814] text-white/80 gap-3 p-6">
                <ScanBarcode className="w-8 h-8 text-[#34D399]" />
                <p className="text-sm font-medium">Uruchamianie aparatu...</p>
              </div>
            )}

            {/* Error Overlay */}
            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#141C18] text-white p-6 text-center">
                <CameraOff className="w-8 h-8 text-white/60 mb-3" />
                <p className="text-sm text-white/85 max-w-xs leading-relaxed">
                  {errorMessage}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#111814] text-sm font-medium hover:bg-white/90 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Spróbuj ponownie</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#0D6E4F] text-white text-sm font-medium hover:bg-[#09573E] transition-colors"
                  >
                    <ImageUp className="w-4 h-4" />
                    <span>Skanuj ze zdjęcia</span>
                  </button>
                </div>
              </div>
            )}

            {/* Flashlight button when supported */}
            {cameraState === 'running' && torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-label={torchOn ? 'Wyłącz latarkę' : 'Włącz latarkę'}
                className={`absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                  torchOn
                    ? 'bg-[#0D6E4F] text-white'
                    : 'bg-black/55 text-white hover:bg-black/75'
                }`}
              >
                <Flashlight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Action bar under camera */}
          <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E7E4]">
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] bg-white text-sm font-medium text-[#111814] hover:bg-[#F4F7F5] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <ImageUp className="w-4 h-4 text-[#0D6E4F] shrink-0" />
              <span>{photoBusy ? 'Odczytywanie...' : 'Zeskanuj ze zdjęcia'}</span>
            </button>

            <button
              type="button"
              onClick={() => onDetected(generateSampleRvmBarcode())}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EEF4F1] text-sm font-medium text-[#0D6E4F] hover:bg-[#E1ECE7] transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Przykładowy skan</span>
            </button>
          </div>

          {photoError && (
            <div className="px-4 pb-4">
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2.5">
                {photoError}
              </p>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white border border-[#E2E7E4] rounded-2xl p-5 space-y-4"
        >
          <div>
            <label
              htmlFor="manual-barcode-input"
              className="block text-sm font-medium text-[#111814] mb-1.5"
            >
              Numer kodu kreskowego z kuponu
            </label>
            <input
              id="manual-barcode-input"
              type="text"
              inputMode="text"
              autoComplete="off"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="np. 2910418006504"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] font-mono text-base tracking-wider text-[#111814] placeholder:text-[#8A968F] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F] focus:border-[#0D6E4F]"
            />
            <p className="mt-2 text-xs text-[#526058]">
              Obsługuje kody EAN-13, EAN-8, CODE-128 oraz kody z paragonów kaucyjnych.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09573E] disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              Dalej — uzupełnij sklep i kwotę
            </button>
            <button
              type="button"
              onClick={() => onDetected(generateSampleRvmBarcode())}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#EEF4F1] text-sm font-medium text-[#0D6E4F] hover:bg-[#E1ECE7] transition-colors whitespace-nowrap"
            >
              Wypełnij testowy kod
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
