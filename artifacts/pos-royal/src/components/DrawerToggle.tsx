import { ChevronRight } from "lucide-react";

interface DrawerToggleProps {
  onClick: () => void;
}

export default function DrawerToggle({ onClick }: DrawerToggleProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed top-1/2 -translate-y-1/2 right-0 z-[55] group"
      aria-label="فتح الإعدادات"
      style={{ touchAction: "manipulation" }}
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
