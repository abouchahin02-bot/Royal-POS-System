import { useMemo } from "react";
import { TrendingUp, DollarSign, ShoppingCart, Calendar, HandCoins, UserRound } from "lucide-react";
import type { Receipt, CatalogCategory, Product } from "../types";
import { useSettings } from "../context/SettingsContext";

interface ReportsPageProps {
  receipts: Receipt[];
  categories: CatalogCategory[];
}

function getStockStatus(product: Product): "out" | "low" | "ok" {
  const variants = product.variants ?? [];
  if (variants.length > 0) {
    const totalVariantStock = variants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
    const allVariantsOut = variants.every((v) => (v.stock ?? 0) <= 0);
    if (allVariantsOut || totalVariantStock <= 0) return "out";

    const hasLowVariant = variants.some((v) => {
      const alert = v.stockAlert ?? product.stockAlert ?? 5;
      return (v.stock ?? 0) > 0 && (v.stock ?? 0) <= alert;
    });
    const alert = product.stockAlert ?? 5;
    if (hasLowVariant || totalVariantStock <= alert) return "low";
    return "ok";
  }

  const stock = product.stock ?? 0;
  const alert = product.stockAlert ?? 5;
  if (stock <= 0) return "out";
  if (stock <= alert) return "low";
  return "ok";
}

export default function ReportsPage({ receipts, categories }: ReportsPageProps) {
  const { settings } = useSettings();

  const stats = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekStart = todayStart - 7 * 86400000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const todayReceipts = receipts.filter((r) => r.createdAt >= todayStart);
    const weekReceipts = receipts.filter((r) => r.createdAt >= weekStart);
    const monthReceipts = receipts.filter((r) => r.createdAt >= monthStart);

    const totalRevenue = receipts.reduce((s, r) => s + r.total, 0);
    const totalProfit = receipts.reduce((s, r) => s + r.profit, 0);
    const todayRevenue = todayReceipts.reduce((s, r) => s + r.total, 0);
    const todayProfit = todayReceipts.reduce((s, r) => s + r.profit, 0);
    const weekRevenue = weekReceipts.reduce((s, r) => s + r.total, 0);
    const monthRevenue = monthReceipts.reduce((s, r) => s + r.total, 0);

    const productSales: Record<string, { name: string; qty: number; revenue: number }> = {};
    for (const r of receipts) {
      for (const item of r.items) {
        const key = item.variantId ? `${item.productId}:${item.variantId}` : item.productId;
        if (!productSales[key]) {
          productSales[key] = { name: item.name, qty: 0, revenue: 0 };
        }
        productSales[key].qty += item.qty;
        productSales[key].revenue += item.qty * item.price;
      }
    }
    const topProducts = Object.values(productSales).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    const allProducts = categories.flatMap((c) => c.items);
    const totalProducts = allProducts.length;
    let lowStock = 0;
    let outOfStock = 0;

    for (const product of allProducts) {
      const status = getStockStatus(product);
      if (status === "out") outOfStock += 1;
      else if (status === "low") lowStock += 1;
    }

    const debtorMap: Record<string, { name: string; total: number; invoices: number }> = {};
    for (const receipt of receipts) {
      const remaining = receipt.remainingAmount ?? 0;
      const name = receipt.debtorName?.trim();
      if (remaining <= 0 || !name) continue;
      if (!debtorMap[name]) debtorMap[name] = { name, total: 0, invoices: 0 };
      debtorMap[name].total += remaining;
      debtorMap[name].invoices += 1;
    }
    const debtors = Object.values(debtorMap).sort((a, b) => b.total - a.total);
    const totalDebt = debtors.reduce((sum, debtor) => sum + debtor.total, 0);

    return {
      totalRevenue, totalProfit, todayRevenue, todayProfit,
      weekRevenue, monthRevenue, todayCount: todayReceipts.length,
      totalCount: receipts.length, topProducts, totalProducts, lowStock, outOfStock,
      debtors, totalDebt,
    };
  }, [receipts, categories]);

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <h1 className="text-lg font-bold gold-text">التقارير</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <StatCard icon={DollarSign} label="مبيعات اليوم" value={`${stats.todayRevenue.toFixed(2)} ${settings.currency}`} />
          <StatCard icon={TrendingUp} label="ربح اليوم" value={`${stats.todayProfit.toFixed(2)} ${settings.currency}`} accent />
          <StatCard icon={ShoppingCart} label="فواتير اليوم" value={stats.todayCount.toString()} />
          <StatCard icon={Calendar} label="مبيعات الأسبوع" value={`${stats.weekRevenue.toFixed(2)} ${settings.currency}`} />
        </div>

        <div className="glass-card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gold mb-3">ملخص عام</h3>
          <div className="space-y-2">
            <InfoRow label="إجمالي المبيعات" value={`${stats.totalRevenue.toFixed(2)} ${settings.currency}`} />
            <InfoRow label="إجمالي الأرباح" value={`${stats.totalProfit.toFixed(2)} ${settings.currency}`} />
            <InfoRow label="مبيعات الشهر" value={`${stats.monthRevenue.toFixed(2)} ${settings.currency}`} />
            <InfoRow label="عدد الفواتير الكلي" value={stats.totalCount.toString()} />
          </div>
        </div>

        <div className="glass-card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gold mb-3">المنتجات الأكثر مبيعا</h3>
          {stats.topProducts.length === 0 ? (
            <p className="text-xs text-muted-foreground">لا توجد بيانات بعد</p>
          ) : (
            <div className="space-y-2">
              {stats.topProducts.map((p, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full gold-gradient flex items-center justify-center text-[10px] text-black font-bold">{i + 1}</span>
                    <span className="text-xs text-ivory truncate max-w-[140px]">{p.name}</span>
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-bold text-gold numeric">{p.revenue.toFixed(2)}</span>
                    <span className="text-[10px] text-muted-foreground numeric mr-1">({p.qty}x)</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gold mb-3">حالة المخزون</h3>
          <div className="space-y-2">
            <InfoRow label="إجمالي المنتجات" value={stats.totalProducts.toString()} />
            <InfoRow label="مخزون منخفض" value={stats.lowStock.toString()} warn={stats.lowStock > 0} />
            <InfoRow label="نفذ المخزون" value={stats.outOfStock.toString()} warn={stats.outOfStock > 0} />
          </div>
        </div>

        <div className="glass-card rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <HandCoins size={16} className="text-gold" />
              <h3 className="text-sm font-semibold text-gold">المدينون</h3>
            </div>
            <span className="text-sm font-bold text-red-300 numeric">
              {stats.totalDebt.toFixed(2)} {settings.currency}
            </span>
          </div>
          {stats.debtors.length === 0 ? (
            <p className="text-xs text-muted-foreground">لا توجد مبالغ مستحقة على الزبائن</p>
          ) : (
            <div className="space-y-2">
              {stats.debtors.map((debtor) => (
                <div
                  key={debtor.name}
                  className="flex items-center justify-between rounded-xl bg-red-500/5 border border-red-500/15 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0">
                      <UserRound size={15} className="text-red-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-ivory font-medium truncate">{debtor.name}</p>
                      <p className="text-[10px] text-muted-foreground">{debtor.invoices} فاتورة</p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-red-300 numeric shrink-0">
                    {debtor.total.toFixed(2)} {settings.currency}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, accent }: { icon: typeof DollarSign; label: string; value: string; accent?: boolean }) {
  return (
    <div className="glass-card rounded-xl p-3 gold-glow animate-slide-up">
      <div className="flex items-center gap-2 mb-2">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${accent ? "bg-green-500/10" : "bg-gold/10"}`}>
          <Icon size={14} className={accent ? "text-green-400" : "text-gold"} />
        </div>
      </div>
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="text-sm font-bold text-ivory numeric mt-0.5">{value}</p>
    </div>
  );
}

function InfoRow({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-xs font-medium numeric ${warn ? "text-amber-400" : "text-ivory"}`}>{value}</span>
    </div>
  );
}
