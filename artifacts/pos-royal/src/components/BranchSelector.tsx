import { useId, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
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

/**
 * The branch hand-off screen is intentionally state-light: the parent owns
 * the branch collection and persistence, while this component owns only the
 * temporary selection and create form state.
 */
export function BranchSelector({
  branches,
  online,
  onSelect,
  onCreate,
}: BranchSelectorProps) {
  const branchNameId = useId();
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [branchName, setBranchName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const trimmedName = branchName.trim();
  const canCreate = trimmedName.length > 0 && !isCreating;

  const handleSelect = (branch: Branch) => {
    setSelectedBranchId(branch.id);
    onSelect(branch);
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

            <div className="mb-3 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-[#f8f1dc]">الفروع المسجلة</h2>
                <p className="mt-1 text-xs text-[#f4eedc]/40">
                  {branches.length
                    ? `${branches.length} ${branches.length === 1 ? "فرع" : "فروع"} متاحة`
                    : "لا توجد فروع بعد"}
                </p>
              </div>
              {selectedBranchId && (
                <span className="text-xs text-[#d4af37]">تم اختيار الفرع</span>
              )}
            </div>

            {branches.length > 0 ? (
              <div
                aria-label="الفروع المسجلة"
                className="grid gap-3 sm:grid-cols-2"
                role="list"
              >
                {branches.map((branch, index) => {
                  const isSelected = selectedBranchId === branch.id;
                  return (
                    <div key={branch.id} role="listitem">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelect(branch)}
                        className={`group relative flex min-h-[100px] w-full items-center gap-3 overflow-hidden rounded-2xl border p-4 text-right transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f0d060] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807] ${
                          isSelected
                            ? "border-[#d4af37] bg-[#d4af37]/[0.13] shadow-[0_12px_35px_rgba(212,175,55,.11)]"
                            : "border-[#f0eedc]/[0.11] bg-[#11110f]/80 hover:border-[#d4af37]/60 hover:bg-[#d4af37]/[0.07]"
                        }`}
                      >
                      <span
                        aria-hidden="true"
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-[#d4af37] transition ${
                          isSelected
                            ? "border-[#d4af37]/70 bg-[#d4af37] text-[#0b0a08]"
                            : "border-[#d4af37]/25 bg-[#d4af37]/[0.08] group-hover:border-[#d4af37]/60"
                        }`}
                      >
                        <Building2 className="h-5 w-5" strokeWidth={1.7} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="mb-1 block truncate text-[15px] font-bold text-[#f8f1dc]">
                          {branch.name}
                        </span>
                        <span className="block font-mono text-[10px] tracking-[0.1em] text-[#f4eedc]/35">
                          BRANCH {String(index + 1).padStart(2, "0")}
                        </span>
                      </span>
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                          isSelected
                            ? "border-[#d4af37] bg-[#d4af37] text-[#0b0a08]"
                            : "border-[#f4eedc]/15 text-transparent group-hover:border-[#d4af37]/50"
                        }`}
                      >
                        <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2.5} />
                      </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#d4af37]/30 bg-[#11110f]/65 px-6 py-9 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d4af37]/30 bg-[#d4af37]/[0.08] text-[#d4af37]">
                  <Building2 aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                </div>
                <h2 className="text-sm font-bold text-[#f8f1dc]">لا يوجد فرع حتى الآن</h2>
                <p className="mx-auto mt-2 max-w-xs text-xs leading-6 text-[#f4eedc]/45">
                  أضف أول فرع لمتابعة المخزون والمبيعات من مكان واحد.
                </p>
              </div>
            )}
          </div>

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
              <span>{online ? "سيتم حفظ الفرع ومزامنته تلقائياً" : "سيُحفظ الفرع محلياً حتى عودة الاتصال"}</span>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

export default BranchSelector;