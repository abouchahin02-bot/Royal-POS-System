import { Plus, ScanBarcode } from "lucide-react";
import { useLanguage } from "../lib/language";

interface UnknownBarcodeDialogProps {
  barcode: string;
  onAddProduct: () => void;
  onRescan: () => void;
}

export default function UnknownBarcodeDialog({
  barcode,
  onAddProduct,
  onRescan,
}: UnknownBarcodeDialogProps) {
  const { t, language } = useLanguage();

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-sm"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unknown-barcode-title"
        aria-describedby="unknown-barcode-description"
        className="w-full max-w-md max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-3xl border border-gold/25 bg-[#11100d] p-6 text-center shadow-[0_24px_90px_rgba(0,0,0,0.7)] animate-slide-up"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10 text-gold shadow-[0_0_28px_rgba(212,175,55,0.15)]">
          <ScanBarcode size={30} strokeWidth={1.8} aria-hidden="true" />
        </div>

        <p
          className="mt-3 break-all rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-xl font-semibold tracking-wider text-ivory"
          dir="ltr"
          aria-label={t(`الباركود ${barcode}`, `Barcode ${barcode}`)}
        >
          {barcode}
        </p>

        <h2 id="unknown-barcode-title" className="mt-5 text-xl font-bold text-ivory">
          {t("يبدو أنه منتج جديد!", "Looks like a new product!")}
        </h2>
        <p
          id="unknown-barcode-description"
          className="mx-auto mt-2 max-w-sm text-sm leading-7 text-muted-foreground"
        >
          {t(
            "هذا الباركود غير مسجل في النظام. هل تريد إعادة المسح للتأكد من الرقم أم إضافته كمنتج جديد؟",
            "This barcode is not registered in the system. Do you want to rescan to confirm the number or add it as a new product?"
          )}
        </p>

        <div className="mt-6 grid gap-3">
          <button
            type="button"
            onClick={onAddProduct}
            className="flex w-full items-center justify-center gap-2 rounded-xl gold-gradient py-3.5 text-sm font-bold text-black shadow-[0_0_24px_rgba(212,175,55,0.2)] transition-transform active:scale-[0.98]"
          >
            <Plus size={18} aria-hidden="true" />
            {t("إضافة منتج جديد", "Add New Product")}
          </button>
          <button
            type="button"
            onClick={onRescan}
            className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-3 text-sm font-semibold text-ivory transition-colors hover:border-gold/35 hover:bg-gold/5"
          >
            {t("إعادة المسح", "Rescan")}
          </button>
        </div>
      </section>
    </div>
  );
}
