import type { PrinterDevice } from "../types";

const DEFAULT_BLUETOOTH_SERVICE = "000018f0-0000-1000-8000-00805f9b34fb";
const DEFAULT_BLUETOOTH_CHARACTERISTIC = "00002af1-0000-1000-8000-00805f9b34fb";

type BluetoothCharacteristicLike = {
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
};

type BluetoothDeviceLike = {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: string) => Promise<{
        getCharacteristic: (uuid: string) => Promise<BluetoothCharacteristicLike>;
      }>;
    }>;
    getPrimaryService: (uuid: string) => Promise<{
      getCharacteristic: (uuid: string) => Promise<BluetoothCharacteristicLike>;
    }>;
  };
};

type RequestDeviceOptionsLike = {
  acceptAllDevices?: boolean;
  optionalServices?: string[];
};

const bluetoothConnections = new Map<string, {
  device: BluetoothDeviceLike;
  characteristic: BluetoothCharacteristicLike;
}>();

type BluetoothApi = {
  requestDevice(options: RequestDeviceOptionsLike): Promise<BluetoothDeviceLike>;
  getDevices?: () => Promise<BluetoothDeviceLike[]>;
};

function getBluetoothApi(): BluetoothApi {
  const bluetooth = (navigator as Navigator & { bluetooth?: BluetoothApi }).bluetooth;
  if (!bluetooth) {
    throw new Error("متصفحك لا يدعم Web Bluetooth. استخدم Chrome أو Edge على جهاز يدعم Bluetooth.");
  }
  return bluetooth;
}

async function connectBluetooth(printer: PrinterDevice): Promise<{
  device: BluetoothDeviceLike;
  characteristic: BluetoothCharacteristicLike;
}> {
  const bluetooth = getBluetoothApi();
  const cached = bluetoothConnections.get(printer.id);
  if (cached?.device.gatt?.connected) return cached;

  let device: BluetoothDeviceLike | undefined;
  if (bluetooth.getDevices) {
    const knownDevices = await bluetooth.getDevices();
    device = knownDevices.find((candidate) => candidate.id === printer.id);
  }
  if (!device) {
    throw new Error("اضغط «ربط Bluetooth» من إعدادات الطابعة أولاً للسماح بالاتصال.");
  }
  if (!device.gatt) throw new Error("طابعة Bluetooth لا توفر GATT.");

  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const service = await server.getPrimaryService(printer.serviceUuid || DEFAULT_BLUETOOTH_SERVICE);
  const characteristic = await service.getCharacteristic(
    printer.characteristicUuid || DEFAULT_BLUETOOTH_CHARACTERISTIC,
  );
  const connection = { device, characteristic };
  bluetoothConnections.set(printer.id, connection);
  return connection;
}

export async function requestBluetoothPrinter(): Promise<PrinterDevice> {
  const bluetooth = getBluetoothApi();
  const serviceUuid = DEFAULT_BLUETOOTH_SERVICE;
  const device = await bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [serviceUuid],
  });
  if (!device.gatt) throw new Error("الجهاز المحدد لا يدعم اتصال GATT.");

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(serviceUuid);
  const characteristic = await service.getCharacteristic(DEFAULT_BLUETOOTH_CHARACTERISTIC);
  bluetoothConnections.set(device.id, { device, characteristic });

  return {
    id: device.id,
    name: device.name || "طابعة Bluetooth",
    type: "bluetooth",
    serviceUuid,
    characteristicUuid: DEFAULT_BLUETOOTH_CHARACTERISTIC,
    createdAt: Date.now(),
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

async function sendNetworkBytes(printer: PrinterDevice, bytes: Uint8Array): Promise<void> {
  if (!printer.address) throw new Error("عنوان IP للطابعة غير موجود.");
  const port = printer.port || 9100;
  const directUrl = `http://${printer.address}:${port}`;

  try {
    const directResponse = await fetch(directUrl, {
      method: "POST",
      mode: "cors",
      headers: { "Content-Type": "application/octet-stream" },
      body: new Blob([bytes.buffer as ArrayBuffer], { type: "application/octet-stream" }),
    });
    if (directResponse.ok || directResponse.type === "opaque") return;
  } catch {
    // Most raw 9100 printers do not expose CORS. Continue through the local TCP bridge.
  }

  const bridgeResponse = await fetch("/api/pos/print/network", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      host: printer.address,
      port,
      dataBase64: bytesToBase64(bytes),
    }),
  });
  if (!bridgeResponse.ok) {
    const details = await bridgeResponse.text().catch(() => "");
    throw new Error(details || `تعذر إرسال البيانات إلى ${printer.address}:${port}`);
  }
}

export async function sendRawBytes(printer: PrinterDevice, bytes: Uint8Array): Promise<void> {
  if (printer.type === "network") {
    await sendNetworkBytes(printer, bytes);
    return;
  }
  if (printer.type !== "bluetooth") {
    throw new Error("هذا النوع من الطابعات لا يستقبل أوامر ESC/POS الخام.");
  }

  const { characteristic } = await connectBluetooth(printer);
  const chunkSize = 180;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.slice(index, index + chunkSize);
    if ("writeValueWithResponse" in characteristic) {
      await characteristic.writeValueWithResponse?.(chunk.buffer as ArrayBuffer);
    } else {
      await characteristic.writeValue(chunk.buffer as ArrayBuffer);
    }
  }
}

export function printInHiddenIframe(html: string): void {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.title = "معاينة الفاتورة";
  iframe.style.position = "fixed";
  iframe.style.width = "1px";
  iframe.style.height = "1px";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.style.border = "0";
  iframe.srcdoc = html;
  document.body.appendChild(iframe);

  iframe.addEventListener("load", () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => iframe.remove(), 1500);
  }, { once: true });
}