import { useState } from "react";
import { Receipt as ReceiptIcon, ChevronDown, ChevronUp, Trash2, Edit2, Check, X, Printer, Copy, CheckCheck } from "lucide-react";
import type { Receipt, CartItem } from "../types";
import { useSettings } from "../context/SettingsContext";
import { printReceipt, buildReceiptText } from "./ReceiptPrinter";

interface ReceiptsPageProps {
  receipts: Receipt[];
  onUpdateReceipt: (receipt: Receipt) => void;
  onDeleteReceipt: (id: string) => void;
}

export default function ReceiptsPage({ receipts, onUpdateReceipt, onDeleteReceipt }: ReceiptsPageProps) {
  const { settings } = useSettings();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [editQty, setEditQty] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (receipt: Receipt) => {
    const text = buildReceiptText(receipt, settings);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(receipt.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const sortedReceipts = [...receipts].sort((a, b) => b.createdAt - a.createdAt);
  const filtered = searchTerm
    ? sortedReceipts.filter((r) =>
        r.items.some((i) => i.name.includes(searchTerm)) ||
        r.id.includes(searchTerm) ||
        r.customerName?.includes(searchTerm)
      )
    : sortedReceipts;

  const todayTotal = sortedReceipts
    .filter((r) => {
      const today = new Date();
      const d = new Date(r.createdAt);
      return d.toDateString() === today.toDateString();
    })
    .reduce((s, r) => s + r.total, 0);

  const handleStartEdit = (item: CartItem) => {
    const key = item.variantId || item.productId;
    setEditingItemKey(key);
    setEditQty(item.qty.toString());
    setEditPrice(item.price.toString());
  };

  const handleSaveEdit = (receipt: Receipt, item: CartItem) => {
    const newQty = parseInt(editQty) || 0;
    const newPrice = parseFloat(editPrice) || 0;
    let updatedItems: CartItem[];
    if (newQty <= 0) {
      updatedItems = receipt.items.filter((i) => (i.variantId || i.productId) !== (item.variantId || item.productId));
    } else {
      updatedItems = receipt.items.map((i) =>
        (i.variantId || i.productId) === (item.variantId || item.productId)
          ? { ...i, qty: newQty, price: newPrice }
          : i
      );
    }
    const newTotal = updatedItems.reduce((s, i) => s + i.price * i.qty, 0);
    const newProfit = updatedItems.reduce((s, i) => s + (i.price - i.cost) * i.qty, 0);
    onUpdateReceipt({ ...receipt, items: updatedItems, total: newTotal - receipt.discount, profit: newProfit - receipt.discount });
    setEditingItemKey(null);
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleDateString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="flex flex-col h-full pb-16" dir="rtl">
      <div className="glass-card-strong border-b border-gold/20 px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold gold-text">الفواتير</h1>
          <div className="px-3 py-1.5 rounded-lg bg-gold/10 border border-gold/20">
            <span className="text-[10px] text-muted-foreground">مبيعات اليوم</span>
            <span className="text-sm font-bold text-gold numeric mr-1">{todayTotal.toFixed(2)} {settings.currency}</span>
          </div>
        </div>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="بحث في الفواتير..."
          className="w-full bg-white/5 border border-gold/20 rounded-xl px-4 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/40"
        />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
            <ReceiptIcon size={32} className="mb-2 opacity-40" />
            <p className="text-sm">لا توجد فواتير</p>
          </div>
        ) : (
          filtered.map((receipt) => {
            const isExpanded = expandedId === receipt.id;
            return (
              <div key={receipt.id} className="glass-card rounded-xl overflow-hidden animate-slide-up">
                <button
                  onClick={() => setExpandedId(isExpanded ? null : receipt.id)}
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/3 transition-colors"
                >
                  <div className="flex items-center gap-3 text-right">
                    <div className="w-8 h-8 rounded-lg gold-gradient flex items-center justify-center shrink-0">
                      <ReceiptIcon size={14} className="text-black" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{formatDate(receipt.createdAt)}</p>
                      <p className="text-[10px] text-muted-foreground">{receipt.items.length} عناصر</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gold numeric">{receipt.total.toFixed(2)} {settings.currency}</span>
                    {isExpanded ? <ChevronUp size={14} className="text-muted-foreground" /> : <ChevronDown size={14} className="text-muted-foreground" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-gold/10 px-4 py-2 space-y-1 animate-slide-up">
                    {receipt.items.map((item) => {
                      const key = item.variantId || item.productId;
                      const isEditing = editingItemKey === key;
                      if (isEditing) {
                        return (
                          <div key={key} className="flex items-center gap-2 bg-white/3 rounded-lg px-2.5 py-2">
                            <span className="text-xs text-ivory flex-1 truncate">{item.name}</span>
                            <input
                              type="number"
                              value={editQty}
                              onChange={(e) => setEditQty(e.target.value)}
                              className="w-12 bg-white/5 border border-gold/20 rounded px-1.5 py-0.5 text-xs numeric text-ivory focus:outline-none"
                              dir="ltr"
                            />
                            <span className="text-[10px] text-muted-foreground">x</span>
                            <input
                              type="number"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              className="w-16 bg-white/5 border border-gold/20 rounded px-1.5 py-0.5 text-xs numeric text-ivory focus:outline-none"
                              dir="ltr"
                              step="0.01"
                            />
                            <button onClick={() => handleSaveEdit(receipt, item)} className="p-1 text-green-400">
                              <Check size={14} />
                            </button>
                            <button onClick={() => setEditingItemKey(null)} className="p-1 text-muted-foreground">
                              <X size={14} />
                            </button>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={key}
                          onClick={() => handleStartEdit(item)}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/3 transition-colors group"
                        >
                          <span className="text-xs text-ivory flex-1 truncate text-right">{item.name}</span>
                          <span className="text-[10px] text-muted-foreground numeric">{item.qty} x {item.price.toFixed(2)}</span>
                          <span className="text-xs font-bold text-gold numeric">{(item.qty * item.price).toFixed(2)}</span>
                          <Edit2 size={10} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      );
                    })}
                    {receipt.discount > 0 && (
                      <div className="flex justify-between px-2.5 py-1 text-[10px] text-muted-foreground">
                        <span>خصم</span>
                        <span className="numeric text-red-400">-{receipt.discount.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-2 border-t border-gold/10">
                      {(receipt.paymentMethod || (receipt.remainingAmount ?? 0) > 0) && (
                        <div className="w-full mb-2 rounded-lg bg-white/3 border border-gold/10 px-2.5 py-2 text-[10px]">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">
                              طريقة الدفع:{" "}
                              <span className="text-ivory">
                                {receipt.paymentMethod === "credit"
                                  ? "دين"
                                  : receipt.paymentMethod === "partial"
                                    ? "دفع جزئي"
                                    : "نقداً"}
                              </span>
                            </span>
                            <span className="numeric text-green-300">
                              مدفوع {(receipt.paidAmount ?? receipt.total).toFixed(2)}
                            </span>
                          </div>
                          {(receipt.remainingAmount ?? 0) > 0 && (
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-muted-foreground">
                                المدين: <span className="text-ivory">{receipt.debtorName || "غير محدد"}</span>
                              </span>
                              <span className="numeric text-red-300">
                                متبقي {(receipt.remainingAmount ?? 0).toFixed(2)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => printReceipt(receipt, settings)}
                          className="p-1.5 rounded-lg hover:bg-gold/10 text-gold text-[10px] flex items-center gap-1 border border-gold/20"
                        >
                          <Printer size={12} />
                          طباعة
                        </button>
                        <button
                          onClick={() => handleCopy(receipt)}
                          className={`p-1.5 rounded-lg text-[10px] flex items-center gap-1 border transition-all duration-200 ${
                            copiedId === receipt.id
                              ? "bg-green-500/10 text-green-400 border-green-500/30"
                              : "hover:bg-white/5 text-muted-foreground border-white/10"
                          }`}
                        >
                          {copiedId === receipt.id ? <CheckCheck size={12} /> : <Copy size={12} />}
                          {copiedId === receipt.id ? "تم النسخ!" : "نسخ"}
                        </button>
                      </div>
                      <button
                        onClick={() => onDeleteReceipt(receipt.id)}
                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-400/60 text-[10px] flex items-center gap-1"
                      >
                        <Trash2 size={12} />
                        حذف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
