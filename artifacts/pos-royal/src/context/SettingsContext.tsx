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

export function SettingsProvider({ children, branchId }: { children: ReactNode; branchId: string }) {
  const [settings, setSettings] = useState<AppSettings>(() => getSettings(branchId));

  useEffect(() => {
    const root = document.documentElement;
    const fontMap: Record<string, string> = {
      cairo: '"Cairo", "Tajawal", sans-serif',
      tajawal: '"Tajawal", "Cairo", sans-serif',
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
