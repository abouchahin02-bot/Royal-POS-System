import { useState } from "react";
import {
  Bluetooth,
  Check,
  Link,
  Monitor,
  Network,
  Plus,
  Printer,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import type { PrinterConnectionType, PrinterDevice, Receipt } from "../types";
import { requestBluetoothPrinter } from "../services/printerService";
import { printReceipt } from "./ReceiptPrinter";

const typeLabels: Record<PrinterConnectionType, string> = {
  bluetooth: "Bluetooth",
  network: "شبكة LAN / IP",
  system: "طباعة A4 داخلية",
};

function makeTestReceipt(): Receipt {
  return {
    id: `test-${Date.now()}`,
    items: [{
      productId: "printer-test",
      name: "إيصال اختبار",
      price: 100,
      cost: 0,
      qty: 1,
    }],
    total: 100,
    profit: 100,
    discount: 0,
    paymentMethod: "cash",
    paidAmount: 100,
    remainingAmount: 0,
    createdAt: Date.now(),
  };
}

function PrinterTypeIcon({ type }: { type: PrinterConnectionType }) {
  if (type === "bluetooth") return <Bluetooth size={16} />;
  if (type === "network") return <Wifi size={16} />;
  return <Monitor size={16} />;
}

export default function PrinterManagement() {
  const { settings, updateSettings } = useSettings();
  const [type, setType] = useState<PrinterConnectionType>("network");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [port, setPort] = useState("9100");
  const [serviceUuid, setServiceUuid] = useState("");
  const [characteristicUuid, setCharacteristicUuid] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const printerSettings = settings.printer;
  const updatePrinter = (partial: Partial<typeof printerSettings>) => {
    updateSettings({ printer: { ...printerSettings, ...partial } });
  };

  const addPrinter = (printer: PrinterDevice) => {
    const printers = [...printerSettings.printers.filter((item) => item.id !== printer.id), printer];
    updatePrinter({
      printers,
      defaultPrinterId: printerSettings.defaultPrinterId || printer.id,
      name: printer.name,
    });
  };

  const handlePairBluetooth = async () => {
    setBusy(true);
    setMessage("");
    try {
      const printer = await requestBluetoothPrinter();
      addPrinter(printer);
      setMessage(`تم ربط ${printer.name}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر ربط طابعة Bluetooth");
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = () => {
    const trimmedName = name.trim() || (type === "network" ? address.trim() : "طابعة داخلية");
    if (!trimmedName) {
      setMessage("أدخل اسم الطابعة أو عنوان IP.");
      return;
    }
    if (type === "network" && !address.trim()) {
      setMessage("أدخل عنوان IP للطابعة الشبكية.");
      return;
    }
    const printer: PrinterDevice = {
      id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      type,
      address: type === "network" ? address.trim() : undefined,
      port: type === "network" ? Number(port) || 9100 : undefined,
      serviceUuid: type === "bluetooth" ? serviceUuid.trim() || undefined : undefined,
      characteristicUuid: type === "bluetooth" ? characteristicUuid.trim() || undefined : undefined,
      createdAt: Date.now(),
    };
    addPrinter(printer);
    setName("");
    setAddress("");
    setMessage("تم حفظ الطابعة.");
  };

  const removePrinter = (id: string) => {
    const remaining = printerSettings.printers.filter((printer) => printer.id !== id);
    if (remaining.length === 0) {
      setMessage("يجب الاحتفاظ بطابعة واحدة على الأقل.");
      return;
    }
    updatePrinter({
      printers: remaining,
      defaultPrinterId: printerSettings.defaultPrinterId === id
        ? remaining[0].id
        : printerSettings.defaultPrinterId,
    });
  };

  const handleTest = async (printerId = printerSettings.defaultPrinterId) => {
    const target = printerSettings.printers.find((printer) => printer.id === printerId);
    if (!target) return;
    setBusy(true);
    setMessage(`جارٍ الإرسال إلى ${target.name}...`);
    try {
      await printReceipt(makeTestReceipt(), {
        ...settings,
        printer: { ...settings.printer, defaultPrinterId: printerId },
      });
      setMessage(`تم إرسال صفحة الاختبار إلى ${target.name}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "فشل إرسال صفحة الاختبار");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-gold">
        <Printer size={16} />
        <span className="text-sm font-semibold">إدارة الطابعات داخل التطبيق</span>
      </div>

      <div className="rounded-xl border border-gold/20 bg-gold/5 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-ivory font-semibold">الطابعة الافتراضية</span>
          <span className="text-[10px] text-green-300 flex items-center gap-1">
            <Check size={12} /> محلية
          </span>
        </div>
        <select
          value={printerSettings.defaultPrinterId}
          onChange={(event) => {
            const target = printerSettings.printers.find((printer) => printer.id === event.target.value);
            updatePrinter({ defaultPrinterId: event.target.value, name: target?.name || printerSettings.name });
          }}
          className="w-full bg-black/30 border border-gold/20 rounded-lg px-3 py-2 text-sm text-ivory focus:outline-none focus:border-gold/50"
          dir="rtl"
        >
          {printerSettings.printers.map((printer) => (
            <option key={printer.id} value={printer.id} className="bg-charcoal">
              {printer.name} — {typeLabels[printer.type]}
            </option>
          ))}
        </select>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 cursor-pointer">
          <span className="text-xs text-ivory">الإرسال تلقائياً بعد إتمام البيع</span>
          <input
            type="checkbox"
            checked={printerSettings.autoPrint}
            onChange={(event) => updatePrinter({ autoPrint: event.target.checked })}
            className="accent-gold h-4 w-4"
          />
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-ivory">الطابعات المحفوظة</span>
          <span className="text-[10px] text-muted-foreground">{printerSettings.printers.length} طابعة</span>
        </div>
        <div className="space-y-2">
          {printerSettings.printers.map((printer) => {
            const isDefault = printer.id === printerSettings.defaultPrinterId;
            return (
              <div key={printer.id} className={`rounded-xl border p-3 ${isDefault ? "border-gold/50 bg-gold/10" : "border-white/10 bg-white/5"}`}>
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 text-gold"><PrinterTypeIcon type={printer.type} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-xs text-ivory font-semibold">{printer.name}</p>
                      {isDefault && <span className="text-[9px] text-gold">افتراضية</span>}
                    </div>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {typeLabels[printer.type]}
                      {printer.address ? ` · ${printer.address}:${printer.port || 9100}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePrinter(printer.id)}
                    className="p-1.5 rounded-lg text-red-300/70 hover:bg-red-500/10"
                    aria-label={`حذف ${printer.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="mt-2 flex gap-2">
                  {!isDefault && (
                    <button
                      type="button"
                      onClick={() => updatePrinter({ defaultPrinterId: printer.id, name: printer.name })}
                      className="flex-1 rounded-lg border border-white/10 py-1.5 text-[10px] text-muted-foreground hover:border-gold/30 hover:text-gold"
                    >
                      تعيين كافتراضية
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleTest(printer.id)}
                    disabled={busy}
                    className="flex-1 rounded-lg border border-gold/30 py-1.5 text-[10px] text-gold hover:bg-gold/10 disabled:opacity-50"
                  >
                    اختبار
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-3">
        <div className="flex items-center gap-2 text-gold">
          <Plus size={15} />
          <span className="text-xs font-semibold">إضافة طابعة</span>
        </div>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="اسم الطابعة"
          className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40"
          dir="rtl"
        />
        <select
          value={type}
          onChange={(event) => setType(event.target.value as PrinterConnectionType)}
          className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40"
          dir="rtl"
        >
          <option value="network" className="bg-charcoal">طابعة شبكة / IP</option>
          <option value="bluetooth" className="bg-charcoal">طابعة Bluetooth</option>
          <option value="system" className="bg-charcoal">طباعة A4 داخلية</option>
        </select>

        {type === "network" && (
          <div className="grid grid-cols-[1fr_90px] gap-2" dir="ltr">
            <div className="relative">
              <Network size={13} className="absolute left-2.5 top-2.5 text-muted-foreground" />
              <input
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="192.168.1.50"
                className="w-full bg-black/20 border border-white/10 rounded-lg pl-8 pr-2 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40"
              />
            </div>
            <input
              value={port}
              onChange={(event) => setPort(event.target.value)}
              inputMode="numeric"
              placeholder="9100"
              className="w-full bg-black/20 border border-white/10 rounded-lg px-2 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40"
            />
          </div>
        )}

        {type === "bluetooth" && (
          <>
            <button
              type="button"
              onClick={() => void handlePairBluetooth()}
              disabled={busy}
              className="w-full rounded-lg border border-gold/40 bg-gold/10 py-2.5 text-xs text-gold hover:bg-gold/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Link size={14} />
              ربط Bluetooth واكتشاف الطابعة
            </button>
            <p className="text-[10px] leading-5 text-muted-foreground">
              سيتم حفظ معرّف الجهاز وإرسال ESC/POS مباشرة عبر GATT. الحقول التالية اختيارية للطابعات ذات UUID مخصص.
            </p>
            <input
              value={serviceUuid}
              onChange={(event) => setServiceUuid(event.target.value)}
              placeholder="Service UUID (اختياري)"
              className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-[10px] text-ivory focus:outline-none focus:border-gold/40"
              dir="ltr"
            />
            <input
              value={characteristicUuid}
              onChange={(event) => setCharacteristicUuid(event.target.value)}
              placeholder="Characteristic UUID (اختياري)"
              className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-[10px] text-ivory focus:outline-none focus:border-gold/40"
              dir="ltr"
            />
          </>
        )}

        <button
          type="button"
          onClick={handleAdd}
          className="w-full rounded-lg gold-gradient py-2.5 text-xs font-semibold text-black hover:brightness-110 flex items-center justify-center gap-2"
        >
          <Plus size={14} /> حفظ الطابعة
        </button>
      </div>

      <div className="rounded-lg border border-gold/10 bg-black/20 px-3 py-2 text-[10px] leading-5 text-muted-foreground">
        <p>58mm أو 80mm للطابعات الحرارية، وA4 للطباعة الداخلية عبر إطار مخفي.</p>
        <p>تُحفظ القائمة والطابعة الافتراضية في localStorage الخاص بالفرع.</p>
      </div>

      {message && (
        <div className="flex items-start gap-2 rounded-lg border border-gold/20 bg-gold/5 px-3 py-2 text-[10px] text-gold">
          {message.includes("تم") ? <Check size={13} className="mt-0.5 shrink-0" /> : <X size={13} className="mt-0.5 shrink-0" />}
          <span>{message}</span>
        </div>
      )}
    </div>
  );
}