import { ShoppingCart, Package, BarChart3, Receipt, MoreHorizontal } from "lucide-react";

export type ActiveView = "sales" | "products" | "reports" | "receipts" | "more";

interface BottomNavProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
}

const NAV_ITEMS: { id: ActiveView; label: string; icon: typeof ShoppingCart }[] = [
  { id: "sales", label: "المبيعات", icon: ShoppingCart },
  { id: "products", label: "المنتجات", icon: Package },
  { id: "receipts", label: "الفواتير", icon: Receipt },
  { id: "reports", label: "التقارير", icon: BarChart3 },
  { id: "more", label: "المزيد", icon: MoreHorizontal },
];

export default function BottomNav({ activeView, onNavigate }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 glass-card-strong border-t border-gold/20">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 rounded-xl transition-all duration-200 ${
                isActive
                  ? "text-gold"
                  : "text-muted-foreground hover:text-ivory"
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 1.5} />
              <span className="text-[10px] font-medium">{item.label}</span>
              {isActive && (
                <div className="w-1 h-1 rounded-full bg-gold mt-0.5" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
