import { useEffect, useRef, useState } from "react";
import { X, ScanBarcode, CameraOff } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import UnknownBarcodeDialog from "./UnknownBarcodeDialog";

interface CameraScannerProps {
  onDetected: (barcode: string) => void;
  onClose: () => void;
  label?: string;
  /** Optional React content rendered in the bottom panel (sales product preview etc.) */
  bottomPanel?: React.ReactNode;
  /** Called each time a code is decoded — use to drive bottomPanel state */
  onPreview?: (barcode: string) => void;
  /** Optional local catalog lookup. When false, the camera pauses for confirmation. */
  isBarcodeKnown?: (barcode: string) => boolean;
  /** Called after the user confirms that an unknown barcode should be added. */
  onAddUnknownBarcode?: (barcode: string) => void;
}

const SCANNER_ID = "royal-pos-scanner";

export default function CameraScanner({
  onDetected,
  onClose,
  label,
  bottomPanel,
  onPreview,
  isBarcodeKnown,
  onAddUnknownBarcode,
}: CameraScannerProps) {
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const detectedRef = useRef(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const detectionTimeoutRef = useRef<number | null>(null);
  const stopPromiseRef = useRef<Promise<void> | null>(null);
  const callbacksRef = useRef({ onDetected, onPreview, isBarcodeKnown, onAddUnknownBarcode });
  callbacksRef.current = { onDetected, onPreview, isBarcodeKnown, onAddUnknownBarcode };

  const stopScanner = async () => {
    if (detectionTimeoutRef.current !== null) {
      window.clearTimeout(detectionTimeoutRef.current);
      detectionTimeoutRef.current = null;
    }
    if (stopPromiseRef.current) {
      await stopPromiseRef.current;
      return;
    }
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      const stopping = (async () => {
        try { await scanner.stop(); } catch {}
        try { scanner.clear(); } catch {}
      })();
      stopPromiseRef.current = stopping;
      try {
        await stopping;
      } finally {
        if (stopPromiseRef.current === stopping) stopPromiseRef.current = null;
      }
    }
  };

  const handleDecodedCode = (code: string, delayMs = 900) => {
    const normalizedCode = code.trim();
    if (!normalizedCode || detectedRef.current) return;

    detectedRef.current = true;
    setLastCode(normalizedCode);
    callbacksRef.current.onPreview?.(normalizedCode);

    if (callbacksRef.current.isBarcodeKnown?.(normalizedCode) === false) {
      setUnknownBarcode(normalizedCode);
      setScanning(false);
      void stopScanner();
      return;
    }

    if (delayMs === 0) {
      callbacksRef.current.onDetected(normalizedCode);
      return;
    }
    detectionTimeoutRef.current = window.setTimeout(() => {
      detectionTimeoutRef.current = null;
      callbacksRef.current.onDetected(normalizedCode);
    }, delayMs);
  };

  const startScanner = async () => {
    setError(null);
    setScanning(false);
    setLastCode(null);
    setUnknownBarcode(null);
    detectedRef.current = false;

    try {
      await stopScanner();

      const scanner = new Html5Qrcode(SCANNER_ID, { verbose: false });
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        { fps: 15, qrbox: { width: 220, height: 120 } },
        (code) => handleDecodedCode(code),
        () => {}
      );
      if (!detectedRef.current) setScanning(true);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message.toLowerCase() : "";
      if (msg.includes("permission") || msg.includes("allowed") || msg.includes("denied")) {
        setError("يرجى السماح بالوصول إلى الكاميرا في إعدادات المتصفح");
      } else if (msg.includes("device") || msg.includes("found")) {
        setError("لا توجد كاميرا متاحة على هذا الجهاز");
      } else {
        setError("تعذّر تشغيل الكاميرا — تأكد من إذن الوصول");
      }
    }
  };

  useEffect(() => {
    startScanner();
    return () => { stopScanner(); };
  }, []);

  const handleClose = async () => { await stopScanner(); onClose(); };

  const handleManual = () => {
    if (!manualCode.trim()) return;
    handleDecodedCode(manualCode, 0);
  };

  const hasBottomPanel = !!bottomPanel;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col"
      style={{ background: "#000", direction: "rtl" }}
    >
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-4 py-3 glass-card-strong border-b border-gold/20 shrink-0">
        <div className="flex items-center gap-2">
          <ScanBarcode size={18} className="text-gold" />
          <span className="text-sm font-semibold text-ivory">{label || "مسح الباركود"}</span>
        </div>
        <button onClick={handleClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
          <X size={20} />
        </button>
      </div>

      {/* ── Camera — top half ── */}
      <div
        className="relative overflow-hidden bg-black shrink-0"
        style={{ height: hasBottomPanel ? "52%" : "100%", flex: hasBottomPanel ? "none" : "1" }}
      >
        <div id={SCANNER_ID} className="w-full h-full" />

        {/* Scan frame */}
        {scanning && !lastCode && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            <div className="relative" style={{ width: 240, height: 130 }}>
              <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-gold rounded-tr-lg" />
              <span className="absolute top-0 left-0  w-7 h-7 border-t-[3px] border-l-[3px] border-gold rounded-tl-lg" />
              <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-gold rounded-br-lg" />
              <span className="absolute bottom-0 left-0  w-7 h-7 border-b-[3px] border-l-[3px] border-gold rounded-bl-lg" />
              <div
                className="absolute left-2 right-2 h-0.5 bg-gold/90"
                style={{ animation: "scanLine 2s ease-in-out infinite", top: "50%" }}
              />
            </div>
            <p className="absolute bottom-3 text-[11px] text-gold/60 text-center w-full">
              وجّه الكاميرا نحو الباركود
            </p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 gap-4 px-8 text-center z-20">
            <CameraOff size={40} className="text-red-400" />
            <p className="text-sm text-red-300 leading-relaxed">{error}</p>
            <button onClick={startScanner} className="px-5 py-2.5 rounded-xl gold-gradient text-black text-sm font-bold">
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Loading */}
        {!scanning && !error && !unknownBarcode && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-20">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-gold border-t-transparent animate-spin" />
              <p className="text-xs text-gold/70">جارٍ تشغيل الكاميرا...</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Bottom panel — product preview OR manual fallback ── */}
      {hasBottomPanel ? (
        <div className="flex-1 overflow-y-auto glass-card-strong border-t border-gold/30">
          {bottomPanel}
        </div>
      ) : (
        /* fallback manual input when no panel */
        <div className="glass-card-strong border-t border-gold/20 px-4 py-3 shrink-0">
          <p className="text-[10px] text-muted-foreground mb-2">أو أدخل الباركود يدوياً:</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleManual(); }}
              placeholder="اكتب الباركود..."
              className="flex-1 bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
              dir="ltr"
            />
            <button onClick={handleManual} disabled={!manualCode.trim()} className="px-4 py-2 rounded-lg gold-gradient text-black text-sm font-bold disabled:opacity-40">
              تأكيد
            </button>
          </div>
        </div>
      )}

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
            void startScanner();
          }}
        />
      )}

      <style>{`
        #${SCANNER_ID} { width: 100% !important; height: 100% !important; }
        #${SCANNER_ID} video { width: 100% !important; height: 100% !important; object-fit: cover; border-radius: 0 !important; }
        #${SCANNER_ID} img { display: none !important; }
        #${SCANNER_ID} > div:last-child { display: none !important; }
        @keyframes scanLine {
          0%, 100% { transform: translateY(-50px); opacity: 0.3; }
          50%       { transform: translateY(50px);  opacity: 1;   }
        }
      `}</style>
    </div>
  );
}
