import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Flashlight,
  ImageUp,
  Keyboard,
  QrCode,
  RefreshCw,
  ScanBarcode,
  ZoomIn,
} from 'lucide-react';
import type { ParsedBarcodeResult } from '../types/voucher';
import {
  decodeBarcodeFromCanvas,
  decodeBarcodeFromFile,
  decodeTiltedBarcodeFromCanvas,
  ensureZXingReady,
} from '../utils/barcodeDecoder';
import { generateSampleRvmBarcode, parseDepositBarcode } from '../utils/voucherParser';

interface BarcodeScannerProps {
  onDetected: (result: ParsedBarcodeResult) => void;
  isActive: boolean;
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onDetected, isActive }) => {
  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'running' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [zoom2x, setZoom2x] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const decodingRef = useRef(false);
  const frameTickRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const mountedRef = useRef(true);
  const zoom2xRef = useRef(false);

  useEffect(() => {
    zoom2xRef.current = zoom2x;
    const track = trackRef.current;
    if (!track) return;
    try {
      const caps = track.getCapabilities?.() as MediaTrackCapabilities & {
        zoom?: { min: number; max: number };
      };
      if (caps?.zoom) {
        const target = zoom2x ? Math.min(2, caps.zoom.max) : Math.max(1, caps.zoom.min);
        void track.applyConstraints({
          advanced: [{ zoom: target } as MediaTrackConstraintSet],
        });
      }
    } catch {
      // Digital crop zoom still works via canvas
    }
  }, [zoom2x]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    decodingRef.current = false;

    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
    streamRef.current = null;
    trackRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    if (mountedRef.current) {
      setTorchOn(false);
      setTorchSupported(false);
      setCameraState('idle');
    }
  }, []);

  const handleDecoded = useCallback(
    (decodedText: string, formatName?: string, receiptImageBlob?: Blob, receiptRotationDeg?: number) => {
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
      if (receiptImageBlob) {
        parsed.receiptImageBlob = receiptImageBlob;
      }
      if (receiptRotationDeg !== undefined) {
        parsed.receiptRotationDeg = receiptRotationDeg;
      }
      onDetected(parsed);
    },
    [onDetected]
  );

  const scanCurrentVideoFrame = useCallback(async () => {
    if (decodingRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    decodingRef.current = true;
    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const tick = frameTickRef.current++;

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      // Alternate between a crisp full-width viewfinder band (higher bar pixel density)
      // and a wider center frame so receipts held slightly off-center still scan immediately.
      const useFullFrame = tick % 3 === 2;
      const isDigitalZoom = zoom2xRef.current;

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;

      if (!useFullFrame) {
        const cropWFrac = isDigitalZoom ? 0.62 : 0.92;
        const cropHFrac = isDigitalZoom ? 0.42 : 0.56;
        sw = Math.round(vw * cropWFrac);
        sh = Math.round(vh * cropHFrac);
        sx = Math.round((vw - sw) / 2);
        sy = Math.round((vh - sh) / 2);
      }

      // Preserve high resolution for thin 19-digit CODE-128 receipt bars
      const maxWidth = 1600;
      const scale = Math.min(1, maxWidth / sw);
      canvas.width = Math.max(1, Math.round(sw * scale));
      canvas.height = Math.max(1, Math.round(sh * scale));
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      // Run thermal 1D booster every other frame; every 4th frame also attempt auto-deskew for tilted receipts
      const runThermalBooster = tick % 2 === 1;
      let result = await decodeBarcodeFromCanvas(canvas, { runThermalBooster });
      if (!result && tick % 4 === 3) {
        result = await decodeTiltedBarcodeFromCanvas(canvas);
      }
      if (result && mountedRef.current) {
        // Capture full video frame for background OCR (store & amount extraction)
        let frameBlob: Blob | undefined;
        try {
          const snapCanvas = document.createElement('canvas');
          const snapScale = Math.min(1, 1400 / Math.max(vw, vh));
          snapCanvas.width = Math.max(1, Math.round(vw * snapScale));
          snapCanvas.height = Math.max(1, Math.round(vh * snapScale));
          const sctx = snapCanvas.getContext('2d');
          if (sctx) {
            sctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);
            frameBlob = await new Promise<Blob | undefined>((resolve) =>
              snapCanvas.toBlob((b) => resolve(b || undefined), 'image/jpeg', 0.88)
            );
          }
        } catch {
          frameBlob = undefined;
        }
        handleDecoded(result.text, result.format, frameBlob, result.rotationDeg);
      }
    } catch {
      // Ignore transient frame errors
    } finally {
      decodingRef.current = false;
    }
  }, [handleDecoded]);

  const startCamera = useCallback(async () => {
    if (!mountedRef.current) return;
    ensureZXingReady();
    setErrorMessage('');
    setCameraState('starting');

    stopCamera();

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setCameraState('error');
      setErrorMessage(
        'Ta przeglądarka nie udostępnia aparatu. Użyj przycisku zdjęcia kuponu lub wpisz kod ręcznie.'
      );
      return;
    }

    try {
      // Request Full HD rear camera so dense 1D receipt barcodes have crisp bars
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
        },
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0] || null;
      trackRef.current = track;

      if (track) {
        // Request continuous autofocus & check torch support
        try {
          const caps = track.getCapabilities?.() as MediaTrackCapabilities & {
            torch?: boolean;
            focusMode?: string[];
          };
          setTorchSupported(Boolean(caps?.torch));
          if (caps?.focusMode && caps.focusMode.includes('continuous')) {
            await track.applyConstraints({
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            });
          }
        } catch {
          setTorchSupported(false);
        }
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      if (!mountedRef.current) {
        stopCamera();
        return;
      }

      setCameraState('running');
      frameTickRef.current = 0;
      scanTimerRef.current = window.setInterval(() => {
        void scanCurrentVideoFrame();
      }, 220);
    } catch (err) {
      if (!mountedRef.current) return;
      setCameraState('error');
      const raw = err instanceof Error ? err.message : String(err);
      if (/Permission|NotAllowed|denied/i.test(raw)) {
        setErrorMessage(
          'Brak dostępu do aparatu. Zezwól aplikacji na użycie kamery albo zeskanuj kod ze zdjęcia poniżej.'
        );
      } else if (/NotFound|Requested device not found/i.test(raw)) {
        setErrorMessage(
          'Nie wykryto aparatu w tym urządzeniu. Możesz wgrać zdjęcie kuponu lub wpisać numer ręcznie.'
        );
      } else {
        setErrorMessage(
          'Nie udało się uruchomić aparatu. Użyj przycisku zdjęcia kuponu lub wpisz kod ręcznie.'
        );
      }
    }
  }, [scanCurrentVideoFrame, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (isActive && mode === 'camera') {
      const timer = window.setTimeout(() => {
        void startCamera();
      }, 100);
      return () => {
        window.clearTimeout(timer);
        stopCamera();
      };
    } else {
      stopCamera();
    }
  }, [isActive, mode, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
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
      stopCamera();
      const result = await decodeBarcodeFromFile(file);
      if (result) {
        handleDecoded(result.text, result.format, file, result.rotationDeg);
      } else {
        setPhotoError(
          'Nie udało się odczytać kodu ze zdjęcia. Zrób wyraźniejsze zbliżenie na sam kod kreskowy lub wpisz numer ręcznie.'
        );
        if (mode === 'camera' && isActive) {
          void startCamera();
        }
      }
    } catch {
      setPhotoError(
        'Nie udało się przetworzyć zdjęcia. Spróbuj ponownie albo wpisz numer kodu ręcznie.'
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
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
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
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover transition-transform duration-200 ${
                zoom2x ? 'scale-125' : 'scale-100'
              }`}
            />

            {/* Viewfinder Guide Overlay — wide band optimized for 1D receipt barcodes */}
            {cameraState === 'running' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4 sm:p-6">
                <div className="w-[92%] max-w-[380px] h-[132px] rounded-xl border-2 border-white/85 relative shadow-[0_0_0_9999px_rgba(17,24,20,0.40)]">
                  <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-[2px] bg-[#22C55E]" />
                </div>
                <p className="mt-3.5 text-xs font-medium text-white/95 bg-black/55 px-3 py-1.5 rounded-lg text-center">
                  Wypełnij ramkę kodem kreskowym z kuponu (10–15 cm)
                </p>
              </div>
            )}

            {/* Loading Overlay */}
            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#111814] text-white/80 gap-3 p-6">
                <ScanBarcode className="w-8 h-8 text-[#34D399]" />
                <p className="text-sm font-medium">Uruchamianie aparatu HD...</p>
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

            {/* Camera utility buttons: Zoom + Torch */}
            {cameraState === 'running' && (
              <div className="absolute top-3 right-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom2x((prev) => !prev)}
                  aria-label={zoom2x ? 'Wyłącz przybliżenie 2x' : 'Włącz przybliżenie 2x'}
                  className={`min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-colors ${
                    zoom2x
                      ? 'bg-[#0D6E4F] text-white'
                      : 'bg-black/55 text-white hover:bg-black/75'
                  }`}
                >
                  <ZoomIn className="w-4 h-4 shrink-0" />
                  <span>{zoom2x ? '2×' : '1×'}</span>
                </button>

                {torchSupported && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    aria-label={torchOn ? 'Wyłącz latarkę' : 'Włącz latarkę'}
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                      torchOn
                        ? 'bg-[#0D6E4F] text-white'
                        : 'bg-black/55 text-white hover:bg-black/75'
                    }`}
                  >
                    <Flashlight className="w-5 h-5" />
                  </button>
                )}
              </div>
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
              <span>{photoBusy ? 'Analizowanie zdjęcia...' : 'Zeskanuj ze zdjęcia'}</span>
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
              inputMode="numeric"
              autoComplete="off"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="np. 2001179100019000005"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] font-mono text-base tracking-wider text-[#111814] placeholder:text-[#8A968F] focus:outline-none focus:ring-2 focus:ring-[#0D6E4F] focus:border-[#0D6E4F]"
            />
            <p className="mt-2 text-xs text-[#526058]">
              Obsługuje kody CODE-128 (np. Lidl / RVM Systems), EAN-13, EAN-8, ITF i QR.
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
