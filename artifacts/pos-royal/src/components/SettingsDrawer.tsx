import { X, Type, Maximize2, Store, GitBranch, Phone, PackageCheck } from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import type { Branch } from "../types";
import PrinterManagement from "./PrinterManagement";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  branch: Branch;
  onSwitchBranch: () => void;
}

export default function SettingsDrawer({ open, onClose, branch, onSwitchBranch }: SettingsDrawerProps) {
  const { settings, updateSettings } = useSettings();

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

          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 transition-colors hover:border-gold/40">
            <div className="flex items-start gap-2.5 min-w-0">
              <PackageCheck size={18} className="text-gold shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ivory">البيع عند نفاد المخزون</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  السماح بإتمام البيع حتى لو كان المخزون صفر
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.allowZeroStockSale)}
              onChange={(e) => updateSettings({ allowZeroStockSale: e.target.checked })}
              className="h-4 w-4 shrink-0 mt-1 accent-[#d4af37]"
            />
          </label>

          <PrinterManagement />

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
              <Phone size={16} />
              <span className="text-sm font-semibold">هاتف المتجر</span>
            </div>
            <input
              type="tel"
              value={settings.storePhone}
              onChange={(e) => updateSettings({ storePhone: e.target.value })}
              className="w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
              dir="ltr"
              placeholder="رقم هاتف المتجر"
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
