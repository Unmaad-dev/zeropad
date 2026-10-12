import { useSyncExternalStore } from "react";

/*
 * Light or dark, or follow the system. The choice is remembered on this PC and applied to
 * <html> as a `dark` / `light` class, which the tokens in index.css switch on.
 */

export type ThemePreference = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const KEY = "zeropad.theme";
const media =
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;
const listeners = new Set<() => void>();

let preference: ThemePreference = read();

function read(): ThemePreference {
  try {
    const value = localStorage.getItem(KEY);
    if (value === "light" || value === "dark" || value === "system")
      return value;
  } catch {
    // Storage can be unavailable; fall back to the system look.
  }
  return "system";
}

function resolve(choice: ThemePreference): Theme {
  if (choice !== "system") return choice;
  return media && !media.matches ? "light" : "dark";
}

/** Put the current theme on the document. Called once before the first render. */
export function applyTheme() {
  const theme = resolve(preference);
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#0b0d10" : "#fafafa");
}

export function setThemePreference(next: ThemePreference) {
  preference = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Not remembered, but still applied for this session.
  }
  applyTheme();
  listeners.forEach((listener) => listener());
}

media?.addEventListener("change", () => {
  if (preference !== "system") return;
  applyTheme();
  listeners.forEach((listener) => listener());
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => `${preference}:${resolve(preference)}`;

export function useTheme() {
  const value = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [choice, theme] = value.split(":") as [ThemePreference, Theme];
  return { preference: choice, theme, setPreference: setThemePreference };
}
