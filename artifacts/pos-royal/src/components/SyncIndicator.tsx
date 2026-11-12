import type { SyncStatus } from "../services/syncService";
import { Cloud, CloudOff, RefreshCw, Check, AlertCircle } from "lucide-react";

interface SyncIndicatorProps {
  status: SyncStatus;
  lastSyncedAt: number;
  online: boolean;
  onManualSync: () => void;
}

export default function SyncIndicator({ status, lastSyncedAt, online, onManualSync }: SyncIndicatorProps) {
  const formatTime = (ts: number) => {
    if (!ts) return null;
    const d = new Date(ts);
    return d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  };

  const configs: Record<SyncStatus, { icon: React.ReactNode; text: string; color: string }> = {
    idle: {
      icon: <Cloud size={12} />,
      text: "انقر للمزامنة",
      color: "text-muted-foreground",
    },
    syncing: {
      icon: <RefreshCw size={12} className="animate-spin" />,
      text: "مزامنة...",
      color: "text-gold",
    },
    synced: {
      icon: <Check size={12} />,
      text: lastSyncedAt ? `آخر مزامنة ${formatTime(lastSyncedAt)}` : "تمت المزامنة",
      color: "text-green-400",
    },
    error: {
      icon: <AlertCircle size={12} />,
      text: "فشل — انقر للمحاولة",
      color: "text-red-400",
    },
    offline: {
      icon: <CloudOff size={12} />,
      text: "غير متصل",
      color: "text-muted-foreground",
    },
  };

  const config = configs[status];
  const offline = !online;
  const icon = offline ? <CloudOff size={12} /> : config.icon;
  const text = offline
    ? "وضع عدم الاتصال · الحفظ محلي"
    : status === "syncing"
      ? "متصل · مزامنة..."
      : status === "error"
        ? "متصل · تعذرت المزامنة"
        : status === "synced"
          ? `متصل · ${lastSyncedAt ? `آخر مزامنة ${formatTime(lastSyncedAt)}` : "تمت المزامنة"}`
          : "متصل · البيانات تحفظ محلياً";
  const color = offline ? "text-amber-300" : config.color;

  return (
    <button
      onClick={onManualSync}
      disabled={status === "syncing" || offline}
      className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] transition-colors hover:bg-white/5 disabled:cursor-default ${color}`}
      title={offline ? "عملياتك تحفظ على هذا الجهاز وستتم مزامنتها عند عودة الاتصال" : "مزامنة البيانات مع السيرفر"}
      aria-live="polite"
    >
      {icon}
      <span>{text}</span>
    </button>
  );
}
