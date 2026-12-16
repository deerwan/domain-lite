import { useEffect, useState } from "react";
import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "auto";
export type EffectiveThemeMode = "light" | "dark";

const THEME_KEY = "domain-lite-theme";
const SIDEBAR_KEY = "domain-lite-sidebar-collapsed";

function readTheme(): ThemeMode {
  const value = localStorage.getItem(THEME_KEY);
  return value === "dark" || value === "auto" ? value : "light";
}

function readCollapsed(): boolean {
  return localStorage.getItem(SIDEBAR_KEY) === "1";
}

interface UIState {
  mode: ThemeMode;
  sidebarCollapsed: boolean;
  setMode: (mode: ThemeMode) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

export const useUIStore = create<UIState>(set => ({
  mode: readTheme(),
  sidebarCollapsed: readCollapsed(),
  setMode: mode => {
    localStorage.setItem(THEME_KEY, mode);
    set({ mode });
  },
  setSidebarCollapsed: collapsed => {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
    set({ sidebarCollapsed: collapsed });
  }
}));

function getSystemTheme(): EffectiveThemeMode {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function useEffectiveTheme(): EffectiveThemeMode {
  const mode = useUIStore(state => state.mode);
  const [systemMode, setSystemMode] = useState<EffectiveThemeMode>(getSystemTheme);

  useEffect(() => {
    if (mode !== "auto") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemMode(query.matches ? "dark" : "light");
    update();
    if (query.addEventListener) {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, [mode]);

  return mode === "auto" ? systemMode : mode;
}

const MOBILE_QUERY = "(max-width: 991px)";

function getIsMobile(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(getIsMobile);

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(query.matches);
    update();
    if (query.addEventListener) {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  return isMobile;
}
