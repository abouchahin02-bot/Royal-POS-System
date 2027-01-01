import { useMemo, useState } from "react";
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Download,
  PieChart,
  Wallet,
  Package,
  Clock,
  Layers,
} from "lucide-react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";

interface ReportsPageProps {
  receipts: Receipt[];
  categories: CatalogCategory[];
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function startOfWeek(ts: number): number {
  const d = new Date(ts);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function startOfMonth(ts: number): number {
  const d = new Date(ts);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

type RangeKey = "today" | "week" | "month" | "all";

export default function ReportsPage({ receipts, categories }: ReportsPageProps) {
  const { settings } = useSettings();
  const { t, language } = useLanguage();
  const [range, setRange] = useState<RangeKey>("today");
  const [activeTab, setActiveTab] = useState<"overview" | "best" | "low" | "stock">("overview");

  const rangeStart = useMemo(() => {
    const now = Date.now();
    if (range === "today") return startOfDay(now);
    if (range === "week") return startOfWeek(now);
    if (range === "month") return startOfMonth(now);
    return 0;
  }, [range]);

  const filteredReceipts = useMemo(
    () => receipts.filter((r) => r.createdAt >= rangeStart),
    [receipts, rangeStart],
  );

  const stats = useMemo(() => {
    const totalSales = filteredReceipts.reduce((s, r) => s + r.total, 0);
    const totalProfit = filteredReceipts.reduce((s, r) => s + r.profit, 0);
    const totalDiscount = filteredReceipts.reduce((s, r) => s + r.discount, 0);
    const totalPaid = filteredReceipts.reduce((s, r) => s + (r.paidAmount ?? 0), 0);
    const totalRemaining = filteredReceipts.reduce((s, r) => s + Math.max(0, r.remainingAmount ?? 0), 0);
    const invoiceCount = filteredReceipts.length;
    const avgInvoice = invoiceCount > 0 ? totalSales / invoiceCount : 0;
    return { totalSales, totalProfit, totalDiscount, totalPaid, totalRemaining, invoiceCount, avgInvoice };
  }, [filteredReceipts]);

  const paymentStats = useMemo(() => {
    let cash = 0, credit = 0, partial = 0;
    for (const r of filteredReceipts) {
      if (r.paymentMethod === "cash") cash += r.total;
      else if (r.paymentMethod === "credit") credit += r.total;
      else partial += r.total;
    }
    return { cash, credit, partial };
  }, [filteredReceipts]);

  const bestSellers = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    for (const r of filteredReceipts) {
      for (const it of r.items) {
        const key = it.variantId ? `${it.productId}:${it.variantId}` : it.productId;
        const existing = map.get(key) ?? { name: it.name, qty: 0, revenue: 0, profit: 0 };
        existing.qty += it.qty;
        existing.revenue += it.price * it.qty;
        existing.profit += (it.price - it.cost) * it.qty;
        map.set(key, existing);
      }
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [filteredReceipts]);

  const lowStockItems = useMemo(() => {
    const out: { name: string; stock: number; alert: number; isWeighted: boolean }[] = [];
    for (const cat of categories) {
      for (const p of cat.items) {
        const variants = p.variants ?? [];
        if (variants.length > 0) {
          for (const v of variants) {
            const alert = v.stockAlert ?? p.stockAlert ?? 5;
            if (v.stock <= alert) {
              out.push({ name: `${p.name} — ${v.name}`, stock: v.stock, alert, isWeighted: Boolean(v.isWeighted ?? p.isWeighted) });
            }
          }
        } else {
          if (p.stock <= p.stockAlert) {
            out.push({ name: p.name, stock: p.stock, alert: p.stockAlert, isWeighted: Boolean(p.isWeighted) });
          }
        }
      }
    }
    return out.sort((a, b) => a.stock - b.stock);
  }, [categories]);

  // ✅ حساب قيمة البيع والتكلفة الإجمالية للمخزون
  const stockValuation = useMemo(() => {
    let salesValue = 0;
    let costValue = 0;
    let totalUnits = 0;
    for (const cat of categories) {
      for (const p of cat.items) {
        const variants = p.variants ?? [];
        if (variants.length > 0) {
          for (const v of variants) {
            const st = v.stock || 0;
            salesValue += (v.price || 0) * st;
            costValue += (v.cost || 0) * st;
            totalUnits += st;
          }
        } else {
          const st = p.stock || 0;
          salesValue += (p.price || 0) * st;
          costValue += (p.cost || 0) * st;
          totalUnits += st;
        }
      }
    }
    return { salesValue, costValue, totalUnits };
  }, [categories]);

  const handleExport = () => {
    const lines: string[] = [];
    lines.push(`${t("تقرير المبيعات", "Sales Report")} - ${settings.storeName || "Royal POS"}`);
    lines.push(`${t("الفترة:", "Period:")} ${
      range === "today" ? t("اليوم", "Today") :
      range === "week" ? t("هذا الأسبوع", "This Week") :
      range === "month" ? t("هذا الشهر", "This Month") :
      t("الكل", "All")
    }`);
    lines.push(`${t("التاريخ:", "Date:")} ${new Date().toLocaleString(language === "ar" ? "ar-DZ" : "en-GB")}`);
    lines.push("----------------------------------------");
    lines.push(`${t("إجمالي المبيعات:", "Total Sales:")} ${stats.totalSales.toFixed(2)} ${settings.currency}`);
    lines.push(`${t("إجمالي الربح:", "Total Profit:")} ${stats.totalProfit.toFixed(2)} ${settings.currency}`);
    lines.push(`${t("الخصم:", "Discount:")} ${stats.totalDiscount.toFixed(2)} ${settings.currency}`);
    lines.push(`${t("المدفوع:", "Paid:")} ${stats.totalPaid.toFixed(2)} ${settings.currency}`);
    lines.push(`${t("المتبقي:", "Remaining:")} ${stats.totalRemaining.toFixed(2)} ${settings.currency}`);
    lines.push(`${t("عدد الفواتير:", "Invoices:")} ${stats.invoiceCount}`);
    lines.push(`${t("متوسط الفاتورة:", "Avg Invoice:")} ${stats.avgInvoice.toFixed(2)} ${settings.currency}`);
    lines.push("----------------------------------------");
    lines.push(`${t("قيمة البيع الإجمالية للمخزون:", "Total Stock Sales Value:")} ${stockValuation.salesValue.toFixed(2)} ${settings.currency}`);
    lines.push(`${t("قيمة التكلفة الإجمالية للمخزون:", "Total Stock Cost Value:")} ${stockValuation.costValue.toFixed(2)} ${settings.currency}`);
    lines.push("----------------------------------------");
    lines.push(`${t("الأكثر مبيعاً:", "Best Sellers:")}`);
    bestSellers.forEach((b, i) => {
      lines.push(`${i + 1}. ${b.name} - ${t("كمية", "Qty")}: ${b.qty} - ${t("إيراد", "Revenue")}: ${b.revenue.toFixed(2)}`);
    });

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full pb-16" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text flex items-center gap-2">
            <BarChart3 size={18} className="text-gold" />
            {t("التقارير", "Reports")}
          </h1>
          <button type="button" onClick={handleExport} className="px-2.5 py-1.5 rounded-lg bg-gold/10 border border-gold/30 text-xs font-bold text-gold flex items-center gap-1">
            <Download size={13} /> {t("تصدير", "Export")}
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {[
            { id: "today" as const, label: t("اليوم", "Today") },
            { id: "week" as const, label: t("الأسبوع", "Week") },
            { id: "month" as const, label: t("الشهر", "Month") },
            { id: "all" as const, label: t("الكل", "All") },
          ].map((r) => (
            <button key={r.id} type="button" onClick={() => setRange(r.id)} className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border ${range === r.id ? "gold-gradient text-black border-transparent" : "bg-white/5 border-white/10 text-muted-foreground"}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 pb-20">
        <div className="grid grid-cols-2 gap-2">
          <div className="glass-card rounded-2xl p-3 border border-gold/25">
            <div className="flex items-center gap-2 mb-1"><DollarSign size={14} className="text-gold" /><span className="text-[10px] text-muted-foreground">{t("إجمالي المبيعات", "Total Sales")}</span></div>
            <p className="text-base font-bold text-gold numeric">{stats.totalSales.toFixed(2)}</p>
            <p className="text-[9px] text-muted-foreground">{settings.currency}</p>
          </div>

          <div className="glass-card rounded-2xl p-3 border border-emerald-400/25">
            <div className="flex items-center gap-2 mb-1"><TrendingUp size={14} className="text-emerald-300" /><span className="text-[10px] text-muted-foreground">{t("إجمالي الربح", "Total Profit")}</span></div>
            <p className="text-base font-bold text-emerald-300 numeric">{stats.totalProfit.toFixed(2)}</p>
            <p className="text-[9px] text-muted-foreground">{settings.currency}</p>
          </div>

          <div className="glass-card rounded-2xl p-3 border border-blue-400/25">
            <div className="flex items-center gap-2 mb-1"><ShoppingBag size={14} className="text-blue-300" /><span className="text-[10px] text-muted-foreground">{t("عدد الفواتير", "Invoices")}</span></div>
            <p className="text-base font-bold text-blue-300 numeric">{toLatinDigits(String(stats.invoiceCount))}</p>
          </div>

          <div className="glass-card rounded-2xl p-3 border border-amber-400/25">
            <div className="flex items-center gap-2 mb-1"><Wallet size={14} className="text-amber-300" /><span className="text-[10px] text-muted-foreground">{t("متوسط الفاتورة", "Avg Invoice")}</span></div>
            <p className="text-base font-bold text-amber-300 numeric">{stats.avgInvoice.toFixed(2)}</p>
            <p className="text-[9px] text-muted-foreground">{settings.currency}</p>
          </div>
        </div>

        {/* ✅ بطاقتا قيمة المخزون */}
        <div className="grid grid-cols-2 gap-2">
          <div className="glass-card rounded-2xl p-3 border border-emerald-400/30 bg-emerald-500/5">
            <div className="flex items-center gap-2 mb-1"><Layers size={14} className="text-emerald-300" /><span className="text-[10px] text-muted-foreground">{t("قيمة البيع الإجمالية للمخزون", "Total Stock Sales Value")}</span></div>
            <p className="text-base font-bold text-emerald-300 numeric">{stockValuation.salesValue.toFixed(2)} {settings.currency}</p>
            <p className="text-[9px] text-muted-foreground">{t(`إجمالي الوحدات: ${stockValuation.totalUnits}`, `Total units: ${stockValuation.totalUnits}`)}</p>
          </div>
          <div className="glass-card rounded-2xl p-3 border border-amber-400/30 bg-amber-500/5">
            <div className="flex items-center gap-2 mb-1"><Layers size={14} className="text-amber-300" /><span className="text-[10px] text-muted-foreground">{t("قيمة التكلفة الإجمالية للمخزون", "Total Stock Cost Value")}</span></div>
            <p className="text-base font-bold text-amber-300 numeric">{stockValuation.costValue.toFixed(2)} {settings.currency}</p>
            <p className="text-[9px] text-muted-foreground">{t("التكلفة × الكمية", "Cost × Quantity")}</p>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-gold/20">
          <p className="text-xs font-bold text-gold mb-3 flex items-center gap-1.5"><PieChart size={13} /> {t("توزيع طرق الدفع", "Payment Methods")}</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-emerald-500/5 border border-emerald-400/20 p-2"><p className="text-[10px] text-muted-foreground">{t("نقداً", "Cash")}</p><p className="text-sm font-bold text-emerald-300 numeric mt-1">{paymentStats.cash.toFixed(2)}</p></div>
            <div className="rounded-xl bg-red-500/5 border border-red-400/20 p-2"><p className="text-[10px] text-muted-foreground">{t("دين", "Credit")}</p><p className="text-sm font-bold text-red-300 numeric mt-1">{paymentStats.credit.toFixed(2)}</p></div>
            <div className="rounded-xl bg-amber-500/5 border border-amber-400/20 p-2"><p className="text-[10px] text-muted-foreground">{t("جزئي", "Partial")}</p><p className="text-sm font-bold text-amber-300 numeric mt-1">{paymentStats.partial.toFixed(2)}</p></div>
          </div>
        </div>

        <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-gold/15">
          <button type="button" onClick={() => setActiveTab("overview")} className={`flex-1 py-2 rounded-lg text-[11px] font-bold transition ${activeTab === "overview" ? "gold-gradient text-black" : "text-muted-foreground"}`}>{t("نظرة عامة", "Overview")}</button>
          <button type="button" onClick={() => setActiveTab("best")} className={`flex-1 py-2 rounded-lg text-[11px] font-bold transition ${activeTab === "best" ? "gold-gradient text-black" : "text-muted-foreground"}`}>{t("الأكثر مبيعاً", "Best Sellers")}</button>
          <button type="button" onClick={() => setActiveTab("low")} className={`flex-1 py-2 rounded-lg text-[11px] font-bold transition ${activeTab === "low" ? "gold-gradient text-black" : "text-muted-foreground"}`}>{t("نواقص المخزون", "Low Stock")}</button>
        </div>

        {activeTab === "overview" && (
          <div className="glass-card rounded-2xl p-4 border border-gold/20 space-y-2">
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{t("الخصم الإجمالي", "Total Discount")}</span><span className="text-ivory font-bold numeric">{stats.totalDiscount.toFixed(2)} {settings.currency}</span></div>
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{t("إجمالي المدفوع", "Total Paid")}</span><span className="text-emerald-300 font-bold numeric">{stats.totalPaid.toFixed(2)} {settings.currency}</span></div>
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{t("إجمالي المتبقي (ديون)", "Total Remaining (Debts)")}</span><span className="text-red-300 font-bold numeric">{stats.totalRemaining.toFixed(2)} {settings.currency}</span></div>
            <div className="h-px bg-white/10 my-1" />
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{t("عدد الفواتير", "Invoices Count")}</span><span className="text-ivory font-bold numeric">{toLatinDigits(String(stats.invoiceCount))}</span></div>
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{t("متوسط الفاتورة", "Average Invoice")}</span><span className="text-gold font-bold numeric">{stats.avgInvoice.toFixed(2)} {settings.currency}</span></div>
          </div>
        )}

        {activeTab === "best" && (
          <div className="glass-card rounded-2xl p-4 border border-gold/20">
            <p className="text-xs font-bold text-gold mb-3">{t("أفضل 10 منتجات مبيعاً", "Top 10 Best Sellers")}</p>
            {bestSellers.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-6">{t("لا توجد مبيعات في هذه الفترة", "No sales in this period")}</p>
            ) : (
              <div className="space-y-1.5">
                {bestSellers.map((b, i) => (
                  <div key={b.name} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-gold/15 text-gold flex items-center justify-center text-[10px] font-bold shrink-0">{i + 1}</span>
                      <span className="text-xs text-ivory truncate">{b.name}</span>
                    </div>
                    <div className="text-left shrink-0">
                      <p className="text-xs font-bold text-gold numeric">{b.revenue.toFixed(2)}</p>
                      <p className="text-[9px] text-muted-foreground numeric">{t("كمية:", "Qty:")} {b.qty}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "low" && (
          <div className="glass-card rounded-2xl p-4 border border-gold/20">
            <p className="text-xs font-bold text-gold mb-3 flex items-center gap-1.5"><Package size={13} /> {t(`نواقص المخزون (${lowStockItems.length})`, `Low Stock (${lowStockItems.length})`)}</p>
            {lowStockItems.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-6">{t("جميع المخزونات كافية", "All stocks are sufficient")}</p>
            ) : (
              <div className="space-y-1.5">
                {lowStockItems.map((it, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-2">
                    <span className="text-xs text-ivory truncate">{it.name}</span>
                    <span className={`text-[10px] font-bold numeric shrink-0 ${it.stock <= 0 ? "text-red-300" : "text-amber-300"}`}>{it.stock <= 0 ? t("نفذ", "Out") : `${it.stock} / ${it.alert}`}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
