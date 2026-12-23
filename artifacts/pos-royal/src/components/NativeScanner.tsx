import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Zap } from "lucide-react";
import { BarcodeScanner, BarcodeFormat, LensFacing } from "@capacitor-mlkit/barcode-scanning";
import UnknownBarcodeDialog from "./UnknownBarcodeDialog";

interface Props {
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

const ZOOM_KEY = "royal-pos-scanner-zoom";
const ACTIVE_CLASS = "native-scanning";
// لضمان عدم تداخل تشغيل الكاميرا وإيقافها
let queue: Promise<unknown> = Promise.resolve();

export default function NativeScanner(props: Props) {
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [unknown, setUnknown] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  const [range, setRange] = useState<{ min: number; max: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [manual, setManual] = useState("");
  const propsRef = useRef(props);
  propsRef.current = props;
  const lastRef = useRef(new Map<string, number>());
  const doneRef = useRef(false);

  const accept = (raw: string) => {
    const code = raw.trim();
    const p = propsRef.current;
    if (!code || doneRef.current) return;
    if (p.isBarcodeKnown?.(code) === false) {
      doneRef.current = true;
      p.onPreview?.(code);
      setUnknown(code);
      setPaused(true);
      return;
    }
    const now = Date.now();
    if (now - (lastRef.current.get(code) ?? 0) < 1500) return;
    lastRef.current.set(code, now);
    if (!p.continuous) doneRef.current = true;
    navigator.vibrate?.(35);
    p.onPreview?.(code);
    p.onDetected(code);
  };
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  const applyZoom = (value: number) => {
    setZoom(value);
    try {
      localStorage.setItem(ZOOM_KEY, String(value));
    } catch {}
    BarcodeScanner.setZoomRatio({ zoomRatio: value }).catch(() => {});
  };

  useEffect(() => {
    if (paused) return;
    let cancelled = false;
    queue = queue.then(async () => {
      if (cancelled) return;
      try {
        const { camera } = await BarcodeScanner.requestPermissions();
        if (camera !== "granted" && camera !== "limited") {
          setError("اسمح للتطبيق باستعمال الكاميرا من إعدادات الهاتف.");
          return;
        }
        await BarcodeScanner.addListener("barcodesScanned", (event) => {
          if (!cancelled) event.barcodes.forEach((b) => acceptRef.current(b.rawValue));
        });
        document.body.classList.add(ACTIVE_CLASS);
        await BarcodeScanner.startScan({
          lensFacing: LensFacing.Back,
          formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE, BarcodeFormat.Code128],
        });
        setReady(true);
        const min = (await BarcodeScanner.getMinZoomRatio()).zoomRatio;
        const max = (await BarcodeScanner.getMaxZoomRatio()).zoomRatio;
        setRange({ min, max });
        let saved = 1;
        try {
          saved = Number(localStorage.getItem(ZOOM_KEY)) || 1;
        } catch {}
        applyZoom(Math.min(max, Math.max(min, saved)));
      } catch (e) {
        setError(e instanceof Error ? e.message : "تعذّر تشغيل الكاميرا.");
      }
    });
    return () => {
      cancelled = true;
      document.body.classList.remove(ACTIVE_CLASS);
      setReady(false);
      setTorch(false);
      queue = queue.then(async () => {
        await BarcodeScanner.removeAllListeners().catch(() => {});
        await BarcodeScanner.stopScan().catch(() => {});
      });
    };
  }, [paused]);

  const toggleTorch = async () => {
    try {
      if (torch) await BarcodeScanner.disableTorch();
      else await BarcodeScanner.enableTorch();
      setTorch(!torch);
    } catch {
      setError("تعذّر تشغيل الفلاش.");
    }
  };

  return (
    <div className="native-scanner fixed inset-0 z-[90] flex flex-col" dir="rtl">
      <div className="flex flex-col overflow-hidden bg-[#0b0b09]" style={{ height: "36%" }}>
        <header className="flex shrink-0 items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold text-ivory">{props.label || "مسح الباركود"}</span>
          <button type="button" onClick={props.onClose} aria-label="إغلاق الماسح" className="p-2 text-ivory">
            <X size={20} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{props.bottomPanel}</div>
      </div>

      <section className={`relative shrink-0 ${ready ? "bg-transparent" : "bg-black"}`} style={{ height: "28%" }}>
        <div className="pointer-events-none absolute inset-x-10 inset-y-10 rounded-xl border-2 border-gold" />
        {error && <p className="absolute inset-x-4 top-1/2 text-center text-sm text-rose-300">{error}</p>}
        <button
          type="button"
          onClick={() => void toggleTorch()}
          disabled={!ready}
          aria-label="الفلاش"
          className={`absolute right-3 top-2 rounded-xl p-2.5 ${torch ? "bg-gold text-black" : "bg-black/65 text-gold"}`}
        >
          <Zap size={18} />
        </button>
        {ready && range && (
          <div className="absolute inset-x-3 bottom-1 flex items-center gap-2 rounded-xl bg-black/65 px-2 py-1" dir="ltr">
            {[1, 2, 3, 5]
              .filter((v) => v >= range.min && v <= range.max)
              .map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => applyZoom(v)}
                  className={`h-8 w-8 shrink-0 rounded-full text-[11px] font-bold ${
                    Math.abs(zoom - v) < 0.05 ? "bg-gold text-black" : "bg-white/10 text-gold"
                  }`}
                >
                  {v}x
                </button>
              ))}
            <input
              type="range"
              aria-label="التقريب"
              min={range.min}
              max={Math.min(range.max, 10)}
              step={0.1}
              value={zoom}
              onChange={(e) => applyZoom(Number(e.target.value))}
              className="min-w-0 flex-1"
            />
          </div>
        )}
      </section>

      <div className="flex min-h-0 flex-1 flex-col justify-end gap-2 bg-[#090907] p-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            doneRef.current = false;
            accept(manual);
            setManual("");
          }}
        >
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="أدخل الباركود يدوياً..."
            className="min-w-0 flex-1 rounded-xl border border-gold/20 bg-white/5 px-3 py-2.5 text-sm text-ivory"
          />
          <button type="submit" className="rounded-xl bg-gold px-4 text-sm font-bold text-black">
            إضافة
          </button>
        </form>
        {props.bottomAction}
      </div>

      {unknown && (
        <UnknownBarcodeDialog
          barcode={unknown}
          onAddProduct={() => {
            setUnknown(null);
            props.onAddUnknownBarcode?.(unknown);
          }}
          onRescan={() => {
            props.onPreview?.("");
            setUnknown(null);
            doneRef.current = false;
            setPaused(false);
          }}
        />
      )}

      <style>{`
        html:has(body.${ACTIVE_CLASS}), body.${ACTIVE_CLASS} { background: transparent !important; }
        body.${ACTIVE_CLASS} { visibility: hidden; }
        body.${ACTIVE_CLASS} .native-scanner { visibility: visible; }
      `}</style>
    </div>
  );
}
