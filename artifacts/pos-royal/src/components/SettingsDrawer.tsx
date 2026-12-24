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
  Copy,
  Trash2,
  Plus,
  Volume2,
  Play,
  Pencil,
  CheckCircle2,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import type { AppSettings, Branch } from "../types";
import {
  deleteBranch,
  duplicateBranchProductsOnly,
  generateId,
  getActiveBranchId,
  getBranches,
  getSettings,
  renameBranch,
  saveBranches,
  saveSettings,
} from "../services/localDB";
import PrinterManagement from "./PrinterManagement";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  branch: Branch;
  onSwitchBranch: () => void;
}

type View = "main" | "general" | "printer" | "store" | "branches" | "sounds";

const titles: Record<View, string> = {
  main: "الإعدادات",
  store: "إعدادات المتجر",
  general: "إعدادات عامة",
  printer: "إعدادات الطابعة",
  branches: "إدارة الفروع",
  sounds: "إعدادات صوت الماسح",
};

const fonts = [
  { id: "cairo", label: "Cairo", family: '"Cairo", sans-serif' },
  { id: "tajawal", label: "Tajawal", family: '"Tajawal", sans-serif' },
  { id: "naskh", label: "النسخ", family: '"Amiri", serif' },
  { id: "kufi", label: "الكوفي", family: '"Reem Kufi", sans-serif' },
  { id: "ruqaa", label: "الرقعة", family: '"Aref Ruqaa", serif' },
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

  // ===== إدارة الفروع =====
  const [branches, setBranches] = useState<Branch[]>(() => getBranches());
  const [newBranchName, setNewBranchName] = useState("");
  const [branchMsg, setBranchMsg] = useState("");
  const [branchErr, setBranchErr] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // ===== قفل المخزون =====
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

  // ===== أصوات الماسح =====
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
    setBranchMsg("");
    setBranchErr("");
    setNewBranchName("");
    setRenamingId(null);
    setRenameValue("");
    setBranches(getBranches());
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

  const refreshBranches = () => setBranches(getBranches());

  const handleCreateBranch = () => {
    setBranchErr("");
    setBranchMsg("");
    const name = newBranchName.trim();
    if (!name) {
      setBranchErr("أدخل اسم الفرع");
      return;
    }
    const now = Date.now();
    const newBranch: Branch = {
      id: generateId(),
      name,
      createdAt: now,
      updatedAt: now,
    };
    const next = [...getBranches(), newBranch];
    saveBranches(next);
    refreshBranches();
    setNewBranchName("");
    setBranchMsg(`تم إنشاء الفرع "${name}"`);
  };

  const handleDuplicateBranch = (source: Branch) => {
    setBranchErr("");
    setBranchMsg("");
    const now = Date.now();
    const copyBranch: Branch = {
      id: generateId(),
      name: `${source.name} - نسخة`,
      createdAt: now,
      updatedAt: now,
    };
    const next = [...getBranches(), copyBranch];
    saveBranches(next);
    duplicateBranchProductsOnly(source.id, copyBranch.id);
    refreshBranches();
    setBranchMsg(
      `تم نسخ الفرع "${source.name}" مع المنتجات والمتغيرات فقط (بدون الفواتير)`,
    );
  };

  const handleDeleteBranch = (target: Branch) => {
    setBranchErr("");
    setBranchMsg("");
    if (target.id === branch.id) {
      setBranchErr("لا يمكنك حذف الفرع الحالي أثناء العمل عليه. بدّل إلى فرع آخر أولاً.");
      return;
    }
    const ok = window.confirm(
      `هل أنت متأكد من حذف الفرع "${target.name}" وجميع بياناته (منتجات، فواتير، إعدادات)؟ لا يمكن التراجع.`,
    );
    if (!ok) return;
    deleteBranch(target.id);
    refreshBranches();
    setBranchMsg(`تم حذف الفرع "${target.name}"`);
  };

  const handleSaveRename = (branchId: string) => {
    const name = renameValue.trim();
    if (!name) return;
    renameBranch(branchId, name);
    setRenamingId(null);
    setRenameValue("");
    refreshBranches();
    setBranchMsg("تم تعديل اسم الفرع");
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
      hint: "إدارة الفروع، البيع عند نفاد المخزون، قفل المخزون",
      Icon: Store,
    },
    {
      id: "general" as const,
      label: titles.general,
      hint: "الاسم، الهاتف، العملة، الخط، صوت الماسح",
      Icon: GitBranch,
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

          {/* ===== إعدادات المتجر ===== */}
          {view === "store" && (
            <>
              <button
                type="button"
                onClick={() => setView("branches")}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 text-right transition-colors hover:border-gold/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GitBranch size={18} className="text-gold shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">إدارة الفروع</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      إضافة، نسخ المنتجات، تعديل الاسم، أو حذف الفروع
                    </p>
                  </div>
                </div>
                <ChevronLeft size={18} className="text-gold shrink-0" />
              </button>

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
            </>
          )}

          {/* ===== إدارة الفروع ===== */}
          {view === "branches" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-gold/20 bg-white/5 p-3 space-y-2">
                <p className="text-xs font-semibold text-gold">إضافة فرع جديد</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    placeholder="اسم الفرع الجديد"
                    className={inputClass}
                    dir="rtl"
                  />
                  <button
                    type="button"
                    onClick={handleCreateBranch}
                    className="shrink-0 rounded-lg gold-gradient px-3 text-black text-xs font-bold flex items-center gap-1"
                  >
                    <Plus size={14} />
                    إضافة
                  </button>
                </div>
              </div>

              {branchMsg && (
                <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                  <Check size={12} /> {branchMsg}
                </p>
              )}
              {branchErr && <p className="text-[11px] text-red-400">{branchErr}</p>}

              <p className="text-[10px] text-muted-foreground leading-5">
                ملاحظة: زر النسخ (📋) ينسخ الفئات والمنتجات والمتغيرات فقط. الفواتير والمدينون لا يتم نسخهم ويبدأون فارغين في الفرع الجديد.
              </p>

              <div className="space-y-2">
                {branches.map((b) => {
                  const isCurrent = b.id === branch.id;
                  const isRenaming = renamingId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-3 ${
                        isCurrent
                          ? "border-gold/60 bg-gold/10"
                          : "border-white/10 bg-white/[0.03]"
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="h-9 min-w-0 flex-1 rounded-lg border border-gold/40 bg-black/40 px-2.5 text-xs text-ivory focus:outline-none"
                            dir="rtl"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(b.id)}
                            className="rounded-lg bg-gold px-2.5 py-2 text-black"
                            title="حفظ"
                          >
                            <CheckCircle2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(null);
                              setRenameValue("");
                            }}
                            className="rounded-lg bg-white/10 px-2.5 py-2 text-muted-foreground"
                            title="إلغاء"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ivory truncate">
                              {b.name}{" "}
                              {isCurrent && (
                                <span className="text-[10px] text-gold">(الحالي)</span>
                              )}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(b.id);
                                setRenameValue(b.name);
                              }}
                              title="تغيير الاسم"
                              className="p-1.5 rounded-lg border border-white/15 bg-white/5 text-muted-foreground hover:text-gold hover:border-gold/40"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateBranch(b)}
                              title="نسخ المنتجات والمتغيرات إلى فرع جديد"
                              className="p-1.5 rounded-lg border border-gold/30 bg-gold/10 text-gold hover:bg-gold/20"
                            >
                              <Copy size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBranch(b)}
                              disabled={isCurrent}
                              title={
                                isCurrent
                                  ? "لا يمكن حذف الفرع الحالي"
                                  : "حذف الفرع وكل بياناته"
                              }
                              className="p-1.5 rounded-lg border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-30"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===== إعدادات عامة ===== */}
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
                  {fonts.map(({ id, label, family }) => (
                    <button
                      key={id}
                      onClick={() =>
                        updateSettings({ fontFamily: id as AppSettings["fontFamily"] })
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
                  onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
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

          {/* ===== إعدادات صوت الماسح ===== */}
          {view === "sounds" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/5 border border-gold/15">
                <button
                  type="button"
                  onClick={() => setSoundTab("found")}
                  className={`py-2 rounded-lg text-xs font-bold ${
                    soundTab === "found"
                      ? "gold-gradient text-black"
                      : "text-muted-foreground"
                  }`}
                >
                  المادة المسجلة
                </button>
                <button
                  type="button"
                  onClick={() => setSoundTab("new")}
                  className={`py-2 rounded-lg text-xs font-bold ${
                    soundTab === "new"
                      ? "gold-gradient text-black"
                      : "text-muted-foreground"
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
