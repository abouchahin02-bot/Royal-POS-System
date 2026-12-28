import { useSyncExternalStore } from "react";

export type AppLanguage = "ar" | "en";

const KEY = "royal_pos_language";
const listeners = new Set<() => void>();

function read(): AppLanguage {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

let current: AppLanguage = read();

function applyToDocument(lang: AppLanguage) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

// ✅ تطبيق اللغة فور تحميل الملف
applyToDocument(current);

function setLanguage(next: AppLanguage) {
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {}
  applyToDocument(next);
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useLanguage() {
  const language = useSyncExternalStore(subscribe, () => current);
  const t = (ar: string, en: string) => (language === "en" ? en : ar);
  return { language, setLanguage, t };
}

// ✅ تصدير دالة للحصول على اللغة الحالية من خارج React (مثلاً في App.tsx)
export function getCurrentLanguage(): AppLanguage {
  return current;
}
