import { ShoppingCart, Package, BarChart3, Receipt, MoreHorizontal, ScanBarcode } from "lucide-react";

export type ActiveView = "sales" | "products" | "reports" | "receipts" | "more";

interface BottomNavProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onOpenScanner?: () => void;
}

// RTL display order: المنتجات | الفواتير | [المبيعات] | التقارير | المزيد
const LEFT_ITEMS: { id: ActiveView; label: string; icon: typeof ShoppingCart }[] = [
  { id: "products", label: "المنتجات", icon: Package },
  { id: "receipts", label: "الفواتير", icon: Receipt },
];

const RIGHT_ITEMS: { id: ActiveView; label: string; icon: typeof ShoppingCart }[] = [
  { id: "reports", label: "التقارير", icon: BarChart3 },
  { id: "more", label: "المزيد", icon: MoreHorizontal },
];

export default function BottomNav({ activeView, onNavigate, onOpenScanner }: BottomNavProps) {
  const isSalesActive = activeView === "sales";

  const handleCenterPress = () => {
    if (isSalesActive && onOpenScanner) {
      // already on sales page → open the camera scanner
      onOpenScanner();
    } else {
      onNavigate("sales");
    }
  };

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 glass-card-strong border-t border-gold/20"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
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
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="text-[10px] font-medium">{item.label}</span>
              {isActive && <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />}
            </button>
          );
        })}

        {/* ── Center Button: Scanner (on sales) / Navigate (elsewhere) ── */}
        <div
          className="relative flex flex-col items-center justify-center flex-1"
          style={{ marginTop: "-20px" }}
        >
          <button
            onClick={handleCenterPress}
            data-testid="button-open-scanner"
            aria-label={isSalesActive ? "فتح ماسح الباركود" : "الانتقال إلى المبيعات"}
            className={`relative flex items-center justify-center w-14 h-14 rounded-full transition-all duration-300 active:scale-90 gold-gradient ${
              isSalesActive
                ? "shadow-[0_0_24px_rgba(212,175,55,0.6)]"
                : "shadow-[0_4px_16px_rgba(212,175,55,0.35)] opacity-90 hover:opacity-100"
            }`}
          >
            {isSalesActive && (
              <span
                className="absolute inset-0 rounded-full"
                style={{ boxShadow: "0 0 0 4px rgba(212,175,55,0.2)", animation: "pulse-gold 2s ease-in-out infinite" }}
              />
            )}
            {/* Scanner icon when on sales, cart icon otherwise */}
            {isSalesActive ? (
              <ScanBarcode size={24} strokeWidth={2} className="text-black relative z-10" />
            ) : (
              <ShoppingCart size={24} strokeWidth={2} className="text-black relative z-10" />
            )}
          </button>
          <span
            className={`text-[10px] font-medium mt-1 transition-colors duration-200 ${
              isSalesActive ? "text-gold" : "text-muted-foreground"
            }`}
          >
            {isSalesActive ? "مسح" : "المبيعات"}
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
              }`}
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
