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
  Check,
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

  const savedPassword = (settings.inventoryPassword ?? "").trim();
  const isLocked = savedPassword.length > 0;

  // حقول الإدخال
  const [passwordInput, setPasswordInput] = useState("");
  const [confirmInput, setConfirmInput] = useState("");
  const [oldPasswordInput, setOldPasswordInput] = useState("");

  // إظهار/إخفاء كل خانة على حدة
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showOld, setShowOld] = useState(false);

  // وضع القفل الحالي
  const [mode, setMode] = useState<"set" | "change" | "remove" | "idle">("idle");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // إعادة ضبط كل شيء عند فتح/إغلاق الإعدادات أو تغير حالة القفل
  useEffect(() => {
    if (!open) {
      setView("main");
    }
    // إعادة تعيين النماذج والحالة
    setPasswordInput("");
    setConfirmInput("");
    setOldPasswordInput("");
    setShowNew(false);
    setShowConfirm(false);
    setShowOld(false);
    setError("");
    setSuccess("");
    // إذا كان مقفلاً نبدأ بوضع idle حتى يختار المستخدم تغيير أو إلغاء
    setMode("idle");
  }, [open, isLocked]);

  const persistPassword = (value: string) => {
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

  const resetFields = () => {
    setPasswordInput("");
    setConfirmInput("");
    setOldPasswordInput("");
    setShowNew(false);
    setShowConfirm(false);
    setShowOld(false);
  };

  const handleLock = () => {
    setError("");
    setSuccess("");
    if (passwordInput.trim().length < 1) {
      setError("أدخل كلمة سر أولاً");
      return;
    }
    if (passwordInput.trim() !== confirmInput.trim()) {
      setError("كلمة السر وتأكيد كلمة السر غير متطابقين");
      return;
    }
    persistPassword(passwordInput.trim());
    resetFields();
    setMode("idle");
    setSuccess("تم قفل إدارة المخزون بنجاح. احتفظ بكلمة السر!");
  };

  const handleChangePassword = () => {
    setError("");
    setSuccess("");
    if (oldPasswordInput.trim() !== savedPassword) {
      setError("كلمة السر الحالية غير صحيحة");
      return;
    }
    if (passwordInput.trim().length < 1) {
      setError("أدخل كلمة السر الجديدة");
      return;
    }
    if (passwordInput.trim() !== confirmInput.trim()) {
      setError("كلمة السر الجديدة وتأكيدها غير متطابقين");
      return;
    }
    persistPassword(passwordInput.trim());
    resetFields();
    setMode("idle");
    setSuccess("تم تغيير كلمة السر بنجاح");
  };

  const handleRemoveLock = () => {
    setError("");
    setSuccess("");
    if (oldPasswordInput.trim() !== savedPassword) {
      setError("كلمة السر الحالية غير صحيحة");
      return;
    }
    persistPassword("");
    resetFields();
    setMode("idle");
    setSuccess("تم إلغاء القفل");
  };

  const menu = [
    { id: "store" as const, label: titles.store, hint: "الاسم، الهاتف، العملة، الخط", Icon: Store },
    { id: "printer" as const, label: titles.printer, hint: "إضافة الطابعات واختبارها", Icon: Printer },
  ];

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/60 z-[60] animate-fade-in" onClick={onClose} />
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
              <button onClick={() => setView("main")} className="p-1 rounded-lg hover:bg-white/5 text-gold" aria-label="رجوع">
                <ChevronRight size={22} />
              </button>
            )}
            <h2 className="text-lg font-bold gold-text">{titles[view]}</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground" aria-label="إغلاق">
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
                <button onClick={onSwitchBranch} className="mt-3 w-full rounded-lg border border-gold/30 py-2 text-xs text-gold hover:bg-gold/10 transition-colors">
                  تغيير الفرع
                </button>
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 transition-colors hover:border-gold/40">
                <div className="flex items-start gap-2.5 min-w-0">
                  <PackageCheck size={18} className="text-gold shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">البيع عند نفاد المخزون</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">السماح بإتمام البيع حتى لو كان المخزون صفر</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings.allowZeroStockSale)}
                  onChange={(e) => updateSettings({ allowZeroStockSale: e.target.checked })}
                  className="h-4 w-4 shrink-0 mt-1 accent-[#d4af37]"
                />
              </label>

              {/* ===== إدارة قفل المخزون ===== */}
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3.5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <Lock size={18} className={isLocked ? "text-emerald-400 shrink-0" : "text-gold shrink-0"} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">قفل إدارة المخزون</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {isLocked
                        ? "إدارة المنتجات وإجمالي التكلفة والبيع مقفلة حالياً"
                        : "عند تعيين كلمة سر، ستُقفل إدارة المنتجات وإجمالي التكلفة والبيع"}
                    </p>
                  </div>
                </div>

                {!isLocked ? (
                  <>
                    {/* تعيين كلمة سر لأول مرة */}
                    <div className="relative">
                      <input
                        type={showNew ? "text" : "password"}
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          setError("");
                          setSuccess("");
                        }}
                        placeholder="كلمة السر"
                        className={`${inputClass} pl-10`}
                        dir="ltr"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                        aria-label="إظهار/إخفاء"
                      >
                        {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showConfirm ? "text" : "password"}
                        value={confirmInput}
                        onChange={(e) => {
                          setConfirmInput(e.target.value);
                          setError("");
                          setSuccess("");
                        }}
                        placeholder="تأكيد كلمة السر"
                        className={`${inputClass} pl-10`}
                        dir="ltr"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                        aria-label="إظهار/إخفاء"
                      >
                        {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {error && <p className="text-[11px] text-red-400">{error}</p>}
                    {success && (
                      <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                        <Check size={12} /> {success}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleLock}
                      className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Lock size={14} />
                      تأكيد كلمة السر والقفل
                    </button>
                    <p className="text-[10px] text-amber-400/90 leading-5">
                      ⚠️ احتفظ بكلمة السر في مكان آمن. في حال نسيانها لن تتمكن من فتح الإدارة، ولا يمكن إزالة القفل إلا بإعادة تثبيت التطبيق من جديد.
                    </p>
                  </>
                ) : (
                  <>
                    {/* أزرار اختيار الوضع */}
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-white/5 border border-gold/15">
                      <button
                        type="button"
                        onClick={() => {
                          setMode(mode === "change" ? "idle" : "change");
                          resetFields();
                          setError("");
                          setSuccess("");
                        }}
                        className={`py-1.5 rounded-md text-[11px] font-bold ${
                          mode === "change" ? "gold-gradient text-black" : "text-muted-foreground"
                        }`}
                      >
                        تغيير كلمة السر
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode(mode === "remove" ? "idle" : "remove");
                          resetFields();
                          setError("");
                          setSuccess("");
                        }}
                        className={`py-1.5 rounded-md text-[11px] font-bold ${
                          mode === "remove" ? "bg-red-500/20 text-red-300" : "text-muted-foreground"
                        }`}
                      >
                        إلغاء القفل
                      </button>
                    </div>

                    {mode === "change" && (
                      <>
                        <div className="relative">
                          <input
                            type={showOld ? "text" : "password"}
                            value={oldPasswordInput}
                            onChange={(e) => {
                              setOldPasswordInput(e.target.value);
                              setError("");
                              setSuccess("");
                            }}
                            placeholder="كلمة السر الحالية"
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowOld((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                            aria-label="إظهار/إخفاء"
                          >
                            {showOld ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showNew ? "text" : "password"}
                            value={passwordInput}
                            onChange={(e) => {
                              setPasswordInput(e.target.value);
                              setError("");
                              setSuccess("");
                            }}
                            placeholder="كلمة السر الجديدة"
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNew((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                            aria-label="إظهار/إخفاء"
                          >
                            {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showConfirm ? "text" : "password"}
                            value={confirmInput}
                            onChange={(e) => {
                              setConfirmInput(e.target.value);
                              setError("");
                              setSuccess("");
                            }}
                            placeholder="تأكيد كلمة السر الجديدة"
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirm((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                            aria-label="إظهار/إخفاء"
                          >
                            {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {error && <p className="text-[11px] text-red-400">{error}</p>}
                        {success && (
                          <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                            <Check size={12} /> {success}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={handleChangePassword}
                          className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold"
                        >
                          تغيير كلمة السر
                        </button>
                      </>
                    )}

                    {mode === "remove" && (
                      <>
                        <div className="relative">
                          <input
                            type={showOld ? "text" : "password"}
                            value={oldPasswordInput}
                            onChange={(e) => {
                              setOldPasswordInput(e.target.value);
                              setError("");
                              setSuccess("");
                            }}
                            placeholder="كلمة السر الحالية"
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowOld((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                            aria-label="إظهار/إخفاء"
                          >
                            {showOld ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {error && <p className="text-[11px] text-red-400">{error}</p>}
                        {success && (
                          <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                            <Check size={12} /> {success}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={handleRemoveLock}
                          className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-400/30 text-red-300 text-xs font-bold"
                        >
                          تأكيد إلغاء القفل
                        </button>
                      </>
                    )}

                    {mode === "idle" && (error || success) && (
                      <>
                        {error && <p className="text-[11px] text-red-400">{error}</p>}
                        {success && (
                          <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                            <Check size={12} /> {success}
                          </p>
                        )}
                      </>
                    )}
                  </>
                )}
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
                        <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>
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
                      onClick={() => updateSettings({ fontFamily: id as AppSettings["fontFamily"] })}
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
            </>
          )}
        </div>
      </div>
    </>
  );
}
