import { useEffect, useState, type ReactNode } from "react";
import {
  X, Type, Maximize2, Store, GitBranch, Phone, PackageCheck, Printer,
  ChevronLeft, ChevronRight, Lock, Eye, EyeOff, Check, Volume2, Play, Palette,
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

type View = "main" | "general" | "printer" | "store" | "sounds" | "themes";

const titles: Record<View, string> = {
  main: "الإعدادات",
  store: "إعدادات المتجر",
  general: "إعدادات عامة",
  printer: "إعدادات الطابعة",
  sounds: "إعدادات صوت الماسح",
  themes: "الثيمات",
};

/* ===================== الثيمات ===================== */
const THEME_STORAGE_KEY = "royal_pos_theme_v1";
const themes = [
  { id: "green", label: "الأخضر الملكي", colors: ["#14684c", "#06291e"] },
  { id: "navy", label: "الأزرق الليلي", colors: ["#1d4a8a", "#07162f"] },
  { id: "maroon", label: "العنابي", colors: ["#8a2341", "#2e0714"] },
  { id: "black", label: "الأسود والذهبي", colors: ["#222222", "#000000"] },
  { id: "cream", label: "الكريمي الفاتح", colors: ["#fffaf0", "#e6cf9c"] },
];

function loadTheme(): string {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && themes.some((t) => t.id === saved)) return saved;
  } catch {}
  return "green";
}
function applyTheme(id: string) {
  document.documentElement.setAttribute("data-app-theme", id);
}
// يطبَّق الثيم المحفوظ عند فتح التطبيق
applyTheme(loadTheme());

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

function loadSound(key: string, fallback: string): string {
  try {
    const s = window.localStorage.getItem(key);
    if (s && SOUND_FILES.some((x) => x.file === s)) return s;
  } catch {}
  return fallback;
}

const inputClass =
  "w-full bg-white/5 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50";
const cardClass =
  "flex w-full items-center justify-between gap-3 rounded-xl border border-gold/20 bg-white/5 p-3.5 text-right transition-colors hover:border-gold/40";

function PasswordField({ value, onChange, placeholder, current = false }: {
  value: string; onChange: (v: string) => void; placeholder: string; current?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputClass} pl-10`}
        dir="ltr"
        autoComplete={current ? "current-password" : "new-password"}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-gold"
        aria-label="إظهار/إخفاء"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function Field({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-gold">
        {icon}
        <span className="text-sm font-semibold">{title}</span>
      </div>
      {children}
    </div>
  );
}

export default function SettingsDrawer({ open, onClose, branch }: SettingsDrawerProps) {
  const { settings, updateSettings } = useSettings();
  const [view, setView] = useState<View>("main");
  const [theme, setTheme] = useState<string>(loadTheme);

  const savedPassword = (settings.inventoryPassword ?? "").trim();
  const isLocked = savedPassword.length > 0;

  const [passwordInput, setPasswordInput] = useState("");
  const [confirmInput, setConfirmInput] = useState("");
  const [oldPasswordInput, setOldPasswordInput] = useState("");
  const [mode, setMode] = useState<"change" | "remove" | "idle">("idle");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [foundSoundFile, setFoundSoundFile] = useState(() => loadSound(FOUND_SOUND_STORAGE_KEY, "03_double_beep.mp3"));
  const [newSoundFile, setNewSoundFile] = useState(() => loadSound(NEW_SOUND_STORAGE_KEY, "10_produit_inconnu.mp3"));
  const [soundTab, setSoundTab] = useState<"found" | "new">("found");

  const resetFields = () => {
    setPasswordInput("");
    setConfirmInput("");
    setOldPasswordInput("");
  };

  useEffect(() => {
    if (!open) setView("main");
    resetFields();
    setError("");
    setSuccess("");
    setMode("idle");
  }, [open, isLocked]);

  const typed = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setError("");
    setSuccess("");
  };

  const persistPassword = (value: string) => {
    updateSettings({ inventoryPassword: value });
    const branchId = branch.id || getActiveBranchId();
    if (branchId) {
      const current = getSettings(branchId);
      saveSettings({ ...current, inventoryPassword: value }, branchId);
    }
    window.dispatchEvent(
      new CustomEvent("royal-pos:inventory-password-changed", { detail: { password: value, branchId } }),
    );
  };

  const finish = (message: string) => {
    resetFields();
    setMode("idle");
    setSuccess(message);
  };

  const handleLock = () => {
    setError("");
    setSuccess("");
    if (passwordInput.trim().length < 1) return setError("أدخل كلمة سر أولاً");
    if (passwordInput.trim() !== confirmInput.trim()) return setError("كلمة السر وتأكيد كلمة السر غير متطابقين");
    persistPassword(passwordInput.trim());
    finish("تم قفل إدارة المخزون بنجاح. احتفظ بكلمة السر!");
  };

  const handleChangePassword = () => {
    setError("");
    setSuccess("");
    if (oldPasswordInput.trim() !== savedPassword) return setError("كلمة السر الحالية غير صحيحة");
    if (passwordInput.trim().length < 1) return setError("أدخل كلمة السر الجديدة");
    if (passwordInput.trim() !== confirmInput.trim()) return setError("كلمة السر الجديدة وتأكيدها غير متطابقين");
    persistPassword(passwordInput.trim());
    finish("تم تغيير كلمة السر بنجاح");
  };

  const handleRemoveLock = () => {
    setError("");
    setSuccess("");
    if (oldPasswordInput.trim() !== savedPassword) return setError("كلمة السر الحالية غير صحيحة");
    persistPassword("");
    finish("تم إلغاء القفل");
  };

  const chooseTheme = (id: string) => {
    setTheme(id);
    applyTheme(id);
    try { window.localStorage.setItem(THEME_STORAGE_KEY, id); } catch {}
  };

  const chooseSound = (file: string) => {
    const kind = soundTab;
    (kind === "found" ? setFoundSoundFile : setNewSoundFile)(file);
    try {
      window.localStorage.setItem(kind === "found" ? FOUND_SOUND_STORAGE_KEY : NEW_SOUND_STORAGE_KEY, file);
    } catch {}
    window.dispatchEvent(new CustomEvent("royal-pos:scan-sound-changed", { detail: { kind, file } }));
  };

  const playSound = (file: string) => {
    try {
      const audio = new Audio(new URL(file, window.location.href).href);
      audio.volume = 1;
      void audio.play().catch(() => {});
    } catch {}
  };

  const menu = [
    { id: "store" as const, hint: "البيع عند نفاد المخزون، قفل المخزون", Icon: Store },
    { id: "general" as const, hint: "الاسم، الهاتف، العملة، الخط، صوت الماسح", Icon: GitBranch },
    { id: "themes" as const, hint: "تغيير خلفية التطبيق وألوانه", Icon: Palette },
    { id: "printer" as const, hint: "إضافة الطابعات واختبارها", Icon: Printer },
  ];

  const messages = (
    <>
      {error && <p className="text-[11px] text-red-400">{error}</p>}
      {success && (
        <p className="text-[11px] text-emerald-400 flex items-center gap-1">
          <Check size={12} /> {success}
        </p>
      )}
    </>
  );

  const tabClass = (active: boolean) =>
    `py-2 rounded-lg text-xs font-bold ${active ? "gold-gradient text-black" : "text-muted-foreground"}`;

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/60 z-[60] animate-fade-in" onClick={onClose} />}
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
            <div className="space-y-3">
              {menu.map(({ id, hint, Icon }) => (
                <button key={id} onClick={() => setView(id)} className={cardClass}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon size={18} className="text-gold shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ivory">{titles[id]}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>
                    </div>
                  </div>
                  <ChevronLeft size={18} className="text-gold shrink-0" />
                </button>
              ))}
            </div>
          )}

          {view === "themes" && (
            <div className="space-y-3">
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => chooseTheme(t.id)}
                  className={`${cardClass} ${theme === t.id ? "!border-gold !bg-gold/10" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-10 w-10 shrink-0 rounded-full border-2 border-gold/60"
                      style={{ background: `linear-gradient(160deg, ${t.colors[0]}, ${t.colors[1]})` }}
                    />
                    <span className="text-sm font-semibold text-ivory">{t.label}</span>
                  </div>
                  {theme === t.id && <Check size={18} className="text-gold shrink-0" />}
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
                    <PasswordField value={passwordInput} onChange={typed(setPasswordInput)} placeholder="كلمة السر" />
                    <PasswordField value={confirmInput} onChange={typed(setConfirmInput)} placeholder="تأكيد كلمة السر" />
                    {messages}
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
                        onClick={() => { setMode(mode === "change" ? "idle" : "change"); resetFields(); setError(""); setSuccess(""); }}
                        className={tabClass(mode === "change")}
                      >
                        تغيير كلمة السر
                      </button>
                      <button
                        type="button"
                        onClick={() => { setMode(mode === "remove" ? "idle" : "remove"); resetFields(); setError(""); setSuccess(""); }}
                        className={`py-2 rounded-lg text-xs font-bold ${mode === "remove" ? "bg-red-500/20 text-red-300" : "text-muted-foreground"}`}
                      >
                        إلغاء القفل
                      </button>
                    </div>

                    {mode !== "idle" && (
                      <PasswordField value={oldPasswordInput} onChange={typed(setOldPasswordInput)} placeholder="كلمة السر الحالية" current />
                    )}
                    {mode === "change" && (
                      <>
                        <PasswordField value={passwordInput} onChange={typed(setPasswordInput)} placeholder="كلمة السر الجديدة" />
                        <PasswordField value={confirmInput} onChange={typed(setConfirmInput)} placeholder="تأكيد كلمة السر الجديدة" />
                      </>
                    )}
                    {messages}
                    {mode === "change" && (
                      <button type="button" onClick={handleChangePassword} className="w-full py-2.5 rounded-xl gold-gradient text-black text-xs font-bold">
                        تغيير كلمة السر
                      </button>
                    )}
                    {mode === "remove" && (
                      <button type="button" onClick={handleRemoveLock} className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-400/30 text-red-300 text-xs font-bold">
                        تأكيد إلغاء القفل
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {view === "general" && (
            <>
              <Field title="اسم المتجر" icon={<Store size={16} />}>
                <input type="text" value={settings.storeName} onChange={(e) => updateSettings({ storeName: e.target.value })} className={inputClass} dir="rtl" />
              </Field>
              <Field title="هاتف المتجر" icon={<Phone size={16} />}>
                <input type="tel" value={settings.storePhone} onChange={(e) => updateSettings({ storePhone: e.target.value })} className={inputClass} dir="ltr" placeholder="رقم هاتف المتجر" />
              </Field>
              <Field title="العملة">
                <input type="text" value={settings.currency} onChange={(e) => updateSettings({ currency: e.target.value })} className={inputClass} dir="rtl" />
              </Field>
              <Field title="نوع الخط" icon={<Type size={16} />}>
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
              </Field>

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

              <button type="button" onClick={() => setView("sounds")} className={cardClass}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Volume2 size={18} className="text-gold shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ivory">إعدادات صوت الماسح</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">اختيار نغمات المسح للمنتج المسجل وغير المسجل</p>
                  </div>
                </div>
                <ChevronLeft size={18} className="text-gold shrink-0" />
              </button>
            </>
          )}

          {view === "sounds" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/5 border border-gold/15">
                <button type="button" onClick={() => setSoundTab("found")} className={tabClass(soundTab === "found")}>
                  المادة المسجلة
                </button>
                <button type="button" onClick={() => setSoundTab("new")} className={tabClass(soundTab === "new")}>
                  المادة غير المسجلة
                </button>
              </div>

              <div className="space-y-2 max-h-[52vh] overflow-y-auto">
                {SOUND_FILES.map((sound) => {
                  const isSelected = (soundTab === "found" ? foundSoundFile : newSoundFile) === sound.file;
                  return (
                    <div
                      key={sound.file}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                        isSelected ? "border-gold bg-gold/10" : "border-white/10 bg-white/[0.03]"
                      }`}
                    >
                      <button type="button" onClick={() => chooseSound(sound.file)} className="flex-1 text-right min-w-0">
                        <p className="text-xs font-bold text-ivory">{sound.label}</p>
                        <p className="text-[10px] text-muted-foreground">{sound.description}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => playSound(sound.file)}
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
