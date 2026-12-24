import { useEffect, useState } from "react";
import {
  X,
  Type,
  Maximize2,
  Store,
  GitBranch,
  Phone,
  PackageCheck,
  Printer,
  ChevronLeft,
  ChevronRight,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import type { AppSettings, Branch } from "../types";
import { getActiveBranchId, getSettings, saveSettings } from "../services/localDB";
import PrinterManagement from "./PrinterManagement";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  branch: Branch;
  onSwitchBranch: () => void;
}

type View = "main" | "store" | "printer";

const titles: Record<View, string> = {
  main: "الإعدادات",
  store: "إعدادات المتجر",
  printer: "إعدادات الطابعة",
};

const fonts = [
  { id: "cairo", label: "Cairo", family: '"Cairo", sans-serif' },
  { id: "tajawal", label: "Tajawal", family: '"Tajawal", sans-serif' },
  { id: "naskh", label: "النسخ", family: '"Royal Naskh", sans-serif' },
  { id: "kufi", label: "الكوفي", family: '"Royal Kufi", sans-serif' },
  { id: "ruqaa", label: "الرقعة", family: '"Royal Ruqaa", sans-serif' },
];

const inputClass =
  "w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50";

export default function SettingsDrawer({
  open,
  onClose,
  branch,
  onSwitchBranch,
}: SettingsDrawerProps) {
  const { settings, updateSettings } = useSettings();
  const [view, setView] = useState<View>("main");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState(settings.inventoryPassword ?? "");

  useEffect(() => {
    if (!open) {
      setView("main");
      setShowPassword(false);
    } else {
      setPasswordInput(settings.inventoryPassword ?? "");
    }
  }, [open, settings.inventoryPassword]);

  const handlePasswordChange = (value: string) => {
    setPasswordInput(value);
    updateSettings({ inventoryPassword: value });

    const branchId = branch.id || getActiveBranchId();
    if (branchId) {
      const current = getSettings(branchId);
      saveSettings({ ...current, inventoryPassword: value }, branchId);
    }

    window.dispatchEvent(
      new CustomEvent("royal-pos:inventory-password-changed", {
        detail: { password: value, branchId },
      }),
    );
  };

  const menu = [
    {
      id: "store" as const,
      label: titles.store,
      hint: "الاسم، الهاتف، العملة، الخط",
      Icon: Store,
    },
    {
      id: "printer" as const,
      label: titles.printer,
      hint: "إضافة الطابعات واختبارها",
      Icon: Printer,
    },
  ];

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
          <div className="flex items-center gap-1">
            {view !== "main" && (
              <button
                onClick={() => setView("main")}
                className="p-1 rounded-lg hover:bg-white/5 text-gold"
                aria-label="رجوع"
              >
                <ChevronRight size={22} />
              </button>
            )}
            <h2 className="text-lg font-bold gold-text">{titles[view]}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
            aria-label="إغلاق"
          >
            <X size={20} />
          </button>
        </div>

        <div key={view} className="p-4 space-y-6 overflow-y-auto h-[calc(100%-64px)]">
          {view === "main" && (
            <>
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
                    <p className="text-sm font-semibold text-ivory">
                      البيع عند نفاد المخزون
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      السماح بإتمام البيع حتى لو كان المخزون صفر
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings.allowZeroStockSale)}
                  onChange={(e) =>
                    updateSettings({ allowZeroStockSale: e.target.checked })
                  }
                  className="h-4 w-4 shrink-0 mt-1 accent-[#d4af37]"
                />
              </label>

              {/* ===== كلمة سر إدارة المخزون ===== */}
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3.5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <Lock size={18} className="text-gold shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">
                      كلمة سر إدارة المخزون
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      عند تعيينها، لن تظهر إدارة المنتجات ولا إجمالي التكلفة والبيع إلا بعد إدخالها
                    </p>
                  </div>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={passwordInput}
                    onChange={(e) => handlePasswordChange(e.target.value)}
                    placeholder="اتركها فارغة لتعطيل القفل"
                    className={`${inputClass} pl-10`}
                    dir="ltr"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                    aria-label="إظهار/إخفاء كلمة السر"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {menu.map(({ id, label, hint, Icon }) => (
                  <button
                    key={id}
                    onClick={() => setView(id)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 text-right transition-colors hover:border-gold/40"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon size={18} className="text-gold shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ivory">{label}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {hint}
                        </p>
                      </div>
                    </div>
                    <ChevronLeft size={18} className="text-gold shrink-0" />
                  </button>
                ))}
              </div>
            </>
          )}

          {view === "printer" && <PrinterManagement />}

          {view === "store" && (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-gold">
                  <Store size={16} />
                  <span className="text-sm font-semibold">اسم المتجر</span>
                </div>
                <input
                  type="text"
                  value={settings.storeName}
                  onChange={(e) => updateSettings({ storeName: e.target.value })}
                  className={inputClass}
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
                  className={inputClass}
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
                  className={inputClass}
                  dir="rtl"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-gold">
                  <Type size={16} />
                  <span className="text-sm font-semibold">نوع الخط</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {fonts.map(({ id, label, family }) => (
                    <button
                      key={id}
                      onClick={() =>
                        updateSettings({
                          fontFamily: id as AppSettings["fontFamily"],
                        })
                      }
                      className={`py-2.5 px-3 rounded-lg text-sm transition-all border ${
                        String(settings.fontFamily) === id
                          ? "border-gold bg-gold/10 text-gold"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:border-gold/30"
                      }`}
                      style={{ fontFamily: family }}
                    >
                      {label}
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
                  <span className="text-xs numeric text-muted-foreground">
                    {settings.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={20}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) =>
                    updateSettings({ fontSize: Number(e.target.value) })
                  }
                  className="w-full accent-gold h-1.5"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground numeric">
                  <span>12</span>
                  <span>16</span>
                  <span>20</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
