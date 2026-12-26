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
  const dragStateRef = useRef<{
    active: boolean;
    startY: number;
    startTop: number;
    moved: boolean;
  } | null>(null);

  const api = (window as unknown as {
    AndroidPrint?: {
      setHandleDragging?: (d: boolean) => void;
      setGestureExclusion?: (l: number, t: number, r: number, b: number) => void;
    };
  }).AndroidPrint;

  const updateGestureExclusion = () => {
    const el = btnRef.current;
    if (!el || !api?.setGestureExclusion) return;
    const rect = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const left = Math.round((rect.left - 4) * dpr);
    const topPx = Math.round((rect.top - 4) * dpr);
    const right = Math.round((rect.right + 4) * dpr);
    const bottom = Math.round((rect.bottom + 4) * dpr);
    api.setGestureExclusion(left, topPx, right, bottom);
  };

  useEffect(() => {
    updateGestureExclusion();
    const onResize = () => {
      setTop((cur) => clampTop(cur));
      setTimeout(updateGestureExclusion, 50);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      api?.setGestureExclusion?.(0, 0, 0, 0);
    };
  }, []);

  useEffect(() => {
    updateGestureExclusion();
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
    e.preventDefault();

    const startY = e.clientY;
    const startTop = topRef.current;
    dragStateRef.current = { active: true, startY, startTop, moved: false };
    setDragging(true);
    api?.setHandleDragging?.(true);

    const onMove = (ev: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st?.active) return;

      const dy = ev.clientY - st.startY;
      if (!st.moved && Math.abs(dy) > 4) {
        st.moved = true;
      }

      if (st.moved) {
        if (ev.cancelable) ev.preventDefault();
        const nextTop = clampTop(st.startTop + dy);
        topRef.current = nextTop;
        setTop(nextTop);
      }
    };

    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);

      const st = dragStateRef.current;
      dragStateRef.current = null;
      setDragging(false);
      api?.setHandleDragging?.(false);

      if (st?.moved) {
        persistTop(topRef.current);
        updateGestureExclusion();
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
      ref={btnRef}
      type="button"
      onPointerDown={handlePointerDown}
      onClick={(e) => e.preventDefault()}
      style={{ top: `${top}px`, touchAction: "none" }}
      className={`fixed right-0 z-[55] group select-none transition-transform duration-150 ${
        dragging ? "scale-105" : ""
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
