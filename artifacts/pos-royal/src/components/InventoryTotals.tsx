import { Calculator } from "lucide-react";
import type { CatalogCategory } from "../types";

interface InventoryTotalsProps {
  categories: CatalogCategory[];
  currency: string;
}

export default function InventoryTotals({ categories, currency }: InventoryTotalsProps) {
  // منع احتساب المنتج مرتين إن ظهر في أكثر من فئة
  const products = new Map(categories.flatMap((c) => c.items).map((p) => [p.id, p]));

  let totalCost = 0;
  let totalSale = 0;

  for (const product of products.values()) {
    // المنتج ذو المتغيرات: نحسب متغيراته فقط
    const rows = product.variants?.length ? product.variants : [product];
    for (const row of rows) {
      const stock = Math.max(0, Number(row.stock) || 0);
      totalCost += stock * (Number(row.cost) || 0);
      totalSale += stock * (Number(row.price) || 0);
    }
  }

  return (
    <div className="glass-card rounded-xl p-4">
      <h3 className="text-sm font-semibold text-gold mb-3 flex items-center gap-2">
        <Calculator size={14} />
        قيمة المخزون
      </h3>
      <div className="grid grid-cols-2 gap-3 text-center">
        <div>
          <p className="text-[10px] text-muted-foreground">إجمالي التكلفة</p>
          <p className="text-base font-bold text-ivory numeric mt-1">
            {totalCost.toFixed(2)} {currency}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-muted-foreground">إجمالي سعر البيع</p>
          <p className="text-base font-bold text-gold numeric mt-1">
            {totalSale.toFixed(2)} {currency}
          </p>
        </div>
      </div>
    </div>
  );
}
