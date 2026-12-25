import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

interface DrawerToggleProps {
  onClick: () => void;
}

const POS_STORAGE_KEY = "royal_pos_drawer_toggle_top_v1";
const TOP_MARGIN = 90; // مسافة أمان من أعلى الشاشة (تحت الهيدر والشارة العلوية)
const BOTTOM_MARGIN = 160; // مسافة أمان من أسفل الشاشة (فوق الشريط السفلي)

function getDefaultTop() {
  return Math.max(TOP_MARGIN, Math.round(window.innerHeight / 2 - 28));
}

function clampTop(value: number) {
  const minTop = TOP_MARGIN;
  const maxTop = Math.max(minTop, window.innerHeight - BOTTOM_MARGIN);
  return Math.min(Math.max(value, minTop), maxTop);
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

  useEffect(() => {
    const onResize = () => {
      setTop((current) => clampTop(current));
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  const persistTop = (value: number) => {
    try {
      window.localStorage.setItem(POS_STORAGE_KEY, String(Math.round(value)));
    } catch {
      // ignore
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const startY = e.clientY;
    const startTop = topRef.current;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dy) > 6) {
        moved = true;
        setDragging(true);
      }
      if (moved) {
        if (ev.cancelable) ev.preventDefault();
        const nextTop = clampTop(startTop + dy);
        topRef.current = nextTop;
        setTop(nextTop);
      }
    };

    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDragging(false);
      if (moved) {
        persistTop(topRef.current);
      } else {
        onClick();
      }
    };

    const onUp = () => finish();

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onClick={(e) => e.preventDefault()}
      style={{ top: `${top}px`, touchAction: "none" }}
      className={`fixed right-0 z-[55] group select-none transition-transform duration-150 ${
        dragging ? "scale-110" : ""
      }`}
      aria-label="فتح الإعدادات (اسحب للأعلى أو للأسفل لتغيير الموضع)"
      title="اسحب لتغيير موضع المقبض"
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
