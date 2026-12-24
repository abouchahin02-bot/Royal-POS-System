import { useId, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  Crown,
  LoaderCircle,
  Plus,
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

export function BranchSelector({
  branches,
  online,
  onSelect,
  onCreate,
}: BranchSelectorProps) {
  const branchNameId = useId();
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const trimmedName = branchName.trim();
  const canCreate = trimmedName.length > 0 && !isCreating;
  const hasMultipleBranches = branches.length > 1;
  const selectedBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0] ?? null;

  const handleSelect = (branch: Branch) => {
    setSelectedBranchId(branch.id);
    setDropdownOpen(false);
    // إذا كان فرعاً واحداً فقط ندخل مباشرة
    if (!hasMultipleBranches) {
      onSelect(branch);
    }
  };

  const handleConfirmSelection = () => {
    if (selectedBranch) {
      onSelect(selectedBranch);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCreate) return;

    setIsCreating(true);
    setCreateError(null);

    try {
      const createdBranch = await onCreate(trimmedName);
      if (!createdBranch) {
        setCreateError("تعذّر إنشاء الفرع. حاول مرة أخرى.");
        return;
      }

      setBranchName("");
      setSelectedBranchId(createdBranch.id);
      setDropdownOpen(false);
      onSelect(createdBranch);
    } catch {
      setCreateError("تعذّر إنشاء الفرع. حاول مرة أخرى.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <main
      dir="rtl"
      className="relative flex min-h-[100dvh] items-center overflow-hidden bg-[#080807] px-4 py-7 text-[#f4eedc] sm:px-8 sm:py-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-40 h-96 w-96 rounded-full bg-[#d4af37]/[0.07] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-36 h-[28rem] w-[28rem] rounded-full bg-[#8b6815]/[0.08] blur-3xl"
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

      <section className="relative mx-auto w-full max-w-5xl">
        {/* الترويسة */}
        <div className="mb-8 flex items-center justify-between gap-4 sm:mb-12">
          <div className="flex items-center gap-3">
            <div className="relative flex h-12 w-12 items-center justify-center rounded-[1rem] border border-[#d4af37]/50 bg-[#d4af37]/10 text-[#f0d060] shadow-[0_8px_30px_rgba(212,175,55,.12)]">
              <Crown aria-hidden="true" className="h-6 w-6" strokeWidth={1.5} />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 h-px w-6 bg-[#f0d060]"
              />
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-[#d4af37]/75">
                ROYAL POS
              </p>
              <p className="mt-0.5 text-xs text-[#f4eedc]/45">نقطة البيع الملكية</p>
            </div>
          </div>

          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
              online
                ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-300"
                : "border-[#f0d060]/20 bg-[#f0d060]/[0.07] text-[#f0d060]"
            }`}
          >
            {online ? (
              <Wifi aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <WifiOff aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span>{online ? "متصل" : "وضع عدم الاتصال"}</span>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-14">
          {/* الجانب الأيمن: العنوان + قائمة الفروع المنسدلة */}
          <div>
            <div className="mb-7 max-w-xl">
              <div className="mb-4 flex items-center gap-3 text-[#d4af37]">
                <span className="h-px w-10 bg-[#d4af37]/70" />
                <span className="text-xs font-semibold tracking-[0.18em]">
                  بداية التشغيل
                </span>
              </div>
              <h1 className="text-[clamp(2rem,7vw,4.1rem)] font-bold leading-[1.12] tracking-[-0.04em] text-[#f8f1dc]">
                اختر فرعك
                <span className="block text-[#d4af37]">للبدء بثقة.</span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-7 text-[#f4eedc]/55 sm:text-base">
                كل فرع له مخزونه وفواتيره ومنتجاته الخاصة. اختر الموقع الذي
                ستديره الآن.
              </p>
            </div>

            {/* القائمة المنسدلة للفروع عند تعددها */}
            {hasMultipleBranches && (
              <div className="relative mb-4">
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  aria-haspopup="listbox"
                  aria-expanded={dropdownOpen}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-[#11110f]/90 px-4 py-3.5 text-right transition hover:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/30"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#d4af37]">
                      <Building2 className="h-5 w-5" strokeWidth={1.7} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] text-[#f4eedc]/45">
                        الفرع المختار
                      </span>
                      <span className="block truncate text-sm font-bold text-[#f8f1dc]">
                        {selectedBranch ? selectedBranch.name : "اختر فرعاً..."}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-[#d4af37] transition-transform ${
                      dropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {dropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setDropdownOpen(false)}
                    />
                    <div
                      role="listbox"
                      className="absolute right-0 left-0 z-20 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-[#d4af37]/40 bg-[#11110f] p-1.5 shadow-2xl"
                    >
                      {branches.map((branch, index) => {
                        const isSelected = selectedBranch?.id === branch.id;
                        return (
                          <button
                            key={branch.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelect(branch)}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right transition ${
                              isSelected
                                ? "bg-[#d4af37]/15 text-[#d4af37]"
                                : "text-[#f8f1dc] hover:bg-white/5"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Building2 className="h-4 w-4 shrink-0 text-[#d4af37]" />
                              <span className="truncate text-sm font-semibold">
                                {branch.name}
                              </span>
                              <span className="font-mono text-[10px] text-[#f4eedc]/35">
                                #{String(index + 1).padStart(2, "0")}
                              </span>
                            </span>
                            {isSelected && (
                              <Check className="h-4 w-4 shrink-0 text-[#d4af37]" strokeWidth={2.5} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleConfirmSelection}
                  disabled={!selectedBranch}
                  className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-4 text-sm font-bold text-[#0b0a08] transition hover:bg-[#f0d060] disabled:opacity-40"
                >
                  <span>دخول الفرع المحدد</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* إذا كان هناك فرع واحد فقط: بطاقة دخول مباشر */}
            {branches.length === 1 && (
              <button
                type="button"
                onClick={() => handleSelect(branches[0])}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-[#d4af37]/[0.08] p-4 text-right transition hover:border-[#d4af37] hover:bg-[#d4af37]/[0.15]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#d4af37] text-[#0b0a08]">
                    <Building2 className="h-5 w-5" strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold text-[#f8f1dc]">
                      {branches[0].name}
                    </span>
                    <span className="block font-mono text-[10px] tracking-[0.1em] text-[#f4eedc]/45">
                      اضغط للدخول إلى الفرع
                    </span>
                  </span>
                </span>
                <ChevronLeft className="h-5 w-5 text-[#d4af37]" />
              </button>
            )}
          </div>

          {/* الجانب الأيسر: إطار إضافة فرع جديد (مرفوع للمكان الرئيسي) */}
          <aside className="rounded-[1.5rem] border border-[#d4af37]/25 bg-[#11110f]/90 p-5 shadow-[0_18px_55px_rgba(0,0,0,.28)] sm:p-6">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-[11px] font-semibold tracking-[0.16em] text-[#d4af37]">
                  فرع جديد
                </p>
                <h2 className="text-xl font-bold text-[#f8f1dc]">أضف موقعاً</h2>
              </div>
              <div
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d4af37] text-[#0b0a08]"
              >
                <Plus className="h-5 w-5" strokeWidth={2.2} />
              </div>
            </div>
            <p className="mb-5 text-xs leading-6 text-[#f4eedc]/48">
              استخدم اسماً واضحاً ليسهل على فريقك اختيار الفرع الصحيح كل مرة.
            </p>
            <form onSubmit={handleCreate}>
              <label
                htmlFor={branchNameId}
                className="mb-2 block text-xs font-semibold text-[#f4eedc]/75"
              >
                اسم الفرع
              </label>
              <input
                id={branchNameId}
                type="text"
                value={branchName}
                onChange={(event) => {
                  setBranchName(event.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="مثال: فرع المعادي"
                maxLength={80}
                autoComplete="off"
                disabled={isCreating}
                aria-invalid={Boolean(createError)}
                aria-describedby={createError ? `${branchNameId}-error` : undefined}
                className="h-12 w-full rounded-xl border border-[#f4eedc]/15 bg-[#080807] px-4 text-sm text-[#f8f1dc] placeholder:text-[#f4eedc]/25 transition focus:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
              {createError && (
                <p id={`${branchNameId}-error`} role="alert" className="mt-2 text-xs text-red-300">
                  {createError}
                </p>
              )}
              <button
                type="submit"
                disabled={!canCreate}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-4 text-sm font-bold text-[#0b0a08] transition hover:bg-[#f0d060] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0d060] focus-visible:ring-offset-2 focus-visible:ring-offset-[#11110f] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isCreating ? (
                  <>
                    <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span>جارٍ إنشاء الفرع</span>
                  </>
                ) : (
                  <>
                    <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2.5} />
                    <span>إنشاء الفرع</span>
                    <ChevronLeft aria-hidden="true" className="mr-auto h-4 w-4" />
                  </>
                )}
              </button>
            </form>
            <div className="mt-6 flex items-center gap-2 border-t border-[#f4eedc]/[0.08] pt-4 text-[11px] text-[#f4eedc]/35">
              {online ? (
                <Wifi aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300/75" />
              ) : (
                <WifiOff aria-hidden="true" className="h-3.5 w-3.5 text-[#f0d060]/75" />
              )}
              <span>
                {online
                  ? "سيتم حفظ الفرع ومزامنته تلقائياً"
                  : "سيُحفظ الفرع محلياً حتى عودة الاتصال"}
              </span>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

export default BranchSelector;
