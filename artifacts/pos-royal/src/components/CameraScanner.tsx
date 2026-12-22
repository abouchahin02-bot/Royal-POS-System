import { useEffect, useRef, useState, type ReactNode } from "react";
import { CameraOff, Image, ScanBarcode, SwitchCamera, X, Zap } from "lucide-react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import UnknownBarcodeDialog from "./UnknownBarcodeDialog";

interface CameraScannerProps {
  onDetected: (barcode: string) => void;
  onClose: () => void;
  label?: string;
  bottomPanel?: ReactNode;
  bottomAction?: ReactNode;
  continuous?: boolean;
  onPreview?: (barcode: string) => void;
  isBarcodeKnown?: (barcode: string) => boolean;
  onAddUnknownBarcode?: (barcode: string) => void;
}

type FacingMode = "environment" | "user";
type DecodeSource = "camera" | "manual" | "image";
type ScannerStartAttempt = { scanner: Html5Qrcode; promise: Promise<unknown> };
type ZoomRange = { min: number; max: number; step: number };

const SCANNER_ID = "royal-pos-scanner";
const DUPLICATE_COOLDOWN_MS = 1500;
const ZOOM_KEY = "royal-pos-scanner-zoom";

// تحديد أنواع الباركود المطلوبة فقط يسرّع القراءة
const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export default function CameraScanner({
  onDetected,
  onClose,
  label,
  bottomPanel,
  bottomAction,
  continuous = false,
  onPreview,
  isBarcodeKnown,
  onAddUnknownBarcode,
}: CameraScannerProps) {
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [zoomRange, setZoomRange] = useState<ZoomRange | null>(null);
  const [zoom, setZoom] = useState(1);

  const detectedRef = useRef(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerStartRef = useRef<ScannerStartAttempt | null>(null);
  const stopPromiseRef = useRef<Promise<void> | null>(null);
  const generationRef = useRef(0);
  const startRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const lastAcceptedAtRef = useRef(new Map<string, number>());
  const messageTimeoutRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const callbacksRef = useRef({ onDetected, onPreview, isBarcodeKnown, onAddUnknownBarcode });
  callbacksRef.current = { onDetected, onPreview, isBarcodeKnown, onAddUnknownBarcode };

  const showStatus = (message: string) => {
    setStatusMessage(message);
    if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
    messageTimeoutRef.current = window.setTimeout(() => {
      messageTimeoutRef.current = null;
      setStatusMessage("");
    }, 1800);
  };

  const disposeScanner = async (scanner: Html5Qrcode) => {
    try {
      await scanner.stop();
    } catch {
      // A scanner that is still waiting for permission or already stopped has
      // no active camera track to stop; clear() below still releases its DOM.
    }
    try {
      scanner.clear();
    } catch {
      // The element may already have been cleared by a concurrent cleanup.
    }
  };

  const stopScanner = async () => {
    generationRef.current += 1;
    videoTrackRef.current = null;
    if (mountedRef.current) {
      setScanning(false);
      setTorchEnabled(false);
      setZoomRange(null);
    }
    if (stopPromiseRef.current) {
      await stopPromiseRef.current;
      return;
    }
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;

    const startAttempt = scannerStartRef.current;
    const stopping = (async () => {
      // html5-qrcode creates and plays its video asynchronously. Clearing its
      // container before start() settles can reject video.play() as an
      // unhandled browser error, so let the pending startup finish first.
      if (startAttempt?.scanner === scanner) {
        try {
          await startAttempt.promise;
        } catch {
          // Failed startup is still safe to dispose after its promise settles.
        }
      }
      await disposeScanner(scanner);
    })();
    stopPromiseRef.current = stopping;
    try {
      await stopping;
    } finally {
      if (stopPromiseRef.current === stopping) stopPromiseRef.current = null;
    }
  };

  const handleDecodedCode = (code: string, source: DecodeSource): "accepted" | "unknown" | "duplicate" => {
    const normalizedCode = code.trim();
    if (!normalizedCode) return "duplicate";
    if (!continuous && detectedRef.current) return "duplicate";

    const known = callbacksRef.current.isBarcodeKnown?.(normalizedCode);
    if (known === false) {
      detectedRef.current = true;
      callbacksRef.current.onPreview?.(normalizedCode);
      setUnknownBarcode(normalizedCode);
      void stopScanner();
      return "unknown";
    }

    if (continuous && source === "camera") {
      const now = Date.now();
      const lastAcceptedAt = lastAcceptedAtRef.current.get(normalizedCode) ?? 0;
      if (now - lastAcceptedAt < DUPLICATE_COOLDOWN_MS) return "duplicate";
      lastAcceptedAtRef.current.set(normalizedCode, now);
      if (lastAcceptedAtRef.current.size > 80) {
        const oldest = lastAcceptedAtRef.current.keys().next().value;
        if (oldest) lastAcceptedAtRef.current.delete(oldest);
      }
      try {
        if (typeof navigator.vibrate === "function") navigator.vibrate(35);
      } catch {
        // Vibration is an optional device capability.
      }
    } else if (!continuous) {
      detectedRef.current = true;
      void stopScanner();
    }

    callbacksRef.current.onPreview?.(normalizedCode);
    callbacksRef.current.onDetected(normalizedCode);
    showStatus(continuous ? "تمت الإضافة إلى قائمة المسح" : "تم التقاط الباركود");
    return "accepted";
  };

  const applyZoom = async (value: number) => {
    try {
      await videoTrackRef.current?.applyConstraints({
        advanced: [{ zoom: value } as unknown as MediaTrackConstraintSet],
      });
    } catch {
      // Zoom is an optional device capability.
    }
  };

  const changeZoom = (value: number) => {
    setZoom(value);
    void applyZoom(value);
    try {
      localStorage.setItem(ZOOM_KEY, String(value));
    } catch {
      // Storage may be unavailable.
    }
  };

  const configureVideoTrack = async (video: HTMLVideoElement | null) => {
    if (video) {
      // Ensure inline playback inside Android WebView / Capacitor.
      video.setAttribute("playsinline", "true");
      video.setAttribute("webkit-playsinline", "true");
      video.muted = true;
    }
    const track = (video?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    if (!track) return;
    videoTrackRef.current = track;

    type Capabilities = { torch?: boolean; focusMode?: string[]; zoom?: ZoomRange };
    let capabilities: Capabilities | undefined;
    try {
      capabilities = track.getCapabilities?.() as unknown as Capabilities | undefined;
    } catch {
      capabilities = undefined;
    }

    setTorchAvailable(Boolean(capabilities?.torch));

    // Enable continuous autofocus when the device supports it; ignore otherwise.
    try {
      const focusModes = capabilities?.focusMode;
      if (Array.isArray(focusModes) && focusModes.includes("continuous")) {
        await track.applyConstraints({
          advanced: [{ focusMode: "continuous" } as unknown as MediaTrackConstraintSet],
        });
      }
    } catch {
      // Unsupported focus constraint is expected on some devices.
    }

    const caps = capabilities?.zoom;
    if (!caps || videoTrackRef.current !== track) return;
    let saved = 1;
    try {
      saved = Number(localStorage.getItem(ZOOM_KEY)) || 1;
    } catch {
      // Storage may be unavailable.
    }
    const value = Math.min(caps.max, Math.max(caps.min, saved));
    setZoomRange({ min: caps.min, max: caps.max, step: caps.step || 0.1 });
    setZoom(value);
    await applyZoom(value);
  };

  const startScanner = async (requestedFacing: FacingMode = facingMode) => {
    const requestId = ++startRequestRef.current;
    setError(null);
    setScanning(false);
    setTorchEnabled(false);
    setProcessingImage(false);

    await stopScanner();
    if (!mountedRef.current || requestId !== startRequestRef.current) return;

    const generation = ++generationRef.current;
    detectedRef.current = false;
    setUnknownBarcode(null);

    // Use the native BarcodeDetector when available (fast on Android).
    const scanner = new Html5Qrcode(SCANNER_ID, {
      verbose: false,
      formatsToSupport: BARCODE_FORMATS,
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    });
    scannerRef.current = scanner;

    const originalPlay = HTMLMediaElement.prototype.play;
    const cameraPlayRequests: Promise<void>[] = [];
    const monitoredPlay: typeof originalPlay = function (this: HTMLMediaElement) {
      const playRequest = originalPlay.call(this);
      if (this instanceof HTMLVideoElement && this.closest(`#${SCANNER_ID}`)) {
        const trackedRequest = playRequest.then(
          () => undefined,
          (cause: unknown) => {
            throw cause;
          },
        );
        // html5-qrcode does not await/catch video.play(); observe its promise so
        // teardown cannot produce the runtime overlay for an expected abort.
        void trackedRequest.catch(() => undefined);
        cameraPlayRequests.push(trackedRequest);
      }
      return playRequest;
    };
    HTMLMediaElement.prototype.play = monitoredPlay;
    const restorePlayMethod = () => {
      if (HTMLMediaElement.prototype.play === monitoredPlay) {
        HTMLMediaElement.prototype.play = originalPlay;
      }
    };

    let startPromise: Promise<null>;
    try {
      startPromise = scanner.start(
        { facingMode: requestedFacing },
        {
          fps: 20,
          qrbox: { width: 240, height: 120 },
          disableFlip: true,
          // دقة أعلى تساعد على قراءة الباركود الصغير
          videoConstraints: {
            facingMode: requestedFacing,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        (code) => {
          if (generation === generationRef.current) handleDecodedCode(code, "camera");
        },
        () => {},
      );
    } catch (cause) {
      restorePlayMethod();
      scannerRef.current = null;
      await disposeScanner(scanner);
      if (mountedRef.current && generation === generationRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذّر تشغيل الكاميرا.");
      }
      return;
    }

    const readyPromise = startPromise
      .then(
        async () => {
          // The library's start() resolves before its unawaited play() request
          // necessarily settles. Wait for the actual request before clearing.
          await Promise.all(cameraPlayRequests);
        },
        async (cause: unknown) => {
          await Promise.allSettled(cameraPlayRequests);
          throw cause;
        },
      )
      .finally(restorePlayMethod);
    const startAttempt = { scanner, promise: readyPromise };
    scannerStartRef.current = startAttempt;

    try {
      await readyPromise;
      if (!mountedRef.current || generation !== generationRef.current) {
        if (scannerRef.current === scanner) scannerRef.current = null;
        // stopScanner owns cleanup for a cancelled startup and waits for this
        // promise before clearing the scanner's DOM.
        return;
      }
      setScanning(true);
      const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
      await configureVideoTrack(video);
    } catch (cause: unknown) {
      if (scannerRef.current === scanner) scannerRef.current = null;
      if (!mountedRef.current || generation !== generationRef.current) return;
      await disposeScanner(scanner);
      const message = cause instanceof Error ? cause.message.toLowerCase() : "";
      if (message.includes("permission") || message.includes("allowed") || message.includes("denied")) {
        setError("يرجى السماح بالوصول إلى الكاميرا من إعدادات المتصفح.");
      } else if (message.includes("device") || message.includes("found")) {
        setError("لا توجد كاميرا متاحة على هذا الجهاز.");
      } else {
        setError("تعذّر تشغيل الكاميرا. تحقق من الإذن ثم أعد المحاولة.");
      }
    } finally {
      if (scannerStartRef.current === startAttempt) scannerStartRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    // StrictMode runs an extra setup/cleanup cycle in development. Deferring
    // startup one task lets that test cleanup cancel itself before requesting
    // camera access, preventing two html5-qrcode instances from sharing a DOM id.
    const startupTimer = window.setTimeout(() => {
      void startScanner("environment");
    }, 0);
    return () => {
      window.clearTimeout(startupTimer);
      mountedRef.current = false;
      startRequestRef.current += 1;
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      void stopScanner();
    };
  }, []);

  const handleClose = async () => {
    startRequestRef.current += 1;
    await stopScanner();
    onClose();
  };

  const handleManual = () => {
    const code = manualCode.trim();
    if (!code) return;
    const result = handleDecodedCode(code, "manual");
    if (result === "accepted") setManualCode("");
  };

  const toggleTorch = async () => {
    const scanner = scannerRef.current;
    if (!scanner || !scanning) {
      showStatus("الفلاش غير متاح في هذه الكاميرا.");
      return;
    }
    const next = !torchEnabled;
    try {
      await scanner.applyVideoConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchEnabled(next);
    } catch {
      setTorchAvailable(false);
      setTorchEnabled(false);
      showStatus("لا يدعم هذا الجهاز تشغيل الفلاش من المتصفح.");
    }
  };

  const switchCamera = async () => {
    const next: FacingMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    await startScanner(next);
  };

  const scanImage = async (file: File) => {
    await stopScanner();
    if (!mountedRef.current) return;
    const generation = ++generationRef.current;
    const imageScanner = new Html5Qrcode(SCANNER_ID, {
      verbose: false,
      formatsToSupport: BARCODE_FORMATS,
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    });
    scannerRef.current = imageScanner;
    setProcessingImage(true);
    showStatus("جارٍ قراءة الباركود من الصورة...");
    let resumeCamera = false;

    try {
      const code = await imageScanner.scanFile(file, false);
      if (!mountedRef.current || generation !== generationRef.current) return;
      scannerRef.current = null;
      await imageScanner.clear();
      const known = callbacksRef.current.isBarcodeKnown?.(code) !== false;
      const result = handleDecodedCode(code, "image");
      resumeCamera = continuous && known && result === "accepted";
    } catch {
      if (mountedRef.current && generation === generationRef.current) {
        showStatus("لم أجد باركوداً واضحاً في الصورة. جرّب صورة أقرب أو أوضح.");
        resumeCamera = continuous;
      }
    } finally {
      if (scannerRef.current === imageScanner) scannerRef.current = null;
      try {
        await imageScanner.clear();
      } catch {
        // Already cleared after a successful scan or during unmount.
      }
      if (mountedRef.current) {
        setProcessingImage(false);
        if (resumeCamera && generation === generationRef.current) void startScanner(facingMode);
      }
    }
  };

  const hasBottomPanel = Boolean(bottomPanel);
  const showZoom = Boolean(zoomRange) && scanning && !unknownBarcode && !processingImage;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-black"
      style={{ direction: "rtl", paddingBottom: "env(safe-area-inset-bottom)" }}
      data-testid="overlay-camera-scanner"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-gold/20 bg-[#0b0b09] px-4 py-3">
        <div className="flex items-center gap-2">
          <ScanBarcode size={18} className="text-gold" />
          <span className="text-sm font-semibold text-ivory">{label || "مسح الباركود"}</span>
        </div>
        <button
          type="button"
          onClick={() => void handleClose()}
          aria-label="إغلاق الماسح"
          data-testid="button-close-scanner"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-white/5 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <X size={20} />
        </button>
      </header>

      <section
        className="relative min-h-0 flex-1 shrink-0 overflow-hidden bg-black"
        style={hasBottomPanel ? { height: "28%", flex: "none" } : undefined}
        aria-label="منطقة الكاميرا"
        data-testid="region-scanner-camera"
      >
        <div id={SCANNER_ID} className="h-full w-full" />

        <div className="absolute inset-x-3 top-3 z-30 flex items-center justify-between">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void switchCamera()}
              disabled={!scanning || Boolean(unknownBarcode)}
              aria-label={facingMode === "environment" ? "تبديل إلى الكاميرا الأمامية" : "تبديل إلى الكاميرا الخلفية"}
              title="تبديل الكاميرا"
              data-testid="button-switch-camera"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/20 bg-black/65 text-gold transition hover:bg-gold/10 disabled:opacity-40"
            >
              <SwitchCamera size={18} />
            </button>
            <button
              type="button"
              onClick={() => void toggleTorch()}
              disabled={!scanning || Boolean(unknownBarcode)}
              aria-label={torchEnabled ? "إطفاء الفلاش" : "تشغيل الفلاش"}
              title={torchAvailable ? "الفلاش" : "الفلاش غير مدعوم"}
              data-testid="button-toggle-torch"
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition disabled:opacity-40 ${
                torchEnabled ? "border-gold bg-gold text-black" : "border-gold/20 bg-black/65 text-gold hover:bg-gold/10"
              }`}
            >
              <Zap size={18} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={processingImage}
            aria-label="المسح من صورة"
            title="المسح من صورة أو المعرض"
            data-testid="button-scan-image"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/20 bg-black/65 text-gold transition hover:bg-gold/10 disabled:opacity-40"
          >
            <Image size={18} />
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            aria-label="اختر صورة تحتوي على باركود"
            data-testid="input-scanner-image"
            className="hidden"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void scanImage(file);
            }}
          />
        </div>

        {scanning && !unknownBarcode && !processingImage && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="relative h-[132px] w-[250px]">
              <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-[3px] border-t-[3px] border-gold" />
              <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-[3px] border-t-[3px] border-gold" />
              <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-[3px] border-r-[3px] border-gold" />
              <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-[3px] border-l-[3px] border-gold" />
              <div className="absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-gold/80 shadow-[0_0_14px_rgba(222,184,70,0.9)]" />
            </div>
            {!showZoom && (
              <p className="absolute bottom-3 text-center text-[11px] text-gold/70">
                وجّه الكاميرا نحو الباركود
              </p>
            )}
          </div>
        )}

        {showZoom && zoomRange && (
          <div className="absolute inset-x-3 bottom-1.5 z-30 flex items-center gap-2 rounded-xl bg-black/65 px-2 py-1" dir="ltr">
            {[1, 2, 3]
              .filter((level) => level >= zoomRange.min && level <= zoomRange.max)
              .map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => changeZoom(level)}
                  className={`h-8 w-8 shrink-0 rounded-full text-[11px] font-bold ${
                    Math.abs(zoom - level) < 0.05 ? "bg-gold text-black" : "bg-white/10 text-gold"
                  }`}
                >
                  {level}x
                </button>
              ))}
            <input
              type="range"
              min={zoomRange.min}
              max={zoomRange.max}
              step={zoomRange.step}
              value={zoom}
              onChange={(event) => changeZoom(Number(event.target.value))}
              aria-label="التقريب"
              className="min-w-0 flex-1 accent-yellow-500"
            />
          </div>
        )}

        {statusMessage && (
          <p
            role="status"
            data-testid="status-scanner-feedback"
            className="absolute bottom-12 left-3 right-3 z-30 mx-auto w-fit max-w-[90%] rounded-full border border-gold/20 bg-black/75 px-3 py-1.5 text-center text-[11px] text-gold"
          >
            {statusMessage}
          </p>
        )}

        {(error || processingImage || (!scanning && !unknownBarcode && !error && !processingImage)) && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/85 px-8 text-center">
            {error ? (
              <>
                <CameraOff size={38} className="text-rose-300" />
                <p className="text-sm leading-relaxed text-rose-200">{error}</p>
                <button
                  type="button"
                  onClick={() => void startScanner(facingMode)}
                  data-testid="button-retry-camera"
                  className="rounded-xl bg-gold px-5 py-2.5 text-sm font-bold text-black"
                >
                  إعادة المحاولة
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-gold border-t-transparent" />
                <p className="text-xs text-gold/80">
                  {processingImage ? "جارٍ قراءة الصورة..." : "جارٍ طلب إذن الكاميرا وتشغيلها..."}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {hasBottomPanel ? (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-gold/25 bg-[#0b0b09]">
          {bottomPanel}
        </div>
      ) : null}

      <form
        className="shrink-0 border-t border-gold/15 bg-[#0d0d0b] px-3 py-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          handleManual();
        }}
        data-testid="form-manual-barcode"
      >
        <label htmlFor="scanner-manual-code" className="mb-1.5 block text-[10px] text-muted-foreground">
          أو أدخل الباركود يدوياً
        </label>
        <div className="flex gap-2">
          <input
            id="scanner-manual-code"
            type="text"
            value={manualCode}
            onChange={(event) => setManualCode(event.target.value)}
            placeholder="الباركود..."
            autoComplete="off"
            className="min-w-0 flex-1 rounded-xl border border-gold/20 bg-white/[0.04] px-3 py-2.5 text-left text-sm text-ivory placeholder:text-muted-foreground/60 focus:border-gold/50 focus:outline-none"
            dir="ltr"
            data-testid="input-manual-barcode"
          />
          <button
            type="submit"
            disabled={!manualCode.trim()}
            data-testid="button-add-manual-barcode"
            className="min-w-16 rounded-xl bg-gold px-4 py-2 text-sm font-bold text-black transition hover:bg-[#e4c452] disabled:opacity-40"
          >
            إضافة
          </button>
        </div>
      </form>

      {bottomAction ? (
        <div className="shrink-0 border-t border-gold/20 bg-[#090907] px-3 pb-3 pt-2">
          {bottomAction}
        </div>
      ) : null}

      {unknownBarcode && (
        <UnknownBarcodeDialog
          barcode={unknownBarcode}
          onAddProduct={() => {
            const barcode = unknownBarcode;
            setUnknownBarcode(null);
            callbacksRef.current.onAddUnknownBarcode?.(barcode);
          }}
          onRescan={() => {
            callbacksRef.current.onPreview?.("");
            setManualCode("");
            detectedRef.current = false;
            void startScanner(facingMode);
          }}
        />
      )}

      <style>{`
        #${SCANNER_ID} { width: 100% !important; height: 100% !important; }
        #${SCANNER_ID} video { width: 100% !important; height: 100% !important; object-fit: cover; border-radius: 0 !important; }
        #${SCANNER_ID} img { display: none !important; }
        #${SCANNER_ID} > div:last-child { display: none !important; }
      `}</style>
    </div>
  );
}
