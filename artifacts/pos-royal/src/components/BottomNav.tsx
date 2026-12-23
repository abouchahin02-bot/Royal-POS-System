import { useEffect, useRef, useState } from "react";
import {
  Package,
  BarChart3,
  Receipt,
  MoreHorizontal,
  ScanBarcode,
  Banknote,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";

export type ActiveView = "sales" | "products" | "reports" | "receipts" | "more";

interface BottomNavProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onOpenScanner?: () => void;
  onCloseScanner?: () => void;
  scannerOpen?: boolean;
}

type NavIcon = typeof Package;

const LEFT_ITEMS: { id: ActiveView; label: string; icon: NavIcon }[] = [
  { id: "products", label: "المواد", icon: Package },
  { id: "receipts", label: "الفواتير", icon: Receipt },
];

const RIGHT_ITEMS: { id: ActiveView; label: string; icon: NavIcon }[] = [
  { id: "reports", label: "التقارير", icon: BarChart3 },
  { id: "more", label: "المزيد", icon: MoreHorizontal },
];

export default function BottomNav({
  activeView,
  onNavigate,
  onOpenScanner,
  onCloseScanner,
  scannerOpen = false,
}: BottomNavProps) {
  const { total, itemCount } = useCart();
  const { settings } = useSettings();
  const [expanded, setExpanded] = useState(false);
  const prevScannerOpenRef = useRef(Boolean(scannerOpen));

  // إذا أُغلق الماسح من زر X أو من زر الانتقال إلى السلة → نعيد الدائرة لوضعها المطوي
  useEffect(() => {
    const prev = prevScannerOpenRef.current;
    const curr = Boolean(scannerOpen);
    if (prev && !curr && expanded) {
      setExpanded(false);
    }
    prevScannerOpenRef.current = curr;
  }, [scannerOpen, expanded]);

  const isOverScanner = Boolean(scannerOpen) && expanded;

  const handleCenterPress = () => {
    if (!expanded) {
      setExpanded(true);
      if (activeView !== "sales") onNavigate("sales");
      onOpenScanner?.();
    } else {
      setExpanded(false);
      onCloseScanner?.();
      onNavigate("sales");
    }
  };

  return (
    <nav
      className={`fixed left-0 right-0 transition-all duration-300 ${
        isOverScanner
          ? "z-[100] bg-transparent border-transparent pointer-events-none"
          : "z-50 glass-card-strong border-t border-gold/20"
      }`}
      style={{
        bottom: isOverScanner ? "150px" : "0px",
        paddingBottom: isOverScanner
          ? "0px"
          : "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <div className="relative flex items-center justify-around h-16 max-w-lg mx-auto px-2 overflow-visible">
        {LEFT_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 rounded-xl transition-all duration-200 ${
                isActive ? "text-gold" : "text-muted-foreground hover:text-ivory"
              } ${isOverScanner ? "opacity-0 pointer-events-none" : ""}`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="text-[10px] font-medium">{item.label}</span>
              {isActive && <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />}
            </button>
          );
        })}

        {/* ── Center Crystal Button / Expanded Pill ── */}
        <div
          className="relative flex flex-col items-center justify-center flex-1 z-30"
          style={{ marginTop: "-20px" }}
        >
          <button
            type="button"
            onClick={handleCenterPress}
            data-testid="button-open-scanner"
            aria-label={
              expanded
                ? "العودة إلى السلة"
                : activeView === "sales"
                  ? "فتح ماسح الباركود"
                  : "الانتقال إلى المبيعات والمسح"
            }
            className={`pointer-events-auto relative flex items-center justify-center overflow-hidden rounded-full border border-gold/60 backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
              expanded ? "px-4" : ""
            }`}
            style={{
              width: expanded ? "calc(66.6667vw + 56px)" : "56px",
              maxWidth: "calc(100vw - 16px)",
              height: "56px",
              background:
                "radial-gradient(circle at 30% 20%, rgba(255,255,255,0.5), rgba(212,175,55,0.26) 45%, rgba(18,17,14,0.92) 100%)",
              boxShadow: expanded
                ? "0 0 28px rgba(212,175,55,0.55), inset 0 1px 0 rgba(255,255,255,0.35)"
                : "0 0 20px rgba(212,175,55,0.42), inset 0 1px 0 rgba(255,255,255,0.35)",
            }}
          >
            {/* لمعة زجاجية علوية */}
            <span
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  "linear-gradient(135deg, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.02) 45%, rgba(212,175,55,0.18) 100%)",
              }}
            />

            {expanded ? (
              <div className="relative z-10 flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ScanBarcode size={17} className="shrink-0 text-gold" />
                  <span className="truncate text-[11px] font-bold text-ivory">
                    {itemCount > 0 ? `${itemCount} عنصر` : "لا عناصر"}
                  </span>
                </div>

                <span className="h-5 w-px shrink-0 bg-gold/35" />

                <div className="flex items-center gap-1.5 min-w-0">
                  <Banknote size={15} className="shrink-0 text-gold" />
                  <span className="numeric truncate text-xs font-extrabold text-gold">
                    {total.toFixed(2)} {settings.currency}
                  </span>
                </div>
              </div>
            ) : (
              <ScanBarcode
                size={24}
                strokeWidth={2}
                className="relative z-10 text-gold drop-shadow-[0_0_6px_rgba(212,175,55,0.6)]"
              />
            )}
          </button>

          <span
            className={`text-[10px] font-medium mt-1 transition-all duration-200 ${
              expanded
                ? "opacity-0"
                : activeView === "sales"
                  ? "text-gold"
                  : "text-muted-foreground"
            }`}
          >
            {activeView === "sales" ? "مسح" : "المبيعات"}
          </span>
        </div>

        {RIGHT_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 rounded-xl transition-all duration-200 ${
                isActive ? "text-gold" : "text-muted-foreground hover:text-ivory"
              } ${isOverScanner ? "opacity-0 pointer-events-none" : ""}`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="text-[10px] font-medium">{item.label}</span>
              {isActive && <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
