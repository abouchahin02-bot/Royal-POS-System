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
  Volume2,
  Play,
  BarChart3,
  Palette,
  Globe,
  Database,
  Download,
  Upload,
  Trash2,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";
import type { AppSettings, Branch } from "../types";
import { FONT_FAMILIES } from "../types";
import {
  getActiveBranchId,
  getCategories,
  getReceipts,
  getSettings,
  saveCategories,
  saveReceipts,
  saveSettings,
} from "../services/localDB";
import PrinterManagement from "./PrinterManagement";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  branch: Branch;
  onSwitchBranch: () => void;
}

type View = "main" | "general" | "printer" | "store" | "sounds" | "themes" | "language" | "data";

const fonts: { id: AppSettings["fontFamily"]; label: string }[] = [
  { id: "cairo", label: "Cairo" },
  { id: "tajawal", label: "Tajawal" },
  { id: "naskh", label: "النسخ / Naskh" },
  { id: "kufi", label: "الكوفي / Kufi" },
  { id: "ruqaa", label: "الرقعة / Ruqaa" },
];

const themes: {
  id: NonNullable<AppSettings["appTheme"]>;
  labelAr: string;
  labelEn: string;
  preview: string;
}[] = [
  { id: "green", labelAr: "الأخضر الملكي (الافتراضي)", labelEn: "Royal Green (Default)", preview: "linear-gradient(135deg,#14684c,#0b4632,#06291e)" },
  { id: "navy", labelAr: "الكحلي الملكي", labelEn: "Royal Navy", preview: "linear-gradient(135deg,#1d4a8a,#102c59,#07162f)" },
  { id: "maroon", labelAr: "العنابي الملكي", labelEn: "Royal Maroon", preview: "linear-gradient(135deg,#8a2341,#5a1129,#2e0714)" },
  { id: "black", labelAr: "الأسود الفاخر", labelEn: "Luxury Black", preview: "linear-gradient(135deg,#222222,#0d0d0d,#000000)" },
  { id: "cream", labelAr: "الكريمي الفاتح", labelEn: "Light Cream", preview: "linear-gradient(135deg,#fffaf0,#f4e6c4,#e6cf9c)" },
];

const FOUND_SOUND_STORAGE_KEY = "royal_pos_scan_found_sound_v1";
const NEW_SOUND_STORAGE_KEY = "royal_pos_scan_new_sound_v1";

const SOUND_FILES = [
  { file: "03_double_beep.mp3", labelAr: "صفير مزدوج", labelEn: "Double Beep", descAr: "نغمة قصيرة مزدوجة كلاسيكية", descEn: "Classic short double beep" },
  { file: "04_succes_montant.mp3", labelAr: "نجاح / صاعد", labelEn: "Success / Rising", descAr: "نغمة نجاح واضحة", descEn: "Clear success tone" },
  { file: "06_caisse.mp3", labelAr: "جرس الصندوق", labelEn: "Cash Register", descAr: "صوت الكاشير الكلاسيكي", descEn: "Classic cashier sound" },
  { file: "09_erreur.mp3", labelAr: "خطأ / تنبيه", labelEn: "Error / Alert", descAr: "نغمة تحذير أو خطأ", descEn: "Warning or error tone" },
  { file: "10_produit_inconnu.mp3", labelAr: "منتج غير معروف", labelEn: "Unknown Product", descAr: "تنبيه المادة غير المسجلة", descEn: "Unregistered product alert" },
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
  const { language, setLanguage, t } = useLanguage();
  const [view, setView] = useState<View>("main");

  // ✅ حالة تأكيد مسح البيانات
  const [showConfirmClear, setShowConfirmClear] = useState(false);

  const titles: Record<View, string> = {
    main: t("الإعدادات", "Settings"),
    store: t("إعدادات المتجر", "Store Settings"),
    general: t("إعدادات عامة", "General Settings"),
    printer: t("إعدادات الطابعة", "Printer Settings"),
    sounds: t("إعدادات صوت الماسح", "Scanner Sounds"),
    themes: t("الثيمات", "Themes"),
    language: t("اللغة", "Language"),
    data: t("البيانات", "Data"),
  };

  const savedPassword = (settings.inventoryPassword ?? "").trim();
  const isLocked = savedPassword.length > 0;

  const [passwordInput, setPasswordInput] = useState("");
  const [confirmInput, setConfirmInput] = useState("");
  const [oldPasswordInput, setOldPasswordInput] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [mode, setMode] = useState<"set" | "change" | "remove" | "idle">("idle");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const savedReportsPassword = (settings.reportsPassword ?? "").trim();
  const isReportsLocked = savedReportsPassword.length > 0;
  const [reportsPasswordInput, setReportsPasswordInput] = useState("");
  const [reportsConfirmInput, setReportsConfirmInput] = useState("");
  const [reportsOldPasswordInput, setReportsOldPasswordInput] = useState("");
  const [reportsMode, setReportsMode] = useState<"set" | "change" | "remove" | "idle">("idle");
  const [reportsError, setReportsError] = useState("");
  const [reportsSuccess, setReportsSuccess] = useState("");
  const [showReportsNew, setShowReportsNew] = useState(false);
  const [showReportsConfirm, setShowReportsConfirm] = useState(false);
  const [showReportsOld, setShowReportsOld] = useState(false);

  const [foundSoundFile, setFoundSoundFile] = useState<string>(() => {
    try {
      const s = window.localStorage.getItem(FOUND_SOUND_STORAGE_KEY);
      if (s && SOUND_FILES.some((x) => x.file === s)) return s;
    } catch {}
    return "03_double_beep.mp3";
  });
  const [newSoundFile, setNewSoundFile] = useState<string>(() => {
    try {
      const s = window.localStorage.getItem(NEW_SOUND_STORAGE_KEY);
      if (s && SOUND_FILES.some((x) => x.file === s)) return s;
    } catch {}
    return "10_produit_inconnu.mp3";
  });
  const [soundTab, setSoundTab] = useState<"found" | "new">("found");

  useEffect(() => {
    if (!open) setView("main");
    setPasswordInput("");
    setConfirmInput("");
    setOldPasswordInput("");
    setShowNew(false);
    setShowConfirm(false);
    setShowOld(false);
    setError("");
    setSuccess("");
    setMode("idle");
    setReportsPasswordInput("");
    setReportsConfirmInput("");
    setReportsOldPasswordInput("");
    setShowReportsNew(false);
    setShowReportsConfirm(false);
    setShowReportsOld(false);
    setReportsError("");
    setReportsSuccess("");
    setReportsMode("idle");
  }, [open, isLocked, isReportsLocked]);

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

  const persistReportsPassword = (value: string) => {
    updateSettings({ reportsPassword: value });
    const branchId = branch.id || getActiveBranchId();
    if (branchId) {
      const current = getSettings(branchId);
      saveSettings({ ...current, reportsPassword: value }, branchId);
    }
    window.dispatchEvent(
      new CustomEvent("royal-pos:reports-password-changed", {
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

  const resetReportsFields = () => {
    setReportsPasswordInput("");
    setReportsConfirmInput("");
    setReportsOldPasswordInput("");
    setShowReportsNew(false);
    setShowReportsConfirm(false);
    setShowReportsOld(false);
  };

  const handleLock = () => {
    setError("");
    setSuccess("");
    if (passwordInput.trim().length < 1) {
      setError(t("أدخل كلمة سر أولاً", "Enter a password first"));
      return;
    }
    if (passwordInput.trim() !== confirmInput.trim()) {
      setError(t("كلمة السر وتأكيد كلمة السر غير متطابقين", "Password and confirmation do not match"));
      return;
    }
    persistPassword(passwordInput.trim());
    resetFields();
    setMode("idle");
    setSuccess(t("تم قفل إدارة المخزون بنجاح. احتفظ بكلمة السر!", "Inventory management locked successfully. Keep your password!"));
  };

  const handleChangePassword = () => {
    setError("");
    setSuccess("");
    if (oldPasswordInput.trim() !== savedPassword) {
      setError(t("كلمة السر الحالية غير صحيحة", "Current password is incorrect"));
      return;
    }
    if (passwordInput.trim().length < 1) {
      setError(t("أدخل كلمة السر الجديدة", "Enter the new password"));
      return;
    }
    if (passwordInput.trim() !== confirmInput.trim()) {
      setError(t("كلمة السر الجديدة وتأكيدها غير متطابقين", "New password and confirmation do not match"));
      return;
    }
    persistPassword(passwordInput.trim());
    resetFields();
    setMode("idle");
    setSuccess(t("تم تغيير كلمة السر بنجاح", "Password changed successfully"));
  };

  const handleRemoveLock = () => {
    setError("");
    setSuccess("");
    if (oldPasswordInput.trim() !== savedPassword) {
      setError(t("كلمة السر الحالية غير صحيحة", "Current password is incorrect"));
      return;
    }
    persistPassword("");
    resetFields();
    setMode("idle");
    setSuccess(t("تم إلغاء القفل", "Lock removed"));
  };

  const handleReportsLock = () => {
    setReportsError("");
    setReportsSuccess("");
    if (reportsPasswordInput.trim().length < 1) {
      setReportsError(t("أدخل كلمة سر أولاً", "Enter a password first"));
      return;
    }
    if (reportsPasswordInput.trim() !== reportsConfirmInput.trim()) {
      setReportsError(t("كلمة السر وتأكيد كلمة السر غير متطابقين", "Password and confirmation do not match"));
      return;
    }
    persistReportsPassword(reportsPasswordInput.trim());
    resetReportsFields();
    setReportsMode("idle");
    setReportsSuccess(t("تم قفل صفحة التقارير بنجاح", "Reports page locked successfully"));
  };

  const handleReportsChangePassword = () => {
    setReportsError("");
    setReportsSuccess("");
    if (reportsOldPasswordInput.trim() !== savedReportsPassword) {
      setReportsError(t("كلمة السر الحالية غير صحيحة", "Current password is incorrect"));
      return;
    }
    if (reportsPasswordInput.trim().length < 1) {
      setReportsError(t("أدخل كلمة السر الجديدة", "Enter the new password"));
      return;
    }
    if (reportsPasswordInput.trim() !== reportsConfirmInput.trim()) {
      setReportsError(t("كلمة السر الجديدة وتأكيدها غير متطابقين", "New password and confirmation do not match"));
      return;
    }
    persistReportsPassword(reportsPasswordInput.trim());
    resetReportsFields();
    setReportsMode("idle");
    setReportsSuccess(t("تم تغيير كلمة سر التقارير", "Reports password changed"));
  };

  const handleReportsRemoveLock = () => {
    setReportsError("");
    setReportsSuccess("");
    if (reportsOldPasswordInput.trim() !== savedReportsPassword) {
      setReportsError(t("كلمة السر الحالية غير صحيحة", "Current password is incorrect"));
      return;
    }
    persistReportsPassword("");
    resetReportsFields();
    setReportsMode("idle");
    setReportsSuccess(t("تم إلغاء قفل التقارير", "Reports lock removed"));
  };

  const chooseFoundSound = (file: string) => {
    setFoundSoundFile(file);
    try { window.localStorage.setItem(FOUND_SOUND_STORAGE_KEY, file); } catch {}
    window.dispatchEvent(
      new CustomEvent("royal-pos:scan-sound-changed", { detail: { kind: "found", file } }),
    );
  };

  const chooseNewSound = (file: string) => {
    setNewSoundFile(file);
    try { window.localStorage.setItem(NEW_SOUND_STORAGE_KEY, file); } catch {}
    window.dispatchEvent(
      new CustomEvent("royal-pos:scan-sound-changed", { detail: { kind: "new", file } }),
    );
  };

  // ✅ دوال البيانات
  const handleExportData = () => {
    const branchId = branch.id || getActiveBranchId() || "";
    const categories = branchId ? getCategories(branchId) : [];
    const receipts = branchId ? getReceipts(branchId) : [];
    const data = { categories, receipts, settings: getSettings(branchId), exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `royal-pos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const branchId = branch.id || getActiveBranchId() || "";
        if (branchId && data.categories) saveCategories(data.categories, branchId);
        if (branchId && data.receipts) saveReceipts(data.receipts, branchId);
        window.dispatchEvent(new CustomEvent("royal-pos:categories-changed"));
        window.dispatchEvent(new CustomEvent("royal-pos:receipts-changed"));
        alert(t("تم استيراد البيانات بنجاح", "Data imported successfully"));
      } catch {
        alert(t("ملف غير صالح", "Invalid file"));
      }
    };
    input.click();
  };

  const handleClearData = () => {
    const branchId = branch.id || getActiveBranchId() || "";
    if (branchId) {
      saveCategories([], branchId);
      saveReceipts([], branchId);
    }
    window.dispatchEvent(new CustomEvent("royal-pos:categories-changed"));
    window.dispatchEvent(new CustomEvent("royal-pos:receipts-changed"));
    setShowConfirmClear(false);
  };

  const menu = [
    {
      id: "store" as const,
      label: titles.store,
      hint: t("البيع عند نفاد المخزون، قفل المخزون، قفل التقارير", "Sell on zero stock, inventory lock, reports lock"),
      Icon: Store,
    },
    {
      id: "general" as const,
      label: titles.general,
      hint: t("الاسم، الهاتف، العملة، الخط، صوت الماسح", "Name, phone, currency, font, scanner sound"),
      Icon: GitBranch,
    },
    {
      id: "themes" as const,
      label: titles.themes,
      hint: t("تغيير ألوان ومظهر التطبيق", "Change app colors and appearance"),
      Icon: Palette,
    },
    {
      id: "language" as const,
      label: titles.language,
      hint: t("تبديل لغة التطبيق بين العربية والإنجليزية", "Switch app language between Arabic and English"),
      Icon: Globe,
    },
    {
      id: "printer" as const,
      label: titles.printer,
      hint: t("إضافة الطابعات واختبارها", "Add and test printers"),
      Icon: Printer,
    },
    // ✅ قسم البيانات تحت إعدادات الطابعة
    {
      id: "data" as const,
      label: titles.data,
      hint: t("تصدير، استيراد، ومسح البيانات", "Export, import, and clear data"),
      Icon: Database,
    },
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
        style={{ direction: language === "ar" ? "rtl" : "ltr" }}
      >
        <div className="flex items-center justify-between p-4 border-b border-gold/20">
          <div className="flex items-center gap-1">
            {view !== "main" && (
              <button
                onClick={() => setView("main")}
                className="p-1 rounded-lg hover:bg-white/5 text-gold"
                aria-label="Back"
              >
                <ChevronRight size={22} />
              </button>
            )}
            <h2 className="text-lg font-bold gold-text">{titles[view]}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div key={view} className="p-4 space-y-6 overflow-y-auto h-[calc(100%-64px)]">
          {view === "main" && (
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
          )}

          {view === "store" && (
            <>
              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 transition-colors hover:border-gold/40">
                <div className="flex items-start gap-2.5 min-w-0">
                  <PackageCheck size={18} className="text-gold shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">
                      {t("البيع عند نفاد المخزون", "Sell on zero stock")}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("السماح بإتمام البيع حتى لو كان المخزون صفر", "Allow selling even when stock is zero")}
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

              {/* Inventory lock */}
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3.5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <Lock
                    size={18}
                    className={isLocked ? "text-emerald-400 shrink-0" : "text-gold shrink-0"}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">{t("قفل إدارة المخزون", "Lock inventory management")}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {isLocked
                        ? t("إدارة المنتجات وإجمالي التكلفة والبيع مقفلة حالياً", "Products management and totals are currently locked")
                        : t("عند تعيين كلمة سر، ستُقفل إدارة المنتجات وإجمالي التكلفة والبيع", "Setting a password locks products management and totals")}
                    </p>
                  </div>
                </div>

                {!isLocked ? (
                  <>
                    <div className="relative">
                      <input
                        type={showNew ? "text" : "password"}
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          setError("");
                          setSuccess("");
                        }}
                        placeholder={t("كلمة السر", "Password")}
                        className={`${inputClass} pl-10`}
                        dir="ltr"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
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
                        placeholder={t("تأكيد كلمة السر", "Confirm password")}
                        className={`${inputClass} pl-10`}
                        dir="ltr"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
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
                      {t("تأكيد كلمة السر والقفل", "Confirm password and lock")}
                    </button>
                  </>
                ) : (
                  <>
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
                        {t("تغيير كلمة السر", "Change password")}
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
                        {t("إلغاء القفل", "Remove lock")}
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
                            placeholder={t("كلمة السر الحالية", "Current password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowOld((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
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
                            placeholder={t("كلمة السر الجديدة", "New password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNew((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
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
                            placeholder={t("تأكيد كلمة السر الجديدة", "Confirm new password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirm((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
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
                          {t("تغيير كلمة السر", "Change password")}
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
                            placeholder={t("كلمة السر الحالية", "Current password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowOld((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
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
                          {t("تأكيد إلغاء القفل", "Confirm unlock")}
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>

              {/* Reports lock */}
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3.5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <BarChart3
                    size={18}
                    className={isReportsLocked ? "text-emerald-400 shrink-0" : "text-gold shrink-0"}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">{t("قفل صفحة التقارير", "Lock reports page")}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {isReportsLocked
                        ? t("صفحة التقارير محمية بكلمة سر حالياً", "Reports page is password protected")
                        : t("عند تعيين كلمة سر، لن تُفتح صفحة التقارير إلا بعد إدخالها", "Setting a password protects the reports page")}
                    </p>
                  </div>
                </div>

                {!isReportsLocked ? (
                  <>
                    <div className="relative">
                      <input
                        type={showReportsNew ? "text" : "password"}
                        value={reportsPasswordInput}
                        onChange={(e) => {
                          setReportsPasswordInput(e.target.value);
                          setReportsError("");
                          setReportsSuccess("");
                        }}
                        placeholder={t("كلمة السر", "Password")}
                        className={`${inputClass} pl-10`}
                        dir="ltr"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowReportsNew((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                      >
                        {showReportsNew ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showReportsConfirm ? "text" : "password"}
                        value={reportsConfirmInput}
                        onChange={(e) => {
                          setReportsConfirmInput(e.target.value);
                          setReportsError("");
                          setReportsSuccess("");
                        }}
                        placeholder={t("تأكيد كلمة السر", "Confirm password")}
                        className={`${inputClass} pl-10`}
                        dir="ltr"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowReportsConfirm((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                      >
                        {showReportsConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {reportsError && <p className="text-[11px] text-red-400">{reportsError}</p>}
                    {reportsSuccess && (
                      <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                        <Check size={12} /> {reportsSuccess}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleReportsLock}
                      className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Lock size={14} />
                      {t("تأكيد كلمة السر والقفل", "Confirm password and lock")}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-white/5 border border-gold/15">
                      <button
                        type="button"
                        onClick={() => {
                          setReportsMode(reportsMode === "change" ? "idle" : "change");
                          resetReportsFields();
                          setReportsError("");
                          setReportsSuccess("");
                        }}
                        className={`py-1.5 rounded-md text-[11px] font-bold ${
                          reportsMode === "change"
                            ? "gold-gradient text-black"
                            : "text-muted-foreground"
                        }`}
                      >
                        {t("تغيير كلمة السر", "Change password")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReportsMode(reportsMode === "remove" ? "idle" : "remove");
                          resetReportsFields();
                          setReportsError("");
                          setReportsSuccess("");
                        }}
                        className={`py-1.5 rounded-md text-[11px] font-bold ${
                          reportsMode === "remove"
                            ? "bg-red-500/20 text-red-300"
                            : "text-muted-foreground"
                        }`}
                      >
                        {t("إلغاء القفل", "Remove lock")}
                      </button>
                    </div>

                    {reportsMode === "change" && (
                      <>
                        <div className="relative">
                          <input
                            type={showReportsOld ? "text" : "password"}
                            value={reportsOldPasswordInput}
                            onChange={(e) => {
                              setReportsOldPasswordInput(e.target.value);
                              setReportsError("");
                              setReportsSuccess("");
                            }}
                            placeholder={t("كلمة السر الحالية", "Current password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                          />
                          <button
                            type="button"
                            onClick={() => setShowReportsOld((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                          >
                            {showReportsOld ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showReportsNew ? "text" : "password"}
                            value={reportsPasswordInput}
                            onChange={(e) => {
                              setReportsPasswordInput(e.target.value);
                              setReportsError("");
                              setReportsSuccess("");
                            }}
                            placeholder={t("كلمة السر الجديدة", "New password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                          />
                          <button
                            type="button"
                            onClick={() => setShowReportsNew((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                          >
                            {showReportsNew ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type={showReportsConfirm ? "text" : "password"}
                            value={reportsConfirmInput}
                            onChange={(e) => {
                              setReportsConfirmInput(e.target.value);
                              setReportsError("");
                              setReportsSuccess("");
                            }}
                            placeholder={t("تأكيد كلمة السر الجديدة", "Confirm new password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                          />
                          <button
                            type="button"
                            onClick={() => setShowReportsConfirm((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                          >
                            {showReportsConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {reportsError && <p className="text-[11px] text-red-400">{reportsError}</p>}
                        {reportsSuccess && (
                          <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                            <Check size={12} /> {reportsSuccess}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={handleReportsChangePassword}
                          className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold"
                        >
                          {t("تغيير كلمة السر", "Change password")}
                        </button>
                      </>
                    )}

                    {reportsMode === "remove" && (
                      <>
                        <div className="relative">
                          <input
                            type={showReportsOld ? "text" : "password"}
                            value={reportsOldPasswordInput}
                            onChange={(e) => {
                              setReportsOldPasswordInput(e.target.value);
                              setReportsError("");
                              setReportsSuccess("");
                            }}
                            placeholder={t("كلمة السر الحالية", "Current password")}
                            className={`${inputClass} pl-10`}
                            dir="ltr"
                          />
                          <button
                            type="button"
                            onClick={() => setShowReportsOld((v) => !v)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
                          >
                            {showReportsOld ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {reportsError && <p className="text-[11px] text-red-400">{reportsError}</p>}
                        {reportsSuccess && (
                          <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                            <Check size={12} /> {reportsSuccess}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={handleReportsRemoveLock}
                          className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-400/30 text-red-300 text-xs font-bold"
                        >
                          {t("تأكيد إلغاء القفل", "Confirm unlock")}
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {view === "general" && (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-gold">
                  <Store size={16} />
                  <span className="text-sm font-semibold">{t("اسم المتجر", "Store name")}</span>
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
                  <span className="text-sm font-semibold">{t("هاتف المتجر", "Store phone")}</span>
                </div>
                <input
                  type="tel"
                  value={settings.storePhone}
                  onChange={(e) => updateSettings({ storePhone: e.target.value })}
                  className={inputClass}
                  dir="ltr"
                  placeholder={t("رقم هاتف المتجر", "Store phone number")}
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-gold">
                  <span className="text-sm font-semibold">{t("العملة", "Currency")}</span>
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
                  <span className="text-sm font-semibold">{t("نوع الخط", "Font type")}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {fonts.map(({ id, label }) => (
                    <button
                      key={id}
                      onClick={() => updateSettings({ fontFamily: id })}
                      className={`py-2.5 px-3 rounded-lg text-sm transition-all border ${
                        String(settings.fontFamily) === id
                          ? "border-gold bg-gold/10 text-gold"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:border-gold/30"
                      }`}
                      style={{ fontFamily: FONT_FAMILIES[id] }}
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
                    <span className="text-sm font-semibold">{t("حجم خط المنتجات", "Products font size")}</span>
                  </div>
                  <span className="text-xs numeric text-muted-foreground">
                    {settings.productsFontSize ?? settings.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={22}
                  step={1}
                  value={settings.productsFontSize ?? settings.fontSize}
                  onChange={(e) =>
                    updateSettings({ productsFontSize: Number(e.target.value) })
                  }
                  className="w-full accent-gold h-1.5"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground numeric">
                  <span>12</span>
                  <span>17</span>
                  <span>22</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-gold">
                    <Maximize2 size={16} />
                    <span className="text-sm font-semibold">{t("حجم خط الأزرار", "Buttons font size")}</span>
                  </div>
                  <span className="text-xs numeric text-muted-foreground">
                    {settings.buttonsFontSize ?? settings.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={20}
                  step={1}
                  value={settings.buttonsFontSize ?? settings.fontSize}
                  onChange={(e) =>
                    updateSettings({ buttonsFontSize: Number(e.target.value) })
                  }
                  className="w-full accent-gold h-1.5"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground numeric">
                  <span>12</span>
                  <span>16</span>
                  <span>20</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setView("sounds")}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 text-right transition-colors hover:border-gold/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Volume2 size={18} className="text-gold shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">{t("إعدادات صوت الماسح", "Scanner sound settings")}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("اختيار نغمات المسح للمنتج المسجل وغير المسجل", "Choose scanner sounds for known/unknown products")}
                    </p>
                  </div>
                </div>
                <ChevronLeft size={18} className="text-gold shrink-0" />
              </button>
            </>
          )}

          {view === "themes" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {t("اختر مظهر التطبيق المفضل لديك", "Choose your preferred app theme")}
              </p>
              <div className="space-y-2">
                {themes.map((th) => {
                  const current = (settings.appTheme || "green") === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => updateSettings({ appTheme: th.id })}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-right transition-all ${
                        current
                          ? "border-gold bg-gold/10"
                          : "border-white/10 bg-white/5 hover:border-gold/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-9 w-9 rounded-lg border border-white/20 shrink-0 shadow-inner"
                          style={{ background: th.preview }}
                        />
                        <span className="text-sm font-semibold text-ivory truncate">
                          {t(th.labelAr, th.labelEn)}
                        </span>
                      </div>
                      {current && <Check size={16} className="text-gold shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {view === "language" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {t("اختر لغة التطبيق", "Choose app language")}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage("ar")}
                  className={`py-3 rounded-xl border text-sm font-bold transition ${
                    language === "ar"
                      ? "border-gold bg-gold/10 text-gold"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:border-gold/40"
                  }`}
                >
                  العربية
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={`py-3 rounded-xl border text-sm font-bold transition ${
                    language === "en"
                      ? "border-gold bg-gold/10 text-gold"
                      : "border-white/10 bg-white/5 text-muted-foreground hover:border-gold/40"
                  }`}
                >
                  English
                </button>
              </div>
            </div>
          )}

          {view === "sounds" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/5 border border-gold/15">
                <button
                  type="button"
                  onClick={() => setSoundTab("found")}
                  className={`py-2 rounded-lg text-xs font-bold ${
                    soundTab === "found" ? "gold-gradient text-black" : "text-muted-foreground"
                  }`}
                >
                  {t("المادة المسجلة", "Known product")}
                </button>
                <button
                  type="button"
                  onClick={() => setSoundTab("new")}
                  className={`py-2 rounded-lg text-xs font-bold ${
                    soundTab === "new" ? "gold-gradient text-black" : "text-muted-foreground"
                  }`}
                >
                  {t("المادة غير المسجلة", "Unknown product")}
                </button>
              </div>

              <div className="space-y-2 max-h-[52vh] overflow-y-auto">
                {SOUND_FILES.map((sound) => {
                  const currentFile = soundTab === "found" ? foundSoundFile : newSoundFile;
                  const isSelected = currentFile === sound.file;
                  return (
                    <div
                      key={sound.file}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                        isSelected
                          ? "border-gold bg-gold/10"
                          : "border-white/10 bg-white/[0.03]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          soundTab === "found"
                            ? chooseFoundSound(sound.file)
                            : chooseNewSound(sound.file)
                        }
                        className="flex-1 text-right min-w-0"
                      >
                        <p className="text-xs font-bold text-ivory">{t(sound.labelAr, sound.labelEn)}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {t(sound.descAr, sound.descEn)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const audio = new Audio(
                              new URL(sound.file, window.location.href).href,
                            );
                            audio.volume = 1;
                            void audio.play().catch(() => {});
                          } catch {}
                        }}
                        className="shrink-0 rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1.5 text-[10px] font-bold text-gold flex items-center gap-1"
                      >
                        <Play size={11} /> {t("تجربة", "Test")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "printer" && <PrinterManagement />}

          {/* ✅ قسم البيانات: تصدير / استيراد / مسح */}
          {view === "data" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {t("إدارة النسخ الاحتياطي والبيانات المحلية", "Manage backup and local data")}
              </p>

              <button
                type="button"
                onClick={handleExportData}
                className="w-full flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-right hover:border-gold/30 transition-all"
              >
                <div className="w-9 h-9 rounded-lg bg-green-500/10 flex items-center justify-center shrink-0">
                  <Download size={17} className="text-green-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ivory">{t("تصدير البيانات", "Export Data")}</p>
                  <p className="text-[10px] text-muted-foreground">{t("حفظ نسخة احتياطية", "Save backup")}</p>
                </div>
              </button>

              <button
                type="button"
                onClick={handleImportData}
                className="w-full flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-right hover:border-gold/30 transition-all"
              >
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                  <Upload size={17} className="text-blue-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ivory">{t("استيراد البيانات", "Import Data")}</p>
                  <p className="text-[10px] text-muted-foreground">{t("استعادة نسخة احتياطية", "Restore backup")}</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowConfirmClear(true)}
                className="w-full flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-right hover:border-red-500/40 transition-all"
              >
                <div className="w-9 h-9 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0">
                  <Trash2 size={17} className="text-red-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ivory">{t("مسح جميع البيانات", "Clear All Data")}</p>
                  <p className="text-[10px] text-muted-foreground">{t("حذف كل البيانات المحلية", "Delete all local data")}</p>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ✅ نافذة تأكيد مسح البيانات */}
      {showConfirmClear && (
        <div
          className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-6 animate-fade-in"
          dir={language === "ar" ? "rtl" : "ltr"}
        >
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowConfirmClear(false)} />
          <div className="relative glass-card-strong rounded-2xl w-full max-w-xs p-5 animate-slide-up text-center">
            <Trash2 size={32} className="text-red-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-ivory mb-2">{t("تأكيد الحذف", "Confirm Delete")}</h3>
            <p className="text-xs text-muted-foreground mb-4">{t("سيتم حذف جميع البيانات بشكل نهائي", "All data will be permanently deleted")}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowConfirmClear(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-ivory"
              >
                {t("إلغاء", "Cancel")}
              </button>
              <button
                onClick={handleClearData}
                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold"
              >
                {t("حذف الكل", "Delete All")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
