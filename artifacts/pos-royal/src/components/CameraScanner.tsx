import { useEffect, useRef, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { Torch } from "@capawesome/capacitor-torch";
import { CameraOff, Image, ScanBarcode, SwitchCamera, X, Zap } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  LuminanceSource,
  MultiFormatReader,
} from "@zxing/library";
import UnknownBarcodeDialog from "./UnknownBarcodeDialog";

export interface ScanFlyoutData {
  nonce: number;
  name: string;
  price: number;
  qty: number;
  total: number;
  isWeighted?: boolean;
}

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
  scanFlyout?: ScanFlyoutData | null;
  reserveBottomSpace?: boolean;
}

type FacingMode = "environment" | "user";
type DecodeSource = "camera" | "manual" | "image";
type ScannerStartAttempt = { scanner: Html5Qrcode; promise: Promise<unknown> };

const SCANNER_ID = "royal-pos-scanner";
const DUPLICATE_COOLDOWN_MS = 1500;

/* ===================== محرك القراءة بالتدوير (ZXing) ===================== */
class GrayLuminanceSource extends LuminanceSource {
  private readonly luminances: Uint8ClampedArray;

  constructor(luminances: Uint8ClampedArray, width: number, height: number) {
    super(width, height);
    this.luminances = luminances;
  }

  getRow(y: number, row?: Uint8ClampedArray): Uint8ClampedArray {
    const width = this.getWidth();
    if (!row || row.length < width) {
      row = new Uint8ClampedArray(width);
    }
    const offset = y * width;
    row.set(this.luminances.subarray(offset, offset + width));
    return row;
  }

  getMatrix(): Uint8ClampedArray {
    return this.luminances;
  }
}

let zxingReader: MultiFormatReader | null = null;
let zxingHints: Map<DecodeHintType, unknown> | null = null;

function getZxingHints(): Map<DecodeHintType, unknown> {
  if (!zxingHints) {
    zxingHints = new Map<DecodeHintType, unknown>();
    zxingHints.set(DecodeHintType.TRY_HARDER, true);
    zxingHints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
      BarcodeFormat.CODABAR,
    ]);
  }
  return zxingHints;
}

function getZxingReader(): MultiFormatReader {
  if (!zxingReader) zxingReader = new MultiFormatReader();
  return zxingReader;
}

let rotationCanvas: HTMLCanvasElement | null = null;
let rotationAngleIndex = 0;
const ROTATION_ANGLES = [90, 270, 45, 315, 0];

function decodeCanvasWithZxing(canvas: HTMLCanvasElement): string | null {
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    const { width, height } = canvas;
    if (width < 20 || height < 20) return null;

    const imageData = ctx.getImageData(0, 0, width, height);
    const src = imageData.data;
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < src.length; i += 4, j++) {
      gray[j] = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) | 0;
    }

    const source = new GrayLuminanceSource(gray, width, height);
    const bitmap = new BinaryBitmap(new HybridBinarizer(source));
    const reader = getZxingReader();
    const result = reader.decode(bitmap, getZxingHints());
    const text = result?.getText?.();
    return text ? text.trim() : null;
  } catch {
    return null;
  }
}

function tryRotatedFrameDecode(video: HTMLVideoElement): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const cropW = Math.round(vw * 0.66);
  const cropH = Math.round(vh * 0.66);
  const sx = Math.round((vw - cropW) / 2);
  const sy = Math.round((vh - cropH) / 2);

  const maxSide = 380;
  const scale = Math.min(1, maxSide / Math.max(cropW, cropH));
  const baseW = Math.max(1, Math.round(cropW * scale));
  const baseH = Math.max(1, Math.round(cropH * scale));

  const deg = ROTATION_ANGLES[rotationAngleIndex % ROTATION_ANGLES.length];
  rotationAngleIndex++;

  const rad = (deg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const outW = Math.max(1, Math.ceil(baseW * cos + baseH * sin));
  const outH = Math.max(1, Math.ceil(baseW * sin + baseH * cos));

  if (!rotationCanvas) rotationCanvas = document.createElement("canvas");
  rotationCanvas.width = outW;
  rotationCanvas.height = outH;
  const ctx = rotationCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(video, sx, sy, cropW, cropH, -baseW / 2, -baseH / 2, baseW, baseH);
  ctx.restore();

  return decodeCanvasWithZxing(rotationCanvas);
}
/* ======================================================================== */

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
  scanFlyout,
  reserveBottomSpace = false,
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
  const [flashNonce, setFlashNonce] = useState(0);

  const detectedRef = useRef(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerStartRef = useRef<ScannerStartAttempt | null>(null);
  const stopPromiseRef = useRef<Promise<void> | null>(null);
  const generationRef = useRef(0);
  const startRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const lastAcceptedAtRef = useRef(new Map<string, number>());
  const messageTimeoutRef = useRef<number | null>(null);
  const focusRetryTimersRef = useRef<number[]>([]);
  const rotationTimerRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const unknownBarcodeRef = useRef<string | null>(null);
  const processingImageRef = useRef(false);
  unknownBarcodeRef.current = unknownBarcode;
  processingImageRef.current = processingImage;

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

  useEffect(() => {
    if (scanFlyout?.nonce) {
      setFlashNonce(scanFlyout.nonce);
    }
  }, [scanFlyout?.nonce]);

  const clearFocusRetryTimers = () => {
    for (const timer of focusRetryTimersRef.current) {
      window.clearTimeout(timer);
    }
    focusRetryTimersRef.current = [];
  };

  const stopRotationFallback = () => {
    if (rotationTimerRef.current !== null) {
      window.clearInterval(rotationTimerRef.current);
      rotationTimerRef.current = null;
    }
  };

  const showStatus = (message: string) => {
    setStatusMessage(message);
    if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
    messageTimeoutRef.current = window.setTimeout(() => {
      messageTimeoutRef.current = null;
      setStatusMessage("");
    }, 1800);
  };

  const disableNativeTorchSilently = () => {
    if (Capacitor.isNativePlatform()) {
      void Torch.disable().catch(() => {});
    }
  };

  const disposeScanner = async (scanner: Html5Qrcode) => {
    try {
      await scanner.stop();
    } catch {
      // ignore
    }
    try {
      scanner.clear();
    } catch {
      // ignore
    }
  };

  const stopScanner = async () => {
    generationRef.current += 1;
    clearFocusRetryTimers();
    stopRotationFallback();
    if (mountedRef.current) {
      setScanning(false);
      setTorchEnabled(false);
    }
    disableNativeTorchSilently();
    if (stopPromiseRef.current) {
      await stopPromiseRef.current;
      return;
    }
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;

    const startAttempt = scannerStartRef.current;
    const stopping = (async () => {
      if (startAttempt?.scanner === scanner) {
        try {
          await startAttempt.promise;
        } catch {
          // ignore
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

  const handleDecodedCode = (
    code: string,
    source: DecodeSource,
  ): "accepted" | "unknown" | "duplicate" => {
    const normalizedCode = code.trim();
    if (!normalizedCode) return "duplicate";
    if (!continuous && detectedRef.current) return "duplicate";

    const known = callbacksRef.current.isBarcodeKnown?.(normalizedCode);
    if (known === false) {
      detectedRef.current = true;
      callbacksRef.current.onPlayFeedbackSound?.("new");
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
        // ignore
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

  const startRotationFallback = (generation: number) => {
    stopRotationFallback();
    let busy = false;
    rotationTimerRef.current = window.setInterval(() => {
      if (busy) return;
      if (!mountedRef.current || generation !== generationRef.current) return;
      if (unknownBarcodeRef.current || processingImageRef.current) return;

      const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
      if (!video || video.readyState < 2 || !video.videoWidth || video.paused) return;

      busy = true;
      try {
        const code = tryRotatedFrameDecode(video);
        if (
          code &&
          mountedRef.current &&
          generation === generationRef.current &&
          !unknownBarcodeRef.current
        ) {
          handleDecodedCode(code, "camera");
        }
      } finally {
        busy = false;
      }
    }, 360);
  };

  const configureVideoTrack = async (video: HTMLVideoElement | null, generation: number) => {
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

    const nativeTorchSupported =
      Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Torch");
    setTorchAvailable(Boolean(capabilities?.torch) || nativeTorchSupported);

    const applyAutoFocusAndZoom = async () => {
      if (!mountedRef.current || generation !== generationRef.current) return;

      try {
        await track.applyConstraints({
          advanced: [
            { focusMode: "continuous" } as unknown as MediaTrackConstraintSet,
          ],
        });
      } catch {
        try {
          await track.applyConstraints({
            focusMode: "continuous",
          } as unknown as MediaTrackConstraints);
        } catch {
          // ignore
        }
      }

      try {
        const zoomCaps = capabilities?.zoom;
        if (
          zoomCaps &&
          typeof zoomCaps.min === "number" &&
          typeof zoomCaps.max === "number" &&
          zoomCaps.max > zoomCaps.min
        ) {
          const minZoom = Math.max(1, zoomCaps.min);
          const autoZoom = Math.min(zoomCaps.max, Math.max(minZoom, 1.5));
          await track.applyConstraints({
            advanced: [{ zoom: autoZoom } as unknown as MediaTrackConstraintSet],
          });
        }
      } catch {
        // ignore
      }
    };

    await applyAutoFocusAndZoom();

    const retry1 = window.setTimeout(() => void applyAutoFocusAndZoom(), 350);
    const retry2 = window.setTimeout(() => void applyAutoFocusAndZoom(), 900);
    focusRetryTimersRef.current.push(retry1, retry2);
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

    const scanner = new Html5Qrcode(SCANNER_ID, {
      verbose: false,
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
          disableFlip: false,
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
        return;
      }
      setScanning(true);
      const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
      await configureVideoTrack(video, generation);
      startRotationFallback(generation);
    } catch (cause: unknown) {
      if (scannerRef.current === scanner) scannerRef.current = null;
      if (!mountedRef.current || generation !== generationRef.current) return;
      await disposeScanner(scanner);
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
    } finally {
      if (scannerStartRef.current === startAttempt) scannerStartRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const startupTimer = window.setTimeout(() => {
      void startScanner("environment");
    }, 0);
    return () => {
      window.clearTimeout(startupTimer);
      mountedRef.current = false;
      startRequestRef.current += 1;
      clearFocusRetryTimers();
      stopRotationFallback();
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      disableNativeTorchSilently();
      void stopScanner();
    };
  }, []);

  const handleClose = async () => {
    startRequestRef.current += 1;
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

    if (Capacitor.isNativePlatform()) {
      try {
        if (next) await Torch.enable();
        else await Torch.disable();
        setTorchEnabled(next);
        setTorchAvailable(true);
        return;
      } catch {
        // fallback below
      }
    }

    const scanner = scannerRef.current;
    if (!scanner || !scanning) {
      showStatus("الفلاش غير متاح في هذه الكاميرا.");
      return;
    }

    const video = document.querySelector<HTMLVideoElement>(`#${SCANNER_ID} video`);
    const track = (video?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    if (track) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
        });
        setTorchEnabled(next);
        setTorchAvailable(true);
        return;
      } catch {
        // fallback below
      }
    }

    try {
      await scanner.applyVideoConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchEnabled(next);
    } catch {
      setTorchAvailable(false);
      setTorchEnabled(false);
      showStatus("لا يدعم هذا الجهاز تشغيل الفلاش.");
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
        if (resumeCamera && generation === generationRef.current) void startScanner(facingMode);
      }
    }
  };

  const hasBottomPanel = Boolean(bottomPanel);

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-black"
      style={{
        direction: "rtl",
        paddingBottom: reserveBottomSpace
          ? "calc(env(safe-area-inset-bottom, 0px) + 76px)"
          : "env(safe-area-inset-bottom, 0px)",
      }}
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
        className="relative min-h-0 flex-1 shrink-0 overflow-visible bg-black"
        style={hasBottomPanel ? { height: "28%", flex: "none" } : undefined}
        aria-label="منطقة الكاميرا"
        data-testid="region-scanner-camera"
      >
        <div className="relative h-full w-full overflow-hidden bg-black">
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
                وجّه الكاميرا نحو الباركود (أفقي أو مائل)
              </p>
            </div>
          )}

          {flashNonce > 0 && (
            <div
              key={flashNonce}
              className="scanner-flash-overlay pointer-events-none absolute inset-0 z-20 bg-gold/30"
            />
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
        </div>

        {scanFlyout && (
          <div
            key={scanFlyout.nonce}
            className="scanner-flyout-card pointer-events-none absolute bottom-2 left-1/2 z-40 w-[236px] -translate-x-1/2 rounded-xl border border-gold/50 bg-[#17150f]/95 px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.7)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-bold text-ivory">
                {scanFlyout.name}
              </span>
              <span className="shrink-0 rounded-full border border-gold/40 bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold tabular-nums">
                {scanFlyout.isWeighted ? `${scanFlyout.qty} كغ` : `x${scanFlyout.qty}`}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-gold/85 tabular-nums">
              <span>{scanFlyout.price.toFixed(2)} DA</span>
              <span className="font-bold text-gold">{scanFlyout.total.toFixed(2)} DA</span>
            </div>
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
        @keyframes scannerFlash {
          0% { opacity: 0.85; }
          100% { opacity: 0; }
        }
        .scanner-flash-overlay {
          animation: scannerFlash 0.32s ease-out forwards;
        }
        @keyframes scannerCardEmerge {
          0% {
            opacity: 0;
            transform: translate(-50%, -38px) scale(0.55);
            filter: brightness(1.7);
          }
          28% {
            opacity: 1;
            transform: translate(-50%, 6px) scale(1.05);
            filter: brightness(1.35);
          }
          65% {
            opacity: 1;
            transform: translate(-50%, 86px) scale(0.96);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, 168px) scale(0.8);
          }
        }
        .scanner-flyout-card {
          animation: scannerCardEmerge 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>
    </div>
  );
}
