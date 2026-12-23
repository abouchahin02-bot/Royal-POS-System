import { useEffect, useRef, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { Torch } from "@capawesome/capacitor-torch";
import { CameraOff, Image, ScanBarcode, SwitchCamera, X, Zap } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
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
  onPlayFeedbackSound?: (kind: "found" | "new") => void;
}

type FacingMode = "environment" | "user";
type DecodeSource = "camera" | "manual" | "image";

const SCANNER_ID = "royal-pos-scanner";
const DUPLICATE_COOLDOWN_MS = 1500;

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
  onPlayFeedbackSound,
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

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const detectedRef = useRef(false);
  const lastAcceptedAtRef = useRef(new Map<string, number>());
  const messageTimeoutRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const generationRef = useRef(0);

  const callbacksRef = useRef({
    onDetected,
    onPreview,
    isBarcodeKnown,
    onAddUnknownBarcode,
    onPlayFeedbackSound,
  });
  callbacksRef.current = {
    onDetected,
    onPreview,
    isBarcodeKnown,
    onAddUnknownBarcode,
    onPlayFeedbackSound,
  };

  const showStatus = (message: string) => {
    setStatusMessage(message);
    if (messageTimeoutRef.current !== null) {
      window.clearTimeout(messageTimeoutRef.current);
    }
    messageTimeoutRef.current = window.setTimeout(() => {
      messageTimeoutRef.current = null;
      setStatusMessage("");
    }, 1800);
  };

  const getVideoTrack = () => {
    const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
    return (video?.srcObject as MediaStream | null)?.getVideoTracks()[0];
  };

  const disableNativeTorchSilently = () => {
    if (Capacitor.isNativePlatform()) {
      void Torch.disable().catch(() => {});
    }
  };

  const stopScanner = async () => {
    generationRef.current += 1;
    if (mountedRef.current) {
      setScanning(false);
      setTorchEnabled(false);
    }
    disableNativeTorchSilently();

    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;

    try {
      await scanner.stop();
    } catch {
      // already stopped / still starting
    }
    try {
      scanner.clear();
    } catch {
      // ignore
    }
  };

  const handleDecodedCode = (
    code: string,
    source: DecodeSource,
  ): "accepted" | "unknown" | "duplicate" => {
    const normalized = code.trim();
    if (!normalized) return "duplicate";
    if (!continuous && detectedRef.current) return "duplicate";

    const known = callbacksRef.current.isBarcodeKnown?.(normalized);
    if (known === false) {
      detectedRef.current = true;
      callbacksRef.current.onPlayFeedbackSound?.("new");
      callbacksRef.current.onPreview?.(normalized);
      setUnknownBarcode(normalized);
      void stopScanner();
      return "unknown";
    }

    if (continuous && source === "camera") {
      const now = Date.now();
      const last = lastAcceptedAtRef.current.get(normalized) ?? 0;
      if (now - last < DUPLICATE_COOLDOWN_MS) return "duplicate";
      lastAcceptedAtRef.current.set(normalized, now);
      if (lastAcceptedAtRef.current.size > 80) {
        const oldest = lastAcceptedAtRef.current.keys().next().value;
        if (oldest) lastAcceptedAtRef.current.delete(oldest);
      }
      try {
        if (typeof navigator.vibrate === "function") navigator.vibrate(35);
      } catch {
        // ignore
      }
    } else if (!continuous) {
      detectedRef.current = true;
      void stopScanner();
    }

    callbacksRef.current.onPreview?.(normalized);
    callbacksRef.current.onDetected(normalized);
    showStatus(continuous ? "تمت الإضافة إلى قائمة المسح" : "تم التقاط الباركود");
    return "accepted";
  };

  const configureVideoTrack = async () => {
    const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
    if (video) {
      video.setAttribute("playsinline", "true");
      video.setAttribute("webkit-playsinline", "true");
      video.muted = true;
    }
    const track = (video?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    if (!track) return;

    let capabilities:
      | {
          torch?: boolean;
          zoom?: { min?: number; max?: number; step?: number };
        }
      | undefined;
    try {
      capabilities = track.getCapabilities?.() as unknown as typeof capabilities;
    } catch {
      capabilities = undefined;
    }

    let nativeTorchSupported = false;
    if (Capacitor.isNativePlatform()) {
      try {
        const check = await Torch.isAvailable();
        nativeTorchSupported = Boolean(
          (check as unknown as { available?: boolean })?.available ?? check,
        );
      } catch {
        nativeTorchSupported = true;
      }
    }
    setTorchAvailable(Boolean(capabilities?.torch) || nativeTorchSupported);

    const advanced: Record<string, unknown>[] = [{ focusMode: "continuous" }];
    const zoomCaps = capabilities?.zoom;
    if (
      zoomCaps &&
      typeof zoomCaps.min === "number" &&
      typeof zoomCaps.max === "number" &&
      zoomCaps.max > zoomCaps.min
    ) {
      advanced.push({ zoom: Math.min(zoomCaps.max, Math.max(1.5, zoomCaps.min)) });
    }
    try {
      await track.applyConstraints({
        advanced: advanced as unknown as MediaTrackConstraintSet[],
      });
    } catch {
      // unsupported constraint — expected on some devices
    }
  };

  const startScanner = async (requestedFacing: FacingMode = facingMode) => {
    setError(null);
    setScanning(false);
    setTorchEnabled(false);
    setProcessingImage(false);

    await stopScanner();
    if (!mountedRef.current) return;

    const generation = ++generationRef.current;
    detectedRef.current = false;
    setUnknownBarcode(null);

    const scanner = new Html5Qrcode(SCANNER_ID, {
      verbose: false,
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    });
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: requestedFacing },
        {
          fps: 20,
          qrbox: { width: 240, height: 120 },
          disableFlip: true,
        },
        (code) => {
          if (generation === generationRef.current) handleDecodedCode(code, "camera");
        },
        () => {},
      );

      if (!mountedRef.current || generation !== generationRef.current) return;

      setScanning(true);
      await configureVideoTrack();
    } catch (cause) {
      if (scannerRef.current === scanner) scannerRef.current = null;
      if (!mountedRef.current || generation !== generationRef.current) return;

      try {
        await scanner.clear();
      } catch {
        // ignore
      }

      const message = cause instanceof Error ? cause.message.toLowerCase() : "";
      if (
        message.includes("permission") ||
        message.includes("allowed") ||
        message.includes("denied")
      ) {
        setError("يرجى السماح بالوصول إلى الكاميرا من إعدادات المتصفح.");
      } else if (message.includes("device") || message.includes("found")) {
        setError("لا توجد كاميرا متاحة على هذا الجهاز.");
      } else {
        setError("تعذّر تشغيل الكاميرا. تحقق من الإذن ثم أعد المحاولة.");
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const t = window.setTimeout(() => void startScanner("environment"), 0);
    return () => {
      window.clearTimeout(t);
      mountedRef.current = false;
      if (messageTimeoutRef.current !== null) {
        window.clearTimeout(messageTimeoutRef.current);
      }
      disableNativeTorchSilently();
      void stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = async () => {
    disableNativeTorchSilently();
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
    const next = !torchEnabled;

    // 1) مسار الفلاش الأصلي (Capacitor)
    if (Capacitor.isNativePlatform()) {
      try {
        if (next) await Torch.enable();
        else await Torch.disable();
        setTorchEnabled(next);
        setTorchAvailable(true);
        return;
      } catch {
        // نجرب مسار الفيديو
      }
    }

    // 2) مسار الفيديو
    const track = getVideoTrack();
    if (track) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
        });
        setTorchEnabled(next);
        setTorchAvailable(true);
        return;
      } catch {
        // ignore
      }
    }

    setTorchAvailable(false);
    setTorchEnabled(false);
    showStatus("لا يدعم هذا الجهاز تشغيل الفلاش.");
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
        // ignore
      }
      if (mountedRef.current) {
        setProcessingImage(false);
        if (resumeCamera && generation === generationRef.current) {
          void startScanner(facingMode);
        }
      }
    }
  };

  const hasBottomPanel = Boolean(bottomPanel);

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
              aria-label={
                facingMode === "environment"
                  ? "تبديل إلى الكاميرا الأمامية"
                  : "تبديل إلى الكاميرا الخلفية"
              }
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
                torchEnabled
                  ? "border-gold bg-gold text-black"
                  : "border-gold/20 bg-black/65 text-gold hover:bg-gold/10"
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
            <div className="relative h-[132px] w-[250px] overflow-hidden">
              <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-[3px] border-t-[3px] border-gold" />
              <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-[3px] border-t-[3px] border-gold" />
              <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-[3px] border-r-[3px] border-gold" />
              <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-[3px] border-l-[3px] border-gold" />
              <div className="scanner-laser-line absolute inset-x-3 h-[2px] bg-gold/90 shadow-[0_0_14px_rgba(222,184,70,0.95)]" />
            </div>
            <p className="absolute bottom-3 text-center text-[11px] text-gold/70">
              وجّه الكاميرا نحو الباركود
            </p>
          </div>
        )}

        {statusMessage && (
          <p
            role="status"
            data-testid="status-scanner-feedback"
            className="absolute bottom-9 left-3 right-3 z-30 mx-auto w-fit max-w-[90%] rounded-full border border-gold/20 bg-black/75 px-3 py-1.5 text-center text-[11px] text-gold"
          >
            {statusMessage}
          </p>
        )}

        {(error ||
          processingImage ||
          (!scanning && !unknownBarcode && !error && !processingImage)) && (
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
        <label
          htmlFor="scanner-manual-code"
          className="mb-1.5 block text-[10px] text-muted-foreground"
        >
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
        #${SCANNER_ID} video {
          width: 100% !important;
          height: 100% !important;
          object-fit: cover;
          border-radius: 0 !important;
          transform: scale(1.05);
          transform-origin: center center;
        }
        #${SCANNER_ID} img { display: none !important; }
        #${SCANNER_ID} > div:last-child { display: none !important; }
        @keyframes royalScannerLaser {
          0% { top: 8%; opacity: 0.35; }
          50% { top: 90%; opacity: 1; }
          100% { top: 8%; opacity: 0.35; }
        }
        .scanner-laser-line {
          animation: royalScannerLaser 1.7s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
