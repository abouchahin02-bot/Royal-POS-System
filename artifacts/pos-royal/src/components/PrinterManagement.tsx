import { useState } from "react";
import {
  ArrowRight,
  Bluetooth,
  Check,
  ChevronDown,
  HelpCircle,
  Link,
  Monitor,
  Network,
  Plus,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import { useLanguage } from "../lib/language";
import type { PrinterConnectionType, PrinterDevice, Receipt } from "../types";
import { requestBluetoothPrinter } from "../services/printerService";
import { printReceipt } from "./ReceiptPrinter";

function makeTestReceipt(): Receipt {
  return {
    id: `test-${Date.now()}`,
    items: [{ productId: "printer-test", name: "Test Receipt / إيصال اختبار", price: 100, cost: 0, qty: 1 }],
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
  const { t, language } = useLanguage();

  const typeLabels: Record<PrinterConnectionType, string> = {
    bluetooth: "Bluetooth",
    network: t("شبكة LAN / IP", "LAN / IP Network"),
    system: t("طباعة A4 داخلية", "Internal A4 Print"),
  };

  const [type, setType] = useState<PrinterConnectionType>("network");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [port, setPort] = useState("9100");
  const [serviceUuid, setServiceUuid] = useState("");
  const [characteristicUuid, setCharacteristicUuid] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState("list");
  const [showHelp, setShowHelp] = useState(false);

  const printerSettings = settings.printer;
  const updatePrinter = (partial: Partial<typeof printerSettings>) => {
    updateSettings({ printer: { ...printerSettings, ...partial } });
  };

  const addPrinter = (printer: PrinterDevice) => {
    const printers = [...printerSettings.printers.filter((item) => item.id !== printer.id), printer];
    updatePrinter({ printers, defaultPrinterId: printerSettings.defaultPrinterId || printer.id, name: printer.name });
  };

  const handlePairBluetooth = async () => {
    setBusy(true);
    setMessage("");
    try {
      const printer = await requestBluetoothPrinter();
      addPrinter(printer);
      setMessage(t(`تم ربط ${printer.name}`, `Connected to ${printer.name}`));
      setScreen("list");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("تعذر ربط طابعة Bluetooth", "Could not pair Bluetooth printer"));
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = () => {
    const trimmedName = name.trim() || (type === "network" ? address.trim() : t("طابعة داخلية", "Internal Printer"));
    if (!trimmedName) {
      setMessage(t("أدخل اسم الطابعة أو عنوان IP.", "Enter printer name or IP address."));
      return;
    }
    if (type === "network" && !address.trim()) {
      setMessage(t("أدخل عنوان IP للطابعة الشبكية.", "Enter IP address for network printer."));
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
    setMessage(t("تم حفظ الطابعة.", "Printer saved."));
    setScreen("list");
  };

  const removePrinter = (id: string) => {
    const remaining = printerSettings.printers.filter((printer) => printer.id !== id);
    if (remaining.length === 0) {
      setMessage(t("يجب الاحتفاظ بطابعة واحدة على الأقل.", "At least one printer must be kept."));
      return;
    }
    updatePrinter({
      printers: remaining,
      defaultPrinterId: printerSettings.defaultPrinterId === id ? remaining[0].id : printerSettings.defaultPrinterId,
    });
    setScreen("list");
  };

  const handleTest = async (printerId = printerSettings.defaultPrinterId) => {
    const target = printerSettings.printers.find((printer) => printer.id === printerId);
    if (!target) return;
    setBusy(true);
    setMessage(t(`جارٍ الإرسال إلى ${target.name}...`, `Sending to ${target.name}...`));
    try {
      await printReceipt(makeTestReceipt(), { ...settings, printer: { ...settings.printer, defaultPrinterId: printerId } });
      setMessage(t(`تم إرسال صفحة الاختبار إلى ${target.name}`, `Test page sent to ${target.name}`));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("فشل إرسال صفحة الاختبار", "Failed to send test page"));
    } finally {
      setBusy(false);
    }
  };

  const selected = printerSettings.printers.find((printer) => printer.id === screen);
  const openScreen = (next: string) => { setMessage(""); setScreen(next); };

  const describe = (printer: PrinterDevice) =>
    [typeLabels[printer.type], printer.address ? `${printer.address}:${printer.port || 9100}` : ""].filter(Boolean).join(" • ");

  return (
    <div className="flex min-h-full flex-col gap-3" dir={language === "ar" ? "rtl" : "ltr"}>
      <style>{`@keyframes printer-slide { from { transform: translateX(-40px); opacity: 0 } to { transform: none; opacity: 1 } }`}</style>

      <div key={screen} className="space-y-3" style={{ animation: "printer-slide .25s ease-out" }}>
        {screen !== "list" && (
          <button type="button" onClick={() => openScreen("list")} className="flex items-center gap-2 text-xs text-gold">
            <ArrowRight size={16} /> {t("قائمة الطابعات", "Printers List")}
          </button>
        )}

        {screen === "list" && (
          <>
            <button type="button" onClick={() => setShowHelp(!showHelp)} className="flex w-full items-center justify-between gap-2 rounded-xl gold-gradient px-3 py-3 text-xs font-semibold text-black">
              <span>{t("كيفية استخدام الطابعة (تعليمات)", "How to use the printer (instructions)")}</span>
              {showHelp ? <ChevronDown size={18} /> : <HelpCircle size={18} />}
            </button>
            {showHelp && (
              <div className="rounded-lg border border-gold/10 bg-black/20 px-3 py-2 text-[11px] leading-6 text-muted-foreground">
                <p>{t("1. اضغط «أضف طابعة جديدة» واختر نوع الاتصال.", "1. Press \"Add New Printer\" and choose connection type.")}</p>
                <p>{t("2. اضغط على بطاقة الطابعة لاختبارها أو جعلها افتراضية.", "2. Tap a printer card to test it or set as default.")}</p>
                <p>{t("3. فعّل «الطباعة الآلية» لإرسال الإيصال بعد إتمام البيع.", "3. Enable \"Auto Print\" to print after completing a sale.")}</p>
              </div>
            )}

            {printerSettings.printers.map((printer) => {
              const isDefault = printer.id === printerSettings.defaultPrinterId;
              return (
                <button
                  key={printer.id}
                  type="button"
                  onClick={() => openScreen(printer.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-right ${isDefault ? "border-gold/50 bg-gold/10" : "border-white/10 bg-white/5"}`}
                >
                  <span className="text-gold shrink-0"><PrinterTypeIcon type={printer.type} /></span>
                  <span className="block min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ivory">{printer.name}</span>
                    <span className="mt-1 block text-[10px] text-muted-foreground">{describe(printer)}</span>
                  </span>
                  {isDefault && (
                    <span className="shrink-0 text-[10px] text-gold">
                      {printerSettings.autoPrint ? t("آلي", "Auto") : t("افتراضية", "Default")}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        )}

        {selected && (
          <div className="space-y-3 rounded-xl border border-gold/20 bg-white/5 p-3">
            <div className="flex items-center gap-2 text-gold">
              <PrinterTypeIcon type={selected.type} />
              <span className="truncate text-sm font-semibold text-ivory">{selected.name}</span>
            </div>
            <p className="text-[11px] text-muted-foreground">{describe(selected)}</p>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
              <span className="text-xs text-ivory">{t("الطباعة الآلية بعد إتمام البيع", "Auto print after sale")}</span>
              <input
                type="checkbox"
                checked={printerSettings.autoPrint && selected.id === printerSettings.defaultPrinterId}
                onChange={(event) => updatePrinter({ autoPrint: event.target.checked, defaultPrinterId: selected.id, name: selected.name })}
                className="accent-gold h-4 w-4"
              />
            </label>

            {selected.id !== printerSettings.defaultPrinterId && (
              <button type="button" onClick={() => updatePrinter({ defaultPrinterId: selected.id, name: selected.name })} className="w-full rounded-lg border border-white/10 py-2.5 text-xs text-ivory hover:border-gold/30">
                {t("تعيين كافتراضية", "Set as default")}
              </button>
            )}
            <button type="button" onClick={() => void handleTest(selected.id)} disabled={busy} className="w-full rounded-lg border border-gold/30 py-2.5 text-xs text-gold hover:bg-gold/10 disabled:opacity-50">
              {t("اختبار الطباعة", "Test print")}
            </button>
            <button type="button" onClick={() => removePrinter(selected.id)} className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs text-red-300 hover:bg-red-500/10">
              <Trash2 size={14} /> {t("حذف الطابعة", "Delete printer")}
            </button>
          </div>
        )}

        {screen === "add" && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-3">
            <div className="flex items-center gap-2 text-gold">
              <Plus size={15} />
              <span className="text-xs font-semibold">{t("إضافة طابعة", "Add printer")}</span>
            </div>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("اسم الطابعة", "Printer name")} className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40" dir={language === "ar" ? "rtl" : "ltr"} />
            <select value={type} onChange={(event) => setType(event.target.value as PrinterConnectionType)} className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40" dir={language === "ar" ? "rtl" : "ltr"}>
              <option value="network" className="bg-charcoal">{t("طابعة شبكة / IP", "Network / IP printer")}</option>
              <option value="bluetooth" className="bg-charcoal">{t("طابعة Bluetooth", "Bluetooth printer")}</option>
              <option value="system" className="bg-charcoal">{t("طباعة A4 داخلية", "Internal A4 print")}</option>
            </select>

            {type === "network" && (
              <div className="grid grid-cols-[1fr_90px] gap-2" dir="ltr">
                <div className="relative">
                  <Network size={13} className="absolute left-2.5 top-2.5 text-muted-foreground" />
                  <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="192.168.1.50" className="w-full bg-black/20 border border-white/10 rounded-lg pl-8 pr-2 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40" />
                </div>
                <input value={port} onChange={(event) => setPort(event.target.value)} inputMode="numeric" placeholder="9100" className="w-full bg-black/20 border border-white/10 rounded-lg px-2 py-2 text-xs text-ivory focus:outline-none focus:border-gold/40" />
              </div>
            )}

            {type === "bluetooth" && (
              <>
                <button type="button" onClick={() => void handlePairBluetooth()} disabled={busy} className="w-full rounded-lg border border-gold/40 bg-gold/10 py-2.5 text-xs text-gold hover:bg-gold/20 disabled:opacity-50 flex items-center justify-center gap-2">
                  <Link size={14} /> {t("ربط Bluetooth واكتشاف الطابعة", "Pair Bluetooth & discover printer")}
                </button>
                <p className="text-[10px] leading-5 text-muted-foreground">
                  {t("سيتم حفظ معرّف الجهاز وإرسال ESC/POS مباشرة عبر GATT. الحقول التالية اختيارية للطابعات ذات UUID مخصص.", "The device ID will be saved and ESC/POS sent via GATT. Below fields are optional for printers with custom UUID.")}
                </p>
                <input value={serviceUuid} onChange={(event) => setServiceUuid(event.target.value)} placeholder={t("Service UUID (اختياري)", "Service UUID (optional)")} className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-[10px] text-ivory focus:outline-none focus:border-gold/40" dir="ltr" />
                <input value={characteristicUuid} onChange={(event) => setCharacteristicUuid(event.target.value)} placeholder={t("Characteristic UUID (اختياري)", "Characteristic UUID (optional)")} className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-[10px] text-ivory focus:outline-none focus:border-gold/40" dir="ltr" />
              </>
            )}

            <button type="button" onClick={handleAdd} className="w-full rounded-lg gold-gradient py-2.5 text-xs font-semibold text-black hover:brightness-110 flex items-center justify-center gap-2">
              <Plus size={14} /> {t("حفظ الطابعة", "Save printer")}
            </button>
          </div>
        )}
      </div>

      {message && (
        <div className="flex items-start gap-2 rounded-lg border border-gold/20 bg-gold/5 px-3 py-2 text-[10px] text-gold">
          {message.includes("تم") || message.toLowerCase().includes("saved") ? <Check size={13} className="mt-0.5 shrink-0" /> : <X size={13} className="mt-0.5 shrink-0" />}
          <span>{message}</span>
        </div>
      )}

      {screen === "list" && (
        <button type="button" onClick={() => openScreen("add")} className="sticky bottom-0 mt-auto flex items-center gap-2 self-end rounded-full gold-gradient px-5 py-3 text-xs font-semibold text-black shadow-lg">
          <Plus size={16} /> {t("أضف طابعة جديدة", "Add New Printer")}
        </button>
      )}
    </div>
  );
}
