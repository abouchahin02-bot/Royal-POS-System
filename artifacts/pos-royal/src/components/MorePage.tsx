import { Download, Upload, Trash2, Info, Database, FileDown } from "lucide-react";
import { useState } from "react";
import type { CatalogCategory, Receipt } from "../types";
import { useSettings } from "../context/SettingsContext";
import { getActiveBranchId, saveCategories, saveReceipts } from "../services/localDB";

interface MorePageProps {
  categories: CatalogCategory[];
  receipts: Receipt[];
  onCategoriesChange: (cats: CatalogCategory[]) => void;
  onReceiptsChange: (receipts: Receipt[]) => void;
}

export default function MorePage({ categories, receipts, onCategoriesChange, onReceiptsChange }: MorePageProps) {
  const { settings } = useSettings();
  const [showConfirmClear, setShowConfirmClear] = useState(false);

  const handleExport = () => {
    const data = {
      categories,
      receipts,
      settings,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `royal-pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data.categories) onCategoriesChange(data.categories);
        if (data.receipts) onReceiptsChange(data.receipts);
      } catch {
        alert("ملف غير صالح");
      }
    };
    input.click();
  };

  const handleClearData = () => {
    onCategoriesChange([]);
    onReceiptsChange([]);
    const branchId = getActiveBranchId();
    if (branchId) {
      saveCategories([], branchId);
      saveReceipts([], branchId);
    }
    setShowConfirmClear(false);
  };

  const totalProducts = categories.reduce((s, c) => s + c.items.length, 0);

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <h1 className="text-lg font-bold gold-text">المزيد</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        <div className="glass-card rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gold mb-3 flex items-center gap-2">
            <Database size={14} />
            ملخص البيانات
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-lg font-bold text-gold numeric">{totalProducts}</p>
              <p className="text-[10px] text-muted-foreground">منتج</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold numeric">{categories.length}</p>
              <p className="text-[10px] text-muted-foreground">فئة</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold numeric">{receipts.length}</p>
              <p className="text-[10px] text-muted-foreground">فاتورة</p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            onClick={handleExport}
            className="w-full glass-card rounded-xl p-4 flex items-center gap-3 hover:border-gold/30 transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
              <Download size={18} className="text-green-400" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ivory">تصدير البيانات</p>
              <p className="text-[10px] text-muted-foreground">حفظ نسخة احتياطية</p>
            </div>
          </button>

          <button
            onClick={handleImport}
            className="w-full glass-card rounded-xl p-4 flex items-center gap-3 hover:border-gold/30 transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <Upload size={18} className="text-blue-400" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ivory">استيراد البيانات</p>
              <p className="text-[10px] text-muted-foreground">استعادة نسخة احتياطية</p>
            </div>
          </button>

          <button
            onClick={() => setShowConfirmClear(true)}
            className="w-full glass-card rounded-xl p-4 flex items-center gap-3 hover:border-red-500/30 transition-all"
          >
            <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center">
              <Trash2 size={18} className="text-red-400" />
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-ivory">مسح جميع البيانات</p>
              <p className="text-[10px] text-muted-foreground">حذف كل البيانات المحلية</p>
            </div>
          </button>
        </div>

        <div className="glass-card rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Info size={14} className="text-gold" />
            <h3 className="text-sm font-semibold text-gold">حول التطبيق</h3>
          </div>
          <p className="text-xs text-muted-foreground">Royal POS - النسخة الملكية</p>
          <p className="text-[10px] text-muted-foreground mt-1">نظام نقاط البيع مع تخزين محلي آمن</p>
        </div>
      </div>

      {showConfirmClear && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 animate-fade-in">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowConfirmClear(false)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up text-center">
            <Trash2 size={32} className="text-red-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">تأكيد الحذف</h3>
            <p className="text-xs text-muted-foreground mb-4">سيتم حذف جميع البيانات بشكل نهائي</p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowConfirmClear(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-ivory"
              >
                إلغاء
              </button>
              <button
                onClick={handleClearData}
                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold"
              >
                حذف الكل
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
