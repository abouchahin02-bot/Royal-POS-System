import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

interface DrawerToggleProps {
  onClick: () => void;
}

const POS_STORAGE_KEY = "royal_pos_drawer_toggle_top_v1";
const TOP_MARGIN = 90;
const BOTTOM_MARGIN = 160;

function getDefaultTop() {
  return Math.max(TOP_MARGIN, Math.round(window.innerHeight / 2 - 28));
}

function clampTop(value: number) {
  const minTop = TOP_MARGIN;
  const maxTop = Math.max(minTop, window.innerHeight - BOTTOM_MARGIN);
  return Math.min(Math.max(value, minTop), maxTop);
}

interface AndroidPrintBridge {
  setHandleDragging?: (dragging: boolean) => void;
  setGestureExclusion?: (left: number, top: number, right: number, bottom: number) => void;
}

export default function DrawerToggle({ onClick }: DrawerToggleProps) {
  const [top, setTop] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(POS_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 0) return clampTop(saved);
    } catch {
      // ignore
    }
    return getDefaultTop();
  });

  const [dragging, setDragging] = useState(false);
  const topRef = useRef(top);
  topRef.current = top;
  const btnRef = useRef<HTMLButtonElement>(null);

  const bridge = (window as unknown as { AndroidPrint?: AndroidPrintBridge }).AndroidPrint;

  const updateGestureExclusion = () => {
    const el = btnRef.current;
    if (!el || !bridge?.setGestureExclusion) return;
    const rect = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const pad = 10;
    const left = Math.round((rect.left - pad) * dpr);
    const topPx = Math.round((rect.top - pad) * dpr);
    const right = Math.round((rect.right + pad) * dpr);
    const bottom = Math.round((rect.bottom + pad) * dpr);
    bridge.setGestureExclusion(left, topPx, right, bottom);
  };

  useEffect(() => {
    updateGestureExclusion();
    const onResize = () => {
      setTop((cur) => clampTop(cur));
      window.setTimeout(updateGestureExclusion, 50);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      bridge?.setGestureExclusion?.(0, 0, 0, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    updateGestureExclusion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top]);

  const persistTop = (value: number) => {
    try {
      window.localStorage.setItem(POS_STORAGE_KEY, String(Math.round(value)));
    } catch {
      // ignore
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    // منع أي سلوك افتراضي (تمرير، إيماءة رجوع، تحديد نص...)
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const startY = e.clientY;
    const startTop = topRef.current;
    let moved = false;

    setDragging(true);
    bridge?.setHandleDragging?.(true);

    const handleMove = (ev: PointerEvent) => {
      // نستخدم الإحداثي العمودي فقط؛ الحركة الأفقية تُتجاهل تماماً
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dy) > 6) {
        moved = true;
      }
      if (moved) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
        const nextTop = clampTop(startTop + dy);
        topRef.current = nextTop;
        setTop(nextTop);
      }
    };

    const finish = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      window.removeEventListener("touchmove", handleTouchMove as EventListener);

      setDragging(false);
      bridge?.setHandleDragging?.(false);

      if (moved) {
        persistTop(topRef.current);
        updateGestureExclusion();
      } else {
        // ضغطة واحدة فقط (بدون سحب) → فتح الإعدادات
        onClick();
      }
    };

    const handleUp = () => finish();

    const handleTouchMove = (ev: TouchEvent) => {
      // منع WebView/النظام من اعتبار السحب إيماءة رجوع أو تمرير
      if (ev.cancelable) ev.preventDefault();
    };

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => e.preventDefault()}
      draggable={false}
      style={{
        top: `${top}px`,
        touchAction: "none",
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTouchCallout: "none",
      }}
      className={`fixed right-0 z-[55] group select-none ${
        dragging ? "scale-105" : ""
      } transition-transform duration-150`}
      aria-label="فتح الإعدادات (اضغط للفتح أو اسحب للأعلى/الأسفل لتغيير الموضع)"
      title="اضغط للفتح · اسحب للأعلى/الأسفل لتغيير الموضع"
    >
      <div className="relative flex items-center justify-center w-7 h-14 rounded-l-xl overflow-hidden">
        <div className="absolute inset-0 gold-gradient opacity-80 group-hover:opacity-100 transition-opacity" />
        <ChevronRight
          size={18}
          className="relative text-black transform rotate-180 group-hover:translate-x-0.5 transition-transform"
        />
      </div>
    </button>
  );
}
