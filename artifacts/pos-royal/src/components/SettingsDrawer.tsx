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
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import type { AppSettings, Branch } from "../types";
import { FONT_FAMILIES } from "../types";
import { getActiveBranchId, getSettings, saveSettings } from "../services/localDB";
import PrinterManagement from "./PrinterManagement";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  branch: Branch;
  onSwitchBranch: () => void;
}

type View = "main" | "general" | "printer" | "store" | "sounds" | "themes";

const titles: Record<View, string> = {
  main: "الإعدادات",
  store: "إعدادات المتجر",
  general: "إعدادات عامة",
  printer: "إعدادات الطابعة",
  sounds: "إعدادات صوت الماسح",
  themes: "الثيمات",
};

const fonts: { id: AppSettings["fontFamily"]; label: string }[] = [
  { id: "cairo", label: "Cairo" },
  { id: "tajawal", label: "Tajawal" },
  { id: "naskh", label: "النسخ" },
  { id: "kufi", label: "الكوفي" },
  { id: "ruqaa", label: "الرقعة" },
];

const themes: {
  id: NonNullable<AppSettings["appTheme"]>;
  label: string;
  preview: string;
}[] = [
  { id: "green", label: "الأخضر الملكي (الافتراضي)", preview: "linear-gradient(135deg,#14684c,#0b4632,#06291e)" },
  { id: "navy", label: "الكحلي الملكي", preview: "linear-gradient(135deg,#1d4a8a,#102c59,#07162f)" },
  { id: "maroon", label: "العنابي الملكي", preview: "linear-gradient(135deg,#8a2341,#5a1129,#2e0714)" },
  { id: "black", label: "الأسود الفاخر", preview: "linear-gradient(135deg,#222222,#0d0d0d,#000000)" },
  { id: "cream", label: "الكريمي الفاتح", preview: "linear-gradient(135deg,#fffaf0,#f4e6c4,#e6cf9c)" },
];

const FOUND_SOUND_STORAGE_KEY = "royal_pos_scan_found_sound_v1";
const NEW_SOUND_STORAGE_KEY = "royal_pos_scan_new_sound_v1";

const SOUND_FILES = [
  { file: "03_double_beep.mp3", label: "صفير مزدوج", description: "نغمة قصيرة مزدوجة كلاسيكية" },
  { file: "04_succes_montant.mp3", label: "نجاح / صاعد", description: "نغمة نجاح واضحة" },
  { file: "06_caisse.mp3", label: "جرس الصندوق", description: "صوت الكاشير الكلاسيكي" },
  { file: "09_erreur.mp3", label: "خطأ / تنبيه", description: "نغمة تحذير أو خطأ" },
  { file: "10_produit_inconnu.mp3", label: "منتج غير معروف", description: "تنبيه المادة غير المسجلة" },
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

  const handleReportsLock = () => {
    setReportsError("");
    setReportsSuccess("");
    if (reportsPasswordInput.trim().length < 1) {
      setReportsError("أدخل كلمة سر أولاً");
      return;
    }
    if (reportsPasswordInput.trim() !== reportsConfirmInput.trim()) {
      setReportsError("كلمة السر وتأكيد كلمة السر غير متطابقين");
      return;
    }
    persistReportsPassword(reportsPasswordInput.trim());
    resetReportsFields();
    setReportsMode("idle");
    setReportsSuccess("تم قفل صفحة التقارير بنجاح");
  };

  const handleReportsChangePassword = () => {
    setReportsError("");
    setReportsSuccess("");
    if (reportsOldPasswordInput.trim() !== savedReportsPassword) {
      setReportsError("كلمة السر الحالية غير صحيحة");
      return;
    }
    if (reportsPasswordInput.trim().length < 1) {
      setReportsError("أدخل كلمة السر الجديدة");
      return;
    }
    if (reportsPasswordInput.trim() !== reportsConfirmInput.trim()) {
      setReportsError("كلمة السر الجديدة وتأكيدها غير متطابقين");
      return;
    }
    persistReportsPassword(reportsPasswordInput.trim());
    resetReportsFields();
    setReportsMode("idle");
    setReportsSuccess("تم تغيير كلمة سر التقارير");
  };

  const handleReportsRemoveLock = () => {
    setReportsError("");
    setReportsSuccess("");
    if (reportsOldPasswordInput.trim() !== savedReportsPassword) {
      setReportsError("كلمة السر الحالية غير صحيحة");
      return;
    }
    persistReportsPassword("");
    resetReportsFields();
    setReportsMode("idle");
    setReportsSuccess("تم إلغاء قفل التقارير");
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

  const menu = [
    {
      id: "store" as const,
      label: titles.store,
      hint: "البيع عند نفاد المخزون، قفل المخزون، قفل التقارير",
      Icon: Store,
    },
    {
      id: "general" as const,
      label: titles.general,
      hint: "الاسم، الهاتف، العملة، الخط، صوت الماسح",
      Icon: GitBranch,
    },
    {
      id: "themes" as const,
      label: titles.themes,
      hint: "تغيير ألوان ومظهر التطبيق",
      Icon: Palette,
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

              {/* قفل إدارة المخزون */}
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3.5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <Lock
                    size={18}
                    className={isLocked ? "text-emerald-400 shrink-0" : "text-gold shrink-0"}
                  />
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
                  </>
                )}
              </div>

              {/* ✅ قفل صفحة التقارير */}
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3.5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <BarChart3
                    size={18}
                    className={isReportsLocked ? "text-emerald-400 shrink-0" : "text-gold shrink-0"}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">قفل صفحة التقارير</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {isReportsLocked
                        ? "صفحة التقارير محمية بكلمة سر حالياً"
                        : "عند تعيين كلمة سر، لن تُفتح صفحة التقارير إلا بعد إدخالها"}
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
                        placeholder="كلمة السر"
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
                        placeholder="تأكيد كلمة السر"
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
                      تأكيد كلمة السر والقفل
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
                        تغيير كلمة السر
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
                        إلغاء القفل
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
                            placeholder="كلمة السر الحالية"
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
                            placeholder="كلمة السر الجديدة"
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
                            placeholder="تأكيد كلمة السر الجديدة"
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
                          تغيير كلمة السر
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
                            placeholder="كلمة السر الحالية"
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
                          تأكيد إلغاء القفل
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
                    <span className="text-sm font-semibold">حجم خط المنتجات</span>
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
                    <span className="text-sm font-semibold">حجم خط الأزرار</span>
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
                    <p className="text-sm font-semibold text-ivory">إعدادات صوت الماسح</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      اختيار نغمات المسح للمنتج المسجل وغير المسجل
                    </p>
                  </div>
                </div>
                <ChevronLeft size={18} className="text-gold shrink-0" />
              </button>
            </>
          )}

          {/* ✅ قسم الثيمات */}
          {view === "themes" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                اختر مظهر التطبيق المفضل لديك
              </p>
              <div className="space-y-2">
                {themes.map((t) => {
                  const current = (settings.appTheme || "green") === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateSettings({ appTheme: t.id })}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-right transition-all ${
                        current
                          ? "border-gold bg-gold/10"
                          : "border-white/10 bg-white/5 hover:border-gold/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-9 w-9 rounded-lg border border-white/20 shrink-0 shadow-inner"
                          style={{ background: t.preview }}
                        />
                        <span className="text-sm font-semibold text-ivory truncate">
                          {t.label}
                        </span>
                      </div>
                      {current && <Check size={16} className="text-gold shrink-0" />}
                    </button>
                  );
                })}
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
                  المادة المسجلة
                </button>
                <button
                  type="button"
                  onClick={() => setSoundTab("new")}
                  className={`py-2 rounded-lg text-xs font-bold ${
                    soundTab === "new" ? "gold-gradient text-black" : "text-muted-foreground"
                  }`}
                >
                  المادة غير المسجلة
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
                        <p className="text-xs font-bold text-ivory">{sound.label}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {sound.description}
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
                        <Play size={11} /> تجربة
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "printer" && <PrinterManagement />}
        </div>
      </div>
    </>
  );
}
