import { useEffect, useState } from "react";
import {
  Package,
  BarChart3,
  Receipt,
  MoreHorizontal,
  ScanBarcode,
  Banknote,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import {
  getScanStats,
  invokeScanCommit,
  subscribeScanStats,
  type ScanSessionStats,
} from "../services/scanSessionBridge";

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
  const { settings } = useSettings();
  const [stats, setStats] = useState<ScanSessionStats>(() => getScanStats());

  useEffect(() => {
    return subscribeScanStats((next) => setStats(next));
  }, []);

  const handleCenterPress = () => {
    if (!scannerOpen) {
      onOpenScanner?.();
    } else {
      invokeScanCommit();
      onCloseScanner?.();
      onNavigate("sales");
    }
  };

  const countLabel = stats.count > 0 ? `${stats.count} عنصر` : "لا عناصر";

  return (
    <nav
      className={`fixed inset-x-0 transition-colors duration-200 ${
        scannerOpen
          ? "z-[100] bg-transparent border-transparent pointer-events-none"
          : "z-50 bottom-0 glass-card-strong border-t border-gold/20"
      }`}
      style={{
        bottom: 0,
        paddingBottom: scannerOpen
          ? "calc(env(safe-area-inset-bottom, 0px) + 8px)"
          : "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <div className="relative flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {LEFT_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 rounded-xl transition-all duration-200 ${
                isActive ? "text-gold" : "text-muted-foreground hover:text-ivory"
              } ${scannerOpen ? "opacity-0 pointer-events-none" : ""}`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="text-[10px] font-medium">{item.label}</span>
              {isActive && <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />}
            </button>
          );
        })}

        {/* ── Crystal Scanner Button / Expanded Gold Pill ── */}
        <div
          className="relative flex flex-col items-center justify-center flex-1 z-30 transition-[margin] duration-300"
          style={{ marginTop: scannerOpen ? "0px" : "-20px" }}
        >
          <button
            type="button"
            onClick={handleCenterPress}
            data-testid="button-open-scanner"
            aria-label={scannerOpen ? "العودة إلى السلة" : "فتح ماسح الباركود"}
            className="pointer-events-auto relative flex items-center justify-center overflow-hidden rounded-full border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            style={{
              width: scannerOpen ? "calc(66.6667vw + 56px)" : "56px",
              maxWidth: "calc(100vw - 16px)",
              height: "56px",
              borderColor: "rgba(255, 236, 170, 0.65)",
              background:
                "linear-gradient(135deg, rgba(248,227,154,0.96) 0%, rgba(230,199,86,0.94) 34%, rgba(212,175,55,0.95) 65%, rgba(181,143,31,0.96) 100%)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
              boxShadow: scannerOpen
                ? "0 0 26px rgba(212,175,55,0.55), inset 0 1px 0 rgba(255,255,255,0.65)"
                : "0 0 18px rgba(212,175,55,0.45), inset 0 1px 0 rgba(255,255,255,0.6)",
            }}
          >
            {/* لمعة زجاجية */}
            <span
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  "linear-gradient(180deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.1) 38%, rgba(255,255,255,0.2) 100%)",
              }}
            />
            <span className="pointer-events-none absolute inset-x-2 top-0.5 h-[36%] rounded-full bg-white/40 blur-[2px]" />

            {/* أيقونة الدائرة المطوية */}
            <ScanBarcode
              size={24}
              strokeWidth={2.2}
              className={`absolute text-black drop-shadow-[0_1px_0_rgba(255,255,255,0.35)] transition-all duration-200 ${
                scannerOpen ? "opacity-0 scale-50" : "opacity-100 scale-100"
              }`}
            />

            {/* محتوى الكبسولة الممتدة */}
            <div
              className={`absolute inset-0 z-10 flex items-center justify-between gap-2 px-4 transition-opacity duration-200 ${
                scannerOpen ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <ScanBarcode size={18} className="shrink-0 text-black" />
                <span className="truncate text-xs font-extrabold text-black">
                  {countLabel}
                </span>
              </div>

              <span className="h-5 w-px shrink-0 bg-black/25" />

              <div className="flex items-center gap-1.5 min-w-0">
                <Banknote size={16} className="shrink-0 text-black" />
                <span className="numeric truncate text-sm font-extrabold text-black">
                  {stats.total.toFixed(2)} {settings.currency}
                </span>
              </div>
            </div>
          </button>

          {!scannerOpen && (
            <span className="text-[10px] font-medium mt-1 text-gold">مسح</span>
          )}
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
              } ${scannerOpen ? "opacity-0 pointer-events-none" : ""}`}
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
