import { useEffect, useState } from "react";
import {
  Package,
  BarChart3,
  Receipt,
  MoreHorizontal,
  ScanBarcode,
  Banknote,
  ShoppingBag,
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

  const baseButtonsFont = settings.buttonsFontSize ?? settings.fontSize ?? 14;
  const scale = Math.max(0.75, Math.min(1.6, baseButtonsFont / 14));
  const px = (v: number) => `${(v * scale).toFixed(1)}px`;

  const isSalesView = activeView === "sales";

  const handleCenterPress = () => {
    if (!isSalesView) {
      // في أي صفحة غير المبيعات: زر السلة ينتقل إلى صفحة المبيعات
      onNavigate("sales");
      return;
    }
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
              <Icon size={Math.round(20 * scale)} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="font-medium" style={{ fontSize: px(10) }}>
                {item.label}
              </span>
              {isActive && <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />}
            </button>
          );
        })}

        {/* ── الزر المركزي: سلة إذا كنا خارج المبيعات / ماسح إذا كنا داخل المبيعات ── */}
        <div
          className="relative flex items-center justify-center flex-1 min-w-0 h-14 z-30 transition-[margin] duration-300"
          style={{ marginTop: scannerOpen ? "0px" : "-20px" }}
        >
          <button
            type="button"
            onClick={handleCenterPress}
            data-testid="button-open-scanner"
            aria-label={
              !isSalesView
                ? "الانتقال إلى صفحة المبيعات"
                : scannerOpen
                  ? "العودة إلى السلة"
                  : "فتح ماسح الباركود"
            }
            className="gold-gradient pointer-events-auto absolute top-0 left-1/2 -translate-x-1/2 flex items-center justify-center overflow-hidden rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
            style={{
              width: scannerOpen ? "calc(66.6667vw + 56px)" : "56px",
              maxWidth: "calc(100vw - 16px)",
              height: "56px",
            }}
          >
            {/* إذا كنا خارج صفحة المبيعات: رمز السلة */}
            {!isSalesView ? (
              <ShoppingBag
                size={Math.round(24 * scale)}
                strokeWidth={2.2}
                className="text-black"
              />
            ) : (
              <ScanBarcode
                size={Math.round(24 * scale)}
                strokeWidth={2.2}
                className={`absolute text-black transition-all duration-200 ${
                  scannerOpen ? "opacity-0 scale-50" : "opacity-100 scale-100"
                }`}
              />
            )}

            {isSalesView && (
              <div
                className={`absolute inset-0 z-10 flex items-center justify-between gap-2 px-4 transition-opacity duration-200 ${
                  scannerOpen ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <ScanBarcode size={18} className="shrink-0 text-black" />
                  <span className="truncate font-extrabold text-black" style={{ fontSize: px(12) }}>
                    {countLabel}
                  </span>
                </div>

                <span className="h-5 w-px shrink-0 bg-black/25" />

                <div className="flex items-center gap-1.5 min-w-0">
                  <Banknote size={16} className="shrink-0 text-black" />
                  <span className="numeric truncate font-extrabold text-black" style={{ fontSize: px(14) }}>
                    {stats.total.toFixed(2)} {settings.currency}
                  </span>
                </div>
              </div>
            )}
          </button>

          {!scannerOpen && (
            <span
              className="absolute top-[60px] font-medium text-gold whitespace-nowrap"
              style={{ fontSize: px(10) }}
            >
              {isSalesView ? "مسح" : "السلة"}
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
                isActive ? "text-gold" : "text-muted-foreground hover:text-ivory"
              } ${scannerOpen ? "opacity-0 pointer-events-none" : ""}`}
            >
              <Icon size={Math.round(20 * scale)} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="font-medium" style={{ fontSize: px(10) }}>
                {item.label}
              </span>
              {isActive && <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
