import { useEffect, useRef, useState } from "react";
import { X, ScanBarcode, CameraOff } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";

interface CameraScannerProps {
  onDetected: (barcode: string) => void;
  onClose: () => void;
  label?: string;
}

const SCANNER_ID = "royal-pos-scanner";

export default function CameraScanner({ onDetected, onClose, label }: CameraScannerProps) {
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const detectedRef = useRef(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const startScanner = async () => {
    setError(null);
    setScanning(false);
    detectedRef.current = false;

    try {
      // stop any existing scanner
      if (scannerRef.current) {
        try { await scannerRef.current.stop(); } catch {}
        scannerRef.current.clear();
        scannerRef.current = null;
      }

      const scanner = new Html5Qrcode(SCANNER_ID, { verbose: false });
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        { fps: 15, qrbox: { width: 240, height: 140 } },
        (decodedText) => {
          if (detectedRef.current) return;
          detectedRef.current = true;
          setLastCode(decodedText);
          setTimeout(() => {
            onDetected(decodedText);
          }, 400);
        },
        () => { /* ignore per-frame failures */ }
      );

      setScanning(true);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("allowed")) {
        setError("يرجى السماح بالوصول إلى الكاميرا في إعدادات المتصفح");
      } else if (msg.toLowerCase().includes("device")) {
        setError("لا توجد كاميرا متاحة على هذا الجهاز");
      } else {
        setError("تعذّر تشغيل الكاميرا — تأكد من الإذن");
      }
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try { await scannerRef.current.stop(); } catch {}
      scannerRef.current.clear();
      scannerRef.current = null;
    }
  };

  useEffect(() => {
    startScanner();
    return () => { stopScanner(); };
  }, []);

  const handleClose = async () => {
    await stopScanner();
    onClose();
  };

  const handleManualSubmit = (code: string) => {
    if (!code.trim()) return;
    stopScanner();
    onDetected(code.trim());
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col"
      style={{ background: "#000", direction: "rtl" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 glass-card-strong border-b border-gold/20 shrink-0">
        <div className="flex items-center gap-2">
          <ScanBarcode size={18} className="text-gold" />
          <span className="text-sm font-semibold text-ivory">{label || "مسح الباركود"}</span>
        </div>
        <button onClick={handleClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
          <X size={20} />
        </button>
      </div>

      {/* Scanner viewport */}
      <div className="flex-1 relative overflow-hidden flex items-center justify-center bg-black">
        {/* html5-qrcode renders video inside this div */}
        <div
          id={SCANNER_ID}
          className="w-full"
          style={{ maxWidth: 480 }}
        />

        {/* Scan-frame overlay on top */}
        {scanning && !lastCode && (
          <div
            className="absolute inset-0 pointer-events-none flex items-center justify-center"
            style={{ zIndex: 10 }}
          >
            <div className="relative" style={{ width: 260, height: 160 }}>
              <span className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-gold rounded-tr-lg" />
              <span className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-gold rounded-tl-lg" />
              <span className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-gold rounded-br-lg" />
              <span className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-gold rounded-bl-lg" />
              <div
                className="absolute left-2 right-2 h-0.5 bg-gold/80"
                style={{ animation: "scanLine 2s ease-in-out infinite", top: "50%" }}
              />
            </div>
            <p className="absolute bottom-6 text-xs text-gold/70 text-center w-full px-8">
              وجّه الكاميرا نحو الباركود ليُقرأ تلقائياً
            </p>
          </div>
        )}

        {/* Success flash */}
        {lastCode && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 z-20">
            <div className="w-16 h-16 rounded-full gold-gradient flex items-center justify-center mb-3 shadow-[0_0_32px_rgba(212,175,55,0.5)]">
              <ScanBarcode size={28} className="text-black" />
            </div>
            <p className="text-base font-bold text-gold mb-1">تم المسح!</p>
            <p className="text-sm numeric text-ivory px-4 text-center" dir="ltr">{lastCode}</p>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 gap-5 px-8 text-center z-20">
            <CameraOff size={44} className="text-red-400" />
            <p className="text-sm text-red-300 leading-relaxed">{error}</p>
            <button
              onClick={startScanner}
              className="px-5 py-2.5 rounded-xl gold-gradient text-black text-sm font-bold"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Loading */}
        {!scanning && !error && !lastCode && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-20">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-gold border-t-transparent animate-spin" />
              <p className="text-xs text-gold/70">جارٍ تشغيل الكاميرا...</p>
            </div>
          </div>
        )}
      </div>

      {/* Manual fallback */}
      <div className="glass-card-strong border-t border-gold/20 px-4 py-3 shrink-0">
        <p className="text-[10px] text-muted-foreground mb-2">أو أدخل الباركود يدوياً:</p>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleManualSubmit(manualCode); }}
            placeholder="اكتب الباركود..."
            className="flex-1 bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
            dir="ltr"
          />
          <button
            onClick={() => handleManualSubmit(manualCode)}
            disabled={!manualCode.trim()}
            className="px-4 py-2 rounded-lg gold-gradient text-black text-sm font-bold disabled:opacity-40"
          >
            تأكيد
          </button>
        </div>
      </div>

      <style>{`
        #${SCANNER_ID} video { border-radius: 0 !important; }
        #${SCANNER_ID} img { display: none !important; }
        #${SCANNER_ID} > div:last-child { display: none !important; }
        @keyframes scanLine {
          0%, 100% { transform: translateY(-55px); opacity: 0.3; }
          50% { transform: translateY(55px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
