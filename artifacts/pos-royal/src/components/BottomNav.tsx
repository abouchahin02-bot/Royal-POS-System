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
          : "z-50 bottom-0 border-t border-[#d4af37]/40"
      }`}
      style={{
        bottom: 0,
        paddingBottom: scannerOpen
          ? "calc(env(safe-area-inset-bottom, 0px) + 8px)"
          : "env(safe-area-inset-bottom, 0px)",
        background: scannerOpen
          ? "transparent"
          : "linear-gradient(180deg, rgba(20,16,8,0.92) 0%, rgba(8,7,4,0.98) 100%)",
        backdropFilter: scannerOpen ? "none" : "blur(14px)",
        boxShadow: scannerOpen ? "none" : "0 -8px 25px rgba(212,175,55,0.18)",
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
                isActive
                  ? "bg-gradient-to-b from-[#fceabb] via-[#e5b84b] to-[#b38728] text-[#1a1304] shadow-[0_0_15px_rgba(212,175,55,0.65)] border border-[#f7e08b]"
                  : "text-[#b59a56] hover:text-[#f5d77f]"
              } ${scannerOpen ? "opacity-0 pointer-events-none" : ""}`}
              style={{ fontFamily: '"Aref Ruqaa", "Amiri", serif' }}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.7} />
              <span className="text-[10px] font-bold tracking-wide">{item.label}</span>
              {isActive && <div className="w-1.5 h-1.5 rounded-full bg-[#1a1304] mt-0.5" />}
            </button>
          );
        })}

        {/* ── زر المسح الذهبي / الشريط الموسّع ── */}
        <div
          className="relative flex items-center justify-center flex-1 min-w-0 h-14 z-30 transition-[margin] duration-300"
          style={{ marginTop: scannerOpen ? "0px" : "-20px" }}
        >
          <button
            type="button"
            onClick={handleCenterPress}
            data-testid="button-open-scanner"
            aria-label={scannerOpen ? "العودة إلى السلة" : "فتح ماسح الباركود"}
            className="pointer-events-auto absolute top-0 left-1/2 -translate-x-1/2 flex items-center justify-center overflow-hidden rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            style={{
              width: scannerOpen ? "calc(66.6667vw + 56px)" : "58px",
              maxWidth: "calc(100vw - 16px)",
              height: "58px",
              background:
                "radial-gradient(circle at 30% 25%, #fff6c8 0%, #f6d778 30%, #d4af37 65%, #8f6b18 100%)",
              boxShadow:
                "0 0 0 2px #f7e08b, 0 6px 20px rgba(212,175,55,0.55), inset 0 2px 4px rgba(255,255,255,0.75)",
              border: "1px solid #fff1b8",
            }}
          >
            <ScanBarcode
              size={26}
              strokeWidth={2.2}
              className={`absolute text-[#1a1304] transition-all duration-200 ${
                scannerOpen ? "opacity-0 scale-50" : "opacity-100 scale-100"
              }`}
            />

            <div
              className={`absolute inset-0 z-10 flex items-center justify-between gap-2 px-4 transition-opacity duration-200 ${
                scannerOpen ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <ScanBarcode size={18} className="shrink-0 text-[#1a1304]" />
                <span
                  className="truncate text-xs font-extrabold text-[#1a1304]"
                  style={{ fontFamily: '"Aref Ruqaa", "Amiri", serif' }}
                >
                  {countLabel}
                </span>
              </div>

              <span className="h-5 w-px shrink-0 bg-black/25" />

              <div className="flex items-center gap-1.5 min-w-0">
                <Banknote size={16} className="shrink-0 text-[#1a1304]" />
                <span className="numeric truncate text-sm font-extrabold text-[#1a1304]">
                  {stats.total.toFixed(2)} {settings.currency}
                </span>
              </div>
            </div>
          </button>

          {!scannerOpen && (
            <span
              className="absolute top-[62px] text-[10px] font-bold whitespace-nowrap"
              style={{
                color: "#f5d77f",
                textShadow: "0 1px 3px rgba(0,0,0,0.8)",
                fontFamily: '"Aref Ruqaa", "Amiri", serif',
              }}
            >
              مسح
            </span>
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
                isActive
                  ? "bg-gradient-to-b from-[#fceabb] via-[#e5b84b] to-[#b38728] text-[#1a1304] shadow-[0_0_15px_rgba(212,175,55,0.65)] border border-[#f7e08b]"
                  : "text-[#b59a56] hover:text-[#f5d77f]"
              } ${scannerOpen ? "opacity-0 pointer-events-none" : ""}`}
              style={{ fontFamily: '"Aref Ruqaa", "Amiri", serif' }}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.7} />
              <span className="text-[10px] font-bold tracking-wide">{item.label}</span>
              {isActive && <div className="w-1.5 h-1.5 rounded-full bg-[#1a1304] mt-0.5" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
