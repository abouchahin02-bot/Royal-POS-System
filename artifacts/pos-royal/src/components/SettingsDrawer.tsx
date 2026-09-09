import { X, Type, Maximize2, Store, GitBranch, Printer, TestTube2 } from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import type { Branch, Receipt } from "../types";
import { printReceipt } from "./ReceiptPrinter";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  branch: Branch;
  onSwitchBranch: () => void;
}

export default function SettingsDrawer({ open, onClose, branch, onSwitchBranch }: SettingsDrawerProps) {
  const { settings, updateSettings } = useSettings();

  const updatePrinter = (partial: Partial<typeof settings.printer>) => {
    updateSettings({ printer: { ...settings.printer, ...partial } });
  };

  const handleTestPrint = () => {
    const now = Date.now();
    const testReceipt: Receipt = {
      id: `test-${now}`,
      items: [{
        productId: "test-product",
        name: "إيصال تجريبي",
        price: 100,
        cost: 0,
        qty: 1,
      }],
      total: 100,
      profit: 100,
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 100,
      remainingAmount: 0,
      createdAt: now,
    };
    printReceipt(testReceipt, settings);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/60 z-[60] animate-fade-in"
          onClick={onClose}
        />
      )}
      <div
        className={`fixed top-0 right-0 h-full w-[300px] max-w-[85vw] z-[70] glass-card-strong border-l border-gold/30 transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        style={{ direction: "rtl" }}
      >
        <div className="flex items-center justify-between p-4 border-b border-gold/20">
          <h2 className="text-lg font-bold gold-text">الإعدادات</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 space-y-6 overflow-y-auto h-[calc(100%-64px)]">
          <div className="rounded-xl border border-gold/20 bg-gold/5 p-3">
            <div className="flex items-center gap-2 text-gold mb-2">
              <GitBranch size={16} />
              <span className="text-sm font-semibold">الفرع الحالي</span>
            </div>
            <p className="text-sm text-ivory font-bold">{branch.name}</p>
            <button
              onClick={onSwitchBranch}
              className="mt-3 w-full rounded-lg border border-gold/30 py-2 text-xs text-gold hover:bg-gold/10 transition-colors"
            >
              تغيير الفرع
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-gold">
              <Printer size={16} />
              <span className="text-sm font-semibold">إعدادات الطابعة</span>
            </div>
            <input
              type="text"
              value={settings.printer.name}
              onChange={(e) => updatePrinter({ name: e.target.value })}
              placeholder="اسم الطابعة"
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
              dir="rtl"
            />
            <select
              value={settings.printer.paperWidth}
              onChange={(e) => updatePrinter({ paperWidth: e.target.value as typeof settings.printer.paperWidth })}
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
              dir="rtl"
            >
              <option value="58mm" className="bg-charcoal">ورق حراري 58mm</option>
              <option value="80mm" className="bg-charcoal">ورق حراري 80mm</option>
              <option value="A4" className="bg-charcoal">ورق A4</option>
            </select>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 cursor-pointer">
              <span className="text-xs text-ivory">الطباعة تلقائياً بعد البيع</span>
              <input
                type="checkbox"
                checked={settings.printer.autoPrint}
                onChange={(e) => updatePrinter({ autoPrint: e.target.checked })}
                className="accent-gold h-4 w-4"
              />
            </label>
            <p className="text-[10px] leading-5 text-muted-foreground">
              يدعم التطبيق أي طابعة يراها نظام التشغيل، سواء كانت USB أو Bluetooth أو شبكة أو Wi‑Fi.
              اختر الطابعة الفعلية من نافذة الطباعة.
            </p>
            <button
              type="button"
              onClick={handleTestPrint}
              className="w-full rounded-lg border border-gold/30 py-2.5 text-xs text-gold hover:bg-gold/10 transition-colors flex items-center justify-center gap-2"
            >
              <TestTube2 size={14} />
              طباعة صفحة اختبار
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-gold">
              <Store size={16} />
              <span className="text-sm font-semibold">اسم المتجر</span>
            </div>
            <input
              type="text"
              value={settings.storeName}
              onChange={(e) => updateSettings({ storeName: e.target.value })}
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
              dir="rtl"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-gold">
              <span className="text-sm font-semibold">العملة</span>
            </div>
            <input
              type="text"
              value={settings.currency}
              onChange={(e) => updateSettings({ currency: e.target.value })}
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
              dir="rtl"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-gold">
              <Type size={16} />
              <span className="text-sm font-semibold">نوع الخط</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["cairo", "tajawal"] as const).map((font) => (
                <button
                  key={font}
                  onClick={() => updateSettings({ fontFamily: font })}
                  className={`py-2.5 px-3 rounded-lg text-sm transition-all border ${
                    settings.fontFamily === font
                      ? "border-gold bg-gold/10 text-gold"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:border-gold/30"
                  }`}
                  style={{
                    fontFamily: font === "cairo" ? '"Cairo", sans-serif' : '"Tajawal", sans-serif',
                  }}
                >
                  {font === "cairo" ? "Cairo" : "Tajawal"}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-gold">
                <Maximize2 size={16} />
                <span className="text-sm font-semibold">حجم الخط</span>
              </div>
              <span className="text-xs numeric text-muted-foreground">{settings.fontSize}px</span>
            </div>
            <input
              type="range"
              min={12}
              max={20}
              step={1}
              value={settings.fontSize}
              onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
              className="w-full accent-gold h-1.5"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground numeric">
              <span>12</span>
              <span>16</span>
              <span>20</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
