function WeightEntryModal({
  productName,
  unitPrice,
  currency,
  onConfirm,
  onClose,
}: {
  productName: string;
  unitPrice: number;
  currency: string;
  onConfirm: (data: { qty: number; price: number; totalOverride?: number }) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"qty" | "total">("qty");
  const [priceInput, setPriceInput] = useState(toLatinDigitsSafe(String(unitPrice)));
  const [qtyInput, setQtyInput] = useState("");
  const [totalInput, setTotalInput] = useState("");

  const priceNum = parseFloat(cleanDecimal(priceInput)) || 0;
  const qtyNum = parseFloat(cleanDecimal(qtyInput)) || 0;
  const totalNum = parseFloat(cleanDecimal(totalInput)) || 0;

  const switchMode = (nextMode: "qty" | "total") => {
    setMode(nextMode);
    if (nextMode === "qty") {
      if (qtyInput.trim() && priceNum > 0) {
        const q = parseFloat(cleanDecimal(qtyInput)) || 0;
        setTotalInput((q * priceNum).toFixed(2));
      } else {
        setTotalInput("");
      }
    } else {
      if (totalInput.trim() && priceNum > 0) {
        const t = parseFloat(cleanDecimal(totalInput)) || 0;
        setQtyInput(String(roundQty(t / priceNum)));
      } else {
        setQtyInput("");
      }
    }
  };

  const handleQtyChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setQtyInput(cleaned);
    setMode("qty");
    if (cleaned.trim() && priceNum > 0) {
      const q = parseFloat(cleaned) || 0;
      setTotalInput((q * priceNum).toFixed(2));
    } else {
      setTotalInput("");
    }
  };

  const handleTotalChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setTotalInput(cleaned);
    setMode("total");
    if (cleaned.trim() && priceNum > 0) {
      const t = parseFloat(cleaned) || 0;
      setQtyInput(String(roundQty(t / priceNum)));
    } else {
      setQtyInput("");
    }
  };

  const handlePriceChange = (raw: string) => {
    const cleaned = cleanDecimal(raw);
    setPriceInput(cleaned);
    const p = parseFloat(cleaned) || 0;
    if (mode === "total") {
      if (totalInput.trim() && p > 0) {
        const t = parseFloat(cleanDecimal(totalInput)) || 0;
        setQtyInput(String(roundQty(t / p)));
      } else {
        setQtyInput("");
      }
    } else {
      if (qtyInput.trim() && p > 0) {
        const q = parseFloat(cleanDecimal(qtyInput)) || 0;
        setTotalInput((q * p).toFixed(2));
      } else {
        setTotalInput("");
      }
    }
  };

  const canSubmit =
    priceNum > 0 && (mode === "qty" ? qtyNum > 0 : totalNum > 0);

  const confirm = () => {
    if (priceNum <= 0) return;

    if (mode === "total") {
      const enteredTotal = Math.max(0, totalNum);
      const computedQty = roundQty(enteredTotal / priceNum);
      if (computedQty <= 0) return;
      onConfirm({
        qty: computedQty,
        price: priceNum,
        totalOverride: roundMoney(enteredTotal),
      });
    } else {
      const enteredQty = roundQty(qtyNum);
      if (enteredQty <= 0) return;
      onConfirm({
        qty: enteredQty,
        price: priceNum,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-4"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative glass-card-strong rounded-2xl w-full max-w-md p-5 animate-slide-up">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs text-muted-foreground">إضافة مادة بالوزن / ميزان</p>
            <h3 className="text-base font-bold gold-text">{productName}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4 p-1 rounded-xl bg-white/5 border border-gold/15">
          <button
            type="button"
            onClick={() => switchMode("qty")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === "qty"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            إدخال بالوزن (كغ)
          </button>
          <button
            type="button"
            onClick={() => switchMode("total")}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === "total"
                ? "gold-gradient text-black"
                : "text-muted-foreground hover:text-ivory"
            }`}
          >
            إدخال بالسعر الإجمالي
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">
              سعر الكيلو ({currency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={priceInput}
              onChange={(e) => handlePriceChange(e.target.value)}
              className="w-full bg-white/5 border border-gold/20 rounded-xl px-3 py-2.5 text-sm text-ivory numeric focus:outline-none focus:border-gold/50"
              dir="ltr"
            />
          </div>

          {mode === "qty" ? (
            <>
              <div>
                <label className="text-xs text-gold mb-1 block">الوزن (كغ)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => handleQtyChange(e.target.value)}
                  placeholder="0.000"
                  autoFocus
                  className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric placeholder:text-muted-foreground/40 focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
              <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">السعر الإجمالي</span>
                <span className="text-base font-bold text-gold numeric">
                  {qtyInput.trim() && priceNum > 0
                    ? `${(qtyNum * priceNum).toFixed(2)} ${currency}`
                    : `0.00 ${currency}`}
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="text-xs text-gold mb-1 block">
                  السعر الإجمالي ({currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={totalInput}
                  onChange={(e) => handleTotalChange(e.target.value)}
                  placeholder="0.00"
                  autoFocus
                  className="w-full bg-white/5 border border-gold/30 rounded-xl px-3 py-2.5 text-sm text-ivory numeric placeholder:text-muted-foreground/40 focus:outline-none focus:border-gold/60"
                  dir="ltr"
                />
              </div>
              <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">الوزن المحسوب</span>
                <span className="text-base font-bold text-gold numeric">
                  {totalInput.trim() && priceNum > 0
                    ? `${roundQty(totalNum / priceNum)} كغ`
                    : "—"}
                </span>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={confirm}
          disabled={!canSubmit}
          className="w-full mt-5 py-3 rounded-xl gold-gradient text-black font-bold text-sm disabled:opacity-40"
        >
          إضافة إلى الفاتورة
        </button>
      </div>
    </div>
  );
}
