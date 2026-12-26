import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AppSettings } from "../types";
import { DEFAULT_SETTINGS, FONT_FAMILIES } from "../types";
import { getSettings, saveSettings } from "../services/localDB";

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
});

export function SettingsProvider({
  branchId,
  children,
}: {
  branchId: string;
  children: ReactNode;
}) {
  const [settings, setSettings] = useState<AppSettings>(() => getSettings(branchId));

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next, branchId);
      return next;
    });
    window.dispatchEvent(
      new CustomEvent("royal-pos:settings-changed", { detail: { branchId } }),
    );
  };

  // ✅ تطبيق الخط المختار على كل التطبيق
  useEffect(() => {
    const font = FONT_FAMILIES[settings.fontFamily] ?? '"Cairo", sans-serif';
    document.documentElement.style.setProperty("--selected-font", font);
    document.body.style.fontFamily = font;
  }, [settings.fontFamily]);

  // ✅ تطبيق الثيم المختار على كل التطبيق
  useEffect(() => {
    const theme = settings.appTheme || "green";
    if (theme === "green") {
      document.documentElement.removeAttribute("data-app-theme");
    } else {
      document.documentElement.setAttribute("data-app-theme", theme);
    }
  }, [settings.appTheme]);

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
