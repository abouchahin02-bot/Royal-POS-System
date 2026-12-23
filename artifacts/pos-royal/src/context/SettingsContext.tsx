import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import type { AppSettings } from "../types";
import { DEFAULT_SETTINGS } from "../types";
import { getSettings, saveSettings } from "../services/localDB";

interface SettingsContextType {
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
}

const SettingsContext = createContext<SettingsContextType>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
});

// size يكبّر الحروف العربية فقط، أما الأرقام الإنجليزية فتبقى بخط Cairo وبحجمها
const EXTRA_FONTS = [
  { alias: "Royal Naskh", google: "Noto+Naskh+Arabic", size: "100%" },
  { alias: "Royal Kufi", google: "Reem+Kufi", size: "120%" },
  { alias: "Royal Ruqaa", google: "Aref+Ruqaa", size: "125%" },
];

async function loadExtraFont({ alias, google, size }: (typeof EXTRA_FONTS)[number]) {
  const id = `font-${google}`;
  if (document.getElementById(id)) return;
  const style = document.createElement("style");
  style.id = id;
  document.head.appendChild(style);
  try {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=${google}:wght@400;700&display=swap`);
    if (!res.ok) throw new Error("font request failed");
    const css = await res.text();
    const arabicBlocks = css.match(/@font-face\s*{[^}]*U\+06[^}]*}/g) ?? [];
    style.textContent = arabicBlocks
      .map((block) =>
        block
          .replace(/font-family:[^;]+;/, `font-family: "${alias}";`)
          .replace("{", `{ size-adjust: ${size};`),
      )
      .join("\n");
  } catch {
    style.remove(); // بدون إنترنت: نعيد المحاولة في المرة القادمة
  }
}

export function SettingsProvider({ children, branchId }: { children: ReactNode; branchId: string }) {
  const [settings, setSettings] = useState<AppSettings>(() => getSettings(branchId));

  useEffect(() => {
    EXTRA_FONTS.forEach((font) => void loadExtraFont(font));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const fontMap: Record<string, string> = {
      cairo: '"Cairo", "Tajawal", sans-serif',
      tajawal: '"Tajawal", "Cairo", sans-serif',
      naskh: '"Royal Naskh", "Cairo", sans-serif',
      kufi: '"Royal Kufi", "Cairo", sans-serif',
      ruqaa: '"Royal Ruqaa", "Cairo", sans-serif',
    };
    root.style.setProperty("--app-font", fontMap[settings.fontFamily] || fontMap.cairo);
    root.style.setProperty("--font-size-base", `${settings.fontSize}px`);
  }, [settings.fontFamily, settings.fontSize]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next, branchId);
      return next;
    });
    window.dispatchEvent(new CustomEvent("royal-pos:settings-changed", {
      detail: { branchId },
    }));
  }, [branchId]);

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
