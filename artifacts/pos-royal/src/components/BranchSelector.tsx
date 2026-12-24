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

      <section className="relative mx-auto flex h-full w-full max-w-4xl flex-col justify-between overflow-hidden">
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
              <p className="text-[11px] text-[#f4eedc]/45">نقطة البيع الملكية</p>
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
            {online ? (
              <Wifi aria-hidden="true" className="h-3 w-3" />
            ) : (
              <WifiOff aria-hidden="true" className="h-3 w-3" />
            )}
            <span>{online ? "متصل" : "غير متصل"}</span>
          </div>
        </div>

        {/* المحتوى الرئيسي (يأخذ المساحة الوسطى) */}
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 py-2">
          <div className="text-center">
            <div className="mb-1.5 flex items-center justify-center gap-2 text-[#d4af37]">
              <span className="h-px w-6 bg-[#d4af37]/70" />
              <span className="text-[10px] font-semibold tracking-[0.15em]">
                بداية التشغيل
              </span>
              <span className="h-px w-6 bg-[#d4af37]/70" />
            </div>
            <h1 className="text-[clamp(1.5rem,5vw,2.2rem)] font-bold leading-tight tracking-[-0.02em] text-[#f8f1dc]">
              اختر فرعك <span className="text-[#d4af37]">للبدء بثقة.</span>
            </h1>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-[#f4eedc]/55">
              كل فرع له مخزونه وفواتيره الخاصة. اختر الموقع الذي ستديره الآن.
            </p>
          </div>

          {/* قائمة الفروع المنسدلة عند التعدد */}
          {hasMultipleBranches && (
            <div className="relative mx-auto w-full max-w-md">
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={dropdownOpen}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-[#11110f]/90 px-3.5 py-2.5 text-right transition hover:border-[#d4af37]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#d4af37]">
                    <Building2 className="h-4 w-4" strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] text-[#f4eedc]/45">الفرع المختار</span>
                    <span className="block truncate text-sm font-bold text-[#f8f1dc]">
                      {selectedBranch ? selectedBranch.name : "اختر فرعاً..."}
                    </span>
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#d4af37] transition-transform ${
                    dropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {dropdownOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
                  <div
                    role="listbox"
                    className="absolute right-0 left-0 z-20 mt-2 max-h-48 overflow-y-auto rounded-2xl border border-[#d4af37]/40 bg-[#11110f] p-1.5 shadow-2xl"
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
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-right transition ${
                            isSelected
                              ? "bg-[#d4af37]/15 text-[#d4af37]"
                              : "text-[#f8f1dc] hover:bg-white/5"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Building2 className="h-4 w-4 shrink-0 text-[#d4af37]" />
                            <span className="truncate text-xs font-semibold">{branch.name}</span>
                            <span className="font-mono text-[9px] text-[#f4eedc]/35">
                              #{String(index + 1).padStart(2, "0")}
                            </span>
                          </span>
                          {isSelected && <Check className="h-4 w-4 shrink-0 text-[#d4af37]" />}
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
                className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-4 text-xs font-bold text-[#0b0a08] transition hover:bg-[#f0d060] disabled:opacity-40"
              >
                <span>دخول الفرع المحدد</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* إذا كان هناك فرع واحد فقط */}
          {branches.length === 1 && (
            <button
              type="button"
              onClick={() => handleSelect(branches[0])}
              className="mx-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-[#d4af37]/[0.08] p-3.5 text-right transition hover:border-[#d4af37] hover:bg-[#d4af37]/[0.15]"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d4af37] text-[#0b0a08]">
                  <Building2 className="h-5 w-5" strokeWidth={1.7} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-[#f8f1dc]">
                    {branches[0].name}
                  </span>
                  <span className="block text-[10px] text-[#f4eedc]/45">
                    اضغط للدخول إلى الفرع
                  </span>
                </span>
              </span>
              <ChevronLeft className="h-5 w-5 text-[#d4af37]" />
            </button>
          )}
        </div>

        {/* إطار إضافة فرع جديد (مثبت في الأسفل بدون تمرير) */}
        <aside className="shrink-0 rounded-2xl border border-[#d4af37]/25 bg-[#11110f]/90 p-4 shadow-[0_12px_35px_rgba(0,0,0,.28)]">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.14em] text-[#d4af37]">
                فرع جديد
              </p>
              <h2 className="text-base font-bold text-[#f8f1dc]">أضف موقعاً</h2>
            </div>
            <div
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d4af37] text-[#0b0a08]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-2">
            <label htmlFor={branchNameId} className="block text-[11px] font-semibold text-[#f4eedc]/75">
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
              className="h-11 w-full rounded-xl border border-[#f4eedc]/15 bg-[#080807] px-3.5 text-sm text-[#f8f1dc] placeholder:text-[#f4eedc]/25 transition focus:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/20 disabled:opacity-60"
            />
            {createError && (
              <p id={`${branchNameId}-error`} role="alert" className="text-[11px] text-red-300">
                {createError}
              </p>
            )}
            <button
              type="submit"
              disabled={!canCreate}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-4 text-xs font-bold text-[#0b0a08] transition hover:bg-[#f0d060] disabled:opacity-40"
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

          <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#f4eedc]/[0.08] pt-2 text-[10px] text-[#f4eedc]/35">
            {online ? (
              <Wifi aria-hidden="true" className="h-3 w-3 text-emerald-300/75" />
            ) : (
              <WifiOff aria-hidden="true" className="h-3 w-3 text-[#f0d060]/75" />
            )}
            <span>
              {online
                ? "سيتم حفظ الفرع ومزامنته تلقائياً"
                : "سيُحفظ الفرع محلياً حتى عودة الاتصال"}
            </span>
          </div>
        </aside>
      </section>
    </main>
  );
}

export default BranchSelector;
