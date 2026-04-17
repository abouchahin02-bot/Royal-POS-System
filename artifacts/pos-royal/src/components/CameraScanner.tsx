import { useEffect, useRef, useState, useCallback } from "react";
import { X, ScanBarcode, ZapOff, CameraOff } from "lucide-react";
import { BrowserMultiFormatReader, NotFoundException } from "@zxing/library";

interface CameraScannerProps {
  onDetected: (barcode: string) => void;
  onClose: () => void;
  label?: string;
}

export default function CameraScanner({ onDetected, onClose, label }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const detectedRef = useRef(false);

  const startScanner = useCallback(async () => {
    try {
      setError(null);
      setScanning(false);

      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;

      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      if (devices.length === 0) {
        setError("لا توجد كاميرا متاحة");
        return;
      }

      // prefer back camera
      const backCamera = devices.find((d) =>
        /back|rear|environment/i.test(d.label)
      ) || devices[devices.length - 1];

      setScanning(true);

      await reader.decodeFromVideoDevice(
        backCamera.deviceId,
        videoRef.current!,
        (result, err) => {
          if (result && !detectedRef.current) {
            detectedRef.current = true;
            const code = result.getText();
            setLastCode(code);
            // brief flash then close
            setTimeout(() => {
              onDetected(code);
            }, 300);
          }
          if (err && !(err instanceof NotFoundException)) {
            // non-critical error, keep scanning
          }
        }
      );
    } catch (e: unknown) {
      if (e instanceof Error) {
        if (e.name === "NotAllowedError") {
          setError("يرجى السماح بالوصول إلى الكاميرا");
        } else {
          setError("تعذّر تشغيل الكاميرا");
        }
      }
      setScanning(false);
    }
  }, [onDetected]);

  useEffect(() => {
    startScanner();
    return () => {
      readerRef.current?.reset();
    };
  }, [startScanner]);

  return (
    <div className="fixed inset-0 z-[90] flex flex-col animate-fade-in" style={{ background: "#000" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 glass-card-strong border-b border-gold/20">
        <div className="flex items-center gap-2">
          <ScanBarcode size={18} className="text-gold" />
          <span className="text-sm font-semibold text-ivory">
            {label || "مسح الباركود"}
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
        >
          <X size={20} />
        </button>
      </div>

      {/* Video */}
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          muted
          playsInline
          autoPlay
        />

        {/* Scan Frame Overlay */}
        {scanning && !lastCode && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="relative w-64 h-48">
              {/* corners */}
              <span className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-gold rounded-tr-lg" />
              <span className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-gold rounded-tl-lg" />
              <span className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-gold rounded-br-lg" />
              <span className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-gold rounded-bl-lg" />
              {/* Scan line */}
              <div
                className="absolute left-2 right-2 h-0.5 bg-gold/70"
                style={{ animation: "scanLine 2s ease-in-out infinite", top: "50%" }}
              />
            </div>
            <p
              className="absolute bottom-24 text-xs text-gold/80 text-center px-8"
              dir="rtl"
            >
              وجّه الكاميرا نحو الباركود
            </p>
          </div>
        )}

        {/* Success flash */}
        {lastCode && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 animate-fade-in">
            <div className="w-16 h-16 rounded-full gold-gradient flex items-center justify-center mb-3 shadow-[0_0_32px_rgba(212,175,55,0.5)]">
              <ScanBarcode size={28} className="text-black" />
            </div>
            <p className="text-base font-bold text-gold mb-1">تم المسح!</p>
            <p className="text-sm numeric text-ivory" dir="ltr">{lastCode}</p>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 gap-4 px-8 text-center">
            <CameraOff size={40} className="text-red-400" />
            <p className="text-sm text-red-300">{error}</p>
            <button
              onClick={() => { detectedRef.current = false; startScanner(); }}
              className="px-4 py-2 rounded-xl gold-gradient text-black text-sm font-bold"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Loading */}
        {!scanning && !error && !lastCode && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-full border-2 border-gold border-t-transparent animate-spin" />
              <p className="text-xs text-gold/70">جارٍ تشغيل الكاميرا...</p>
            </div>
          </div>
        )}
      </div>

      {/* Manual fallback */}
      <div className="glass-card-strong border-t border-gold/20 px-4 py-3" dir="rtl">
        <p className="text-[10px] text-muted-foreground mb-2">أو أدخل الباركود يدوياً:</p>
        <ManualInput onSubmit={(code) => { detectedRef.current = true; onDetected(code); }} />
      </div>

      <style>{`
        @keyframes scanLine {
          0%, 100% { transform: translateY(-60px); opacity: 0.4; }
          50% { transform: translateY(60px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function ManualInput({ onSubmit }: { onSubmit: (code: string) => void }) {
  const [val, setVal] = useState("");
  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && val.trim()) onSubmit(val.trim()); }}
        placeholder="أدخل الباركود..."
        className="flex-1 bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
        dir="ltr"
      />
      <button
        onClick={() => { if (val.trim()) onSubmit(val.trim()); }}
        disabled={!val.trim()}
        className="px-3 py-2 rounded-lg gold-gradient text-black text-xs font-bold disabled:opacity-40"
      >
        تأكيد
      </button>
    </div>
  );
}
