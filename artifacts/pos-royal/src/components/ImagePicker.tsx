import { useRef } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";

interface ImagePickerProps {
  value?: string;
  onChange: (url: string | undefined) => void;
  size?: "sm" | "md";
}

async function compressImage(file: File, maxPx = 300): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const ratio = Math.min(maxPx / img.width, maxPx / img.height, 1);
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = ev.target!.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function ImagePicker({ value, onChange, size = "md" }: ImagePickerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    try {
      const url = await compressImage(file);
      onChange(url);
    } catch {
      /* ignore compression errors */
    }
  };

  const isSmall = size === "sm";
  const boxSize = isSmall ? "w-14 h-14" : "w-20 h-20";
  const iconSize = isSmall ? 14 : 20;

  if (value) {
    return (
      <div className={`relative ${boxSize} rounded-xl overflow-hidden border border-gold/30 group shrink-0`}>
        <img src={value} alt="" className="w-full h-full object-cover" />
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Trash2 size={iconSize} className="text-red-400" />
        </button>
      </div>
    );
  }

  return (
    <div className={`flex gap-1.5 ${isSmall ? "" : ""}`}>
      {/* Camera capture */}
      <button
        type="button"
        onClick={() => camRef.current?.click()}
        className={`${boxSize} rounded-xl flex flex-col items-center justify-center gap-1 bg-white/5 border border-gold/20 text-gold hover:bg-gold/10 transition-colors`}
        title="التقاط صورة"
      >
        <Camera size={iconSize} />
        {!isSmall && <span className="text-[9px] text-muted-foreground">كاميرا</span>}
      </button>

      {/* Gallery / file */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className={`${boxSize} rounded-xl flex flex-col items-center justify-center gap-1 bg-white/5 border border-gold/20 text-gold hover:bg-gold/10 transition-colors`}
        title="اختر من المعرض"
      >
        <ImagePlus size={iconSize} />
        {!isSmall && <span className="text-[9px] text-muted-foreground">معرض</span>}
      </button>

      {/* Hidden file inputs */}
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}
