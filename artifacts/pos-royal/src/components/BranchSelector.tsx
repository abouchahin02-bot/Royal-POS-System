import { useId, useState, type FormEvent } from "react";
import {
  Check,
  ChevronLeft,
  Crown,
  Lock,
  Mail,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { Branch } from "../types";

interface BranchSelectorProps {
  branches: Branch[];
  online: boolean;
  onSelect: (branch: Branch) => void;
  onCreate: (name: string) => Promise<Branch | null>;
}

type Language = "ar" | "en";

export function BranchSelector({
  branches,
  online,
  onSelect,
}: BranchSelectorProps) {
  const emailId = useId();
  const passwordId = useId();
  const confirmPasswordId = useId();

  const [language, setLanguage] = useState<Language>("ar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountSuccess, setAccountSuccess] = useState<string | null>(null);
  const [accountCreated, setAccountCreated] = useState(false);

  const isEnglish = language === "en";
  const t = (ar: string, en: string) => (isEnglish ? en : ar);

  const handleAccountSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAccountError(null);
    setAccountSuccess(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAccountError(t("أدخل بريداً إلكترونياً صحيحاً", "Enter a valid email address"));
      return;
    }
    if (password.trim().length < 4) {
      setAccountError(
        t("كلمة السر يجب أن تكون 4 أحرف على الأقل", "Password must be at least 4 characters"),
      );
      return;
    }
    if (password.trim() !== confirmPassword.trim()) {
      setAccountError(t("كلمة السر وتأكيدها غير متطابقين", "Passwords do not match"));
      return;
    }

    setAccountCreated(true);
    setAccountSuccess(t("تم تسجيل الحساب بنجاح", "Account registered successfully"));

    // إذا كان هناك فرع واحد فقط، ندخل إليه مباشرة بعد نجاح التسجيل
    if (branches.length === 1) {
      onSelect(branches[0]);
    }
  };

  return (
    <main
      dir={isEnglish ? "ltr" : "rtl"}
      className="relative flex h-[100dvh] max-h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#080807] px-4 py-4 text-[#f4eedc] sm:px-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-40 h-80 w-80 rounded-full bg-[#d4af37]/[0.07] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-36 h-96 w-96 rounded-full bg-[#8b6815]/[0.08] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            "linear-gradient(135deg, rgba(240,208,96,.55) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      />

      <section className="relative mx-auto flex h-full w-full max-w-md flex-col justify-between overflow-hidden">
        {/* الترويسة */}
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-[#d4af37]/50 bg-[#d4af37]/10 text-[#f0d060]">
              <Crown aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
              <span aria-hidden="true" className="absolute -bottom-1 h-px w-5 bg-[#f0d060]" />
            </div>
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.25em] text-[#d4af37]/75">
                ROYAL POS
              </p>
              <p className="text-[11px] text-[#f4eedc]/45">
                {t("نقطة البيع الملكية", "Royal Point of Sale")}
              </p>
            </div>
          </div>

          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${
              online
                ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-300"
                : "border-[#f0d060]/20 bg-[#f0d060]/[0.07] text-[#f0d060]"
            }`}
          >
            {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            <span>{online ? t("متصل", "Online") : t("غير متصل", "Offline")}</span>
          </div>
        </div>

        {/* المحتوى الرئيسي */}
        <div className="flex flex-1 flex-col justify-center gap-4 py-4">
          <div className="text-center">
            <div className="mb-2 flex items-center justify-center gap-2 text-[#d4af37]">
              <span className="h-px w-6 bg-[#d4af37]/70" />
              <span className="text-[10px] font-semibold tracking-[0.15em]">
                {t("بداية التشغيل", "Getting Started")}
              </span>
              <span className="h-px w-6 bg-[#d4af37]/70" />
            </div>
            <h1 className="text-[clamp(1.5rem,5vw,2.2rem)] font-bold leading-tight text-[#f8f1dc]">
              {t("ابدأ حسابك", "Create Account")}{" "}
              <span className="text-[#d4af37]">{t("بثقة.", "with confidence.")}</span>
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-xs leading-5 text-[#f4eedc]/55">
              {t(
                "أدخل بريدك وكلمة السر لتسجيل الدخول.",
                "Enter your email and password to sign in.",
              )}
            </p>
          </div>

          {/* نموذج الحساب */}
          <form
            onSubmit={handleAccountSubmit}
            className="mx-auto w-full max-w-sm rounded-2xl border border-[#d4af37]/25 bg-[#11110f]/90 p-4 space-y-3 shadow-[0_12px_35px_rgba(0,0,0,.28)]"
          >
            <div>
              <label
                htmlFor={emailId}
                className="mb-1.5 block text-[11px] font-semibold text-[#f4eedc]/75"
              >
                {t("الحساب البريدي", "Email")}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#d4af37]" />
                <input
                  id={emailId}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  dir="ltr"
                  autoComplete="email"
                  disabled={accountCreated}
                  className="h-11 w-full rounded-xl border border-[#f4eedc]/15 bg-[#080807] pl-9 pr-3 text-sm text-[#f8f1dc] placeholder:text-[#f4eedc]/25 focus:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={passwordId}
                className="mb-1.5 block text-[11px] font-semibold text-[#f4eedc]/75"
              >
                {t("كلمة السر", "Password")}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#d4af37]" />
                <input
                  id={passwordId}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  autoComplete="new-password"
                  disabled={accountCreated}
                  className="h-11 w-full rounded-xl border border-[#f4eedc]/15 bg-[#080807] pl-9 pr-3 text-sm text-[#f8f1dc] placeholder:text-[#f4eedc]/25 focus:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={confirmPasswordId}
                className="mb-1.5 block text-[11px] font-semibold text-[#f4eedc]/75"
              >
                {t("تأكيد كلمة السر", "Confirm Password")}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#d4af37]" />
                <input
                  id={confirmPasswordId}
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  autoComplete="new-password"
                  disabled={accountCreated}
                  className="h-11 w-full rounded-xl border border-[#f4eedc]/15 bg-[#080807] pl-9 pr-3 text-sm text-[#f8f1dc] placeholder:text-[#f4eedc]/25 focus:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/20 disabled:opacity-60"
                />
              </div>
            </div>

            {accountError && (
              <p className="text-[11px] text-red-300">{accountError}</p>
            )}
            {accountSuccess && (
              <p className="text-[11px] text-emerald-300 flex items-center gap-1">
                <Check size={12} /> {accountSuccess}
              </p>
            )}

            {!accountCreated && (
              <button
                type="submit"
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-4 text-xs font-bold text-[#0b0a08] transition hover:bg-[#f0d060]"
              >
                <span>{t("تسجيل الحساب", "Register Account")}</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
          </form>

          {/* إعدادات اللغة */}
          <div className="mx-auto w-full max-w-sm rounded-2xl border border-[#d4af37]/20 bg-[#11110f]/80 p-3.5">
            <p className="mb-2.5 text-[10px] font-semibold tracking-[0.14em] text-[#d4af37]">
              {t("إعدادات اللغة", "Language Settings")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLanguage("ar")}
                className={`h-11 rounded-xl border text-xs font-bold transition ${
                  language === "ar"
                    ? "border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]"
                    : "border-white/10 bg-white/5 text-[#f4eedc]/55"
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`h-11 rounded-xl border text-xs font-bold transition ${
                  language === "en"
                    ? "border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]"
                    : "border-white/10 bg-white/5 text-[#f4eedc]/55"
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>

        {/* التذييل */}
        <p className="shrink-0 text-center text-[10px] text-[#f4eedc]/30">
          {t("نظام نقاط البيع الملكي", "Royal Point of Sale System")}
        </p>
      </section>
    </main>
  );
}

export default BranchSelector;
