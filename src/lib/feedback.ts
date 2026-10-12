import type { FeedbackSettings, Rgb } from "./types";
import type { LightbarLook } from "@/components/controller-diagram";

export const LIGHTBAR_PRESETS = [
  ["Zero blue", "#38bdf8"],
  ["Purple", "#a855f7"],
  ["Red", "#ef4444"],
  ["Green", "#22c55e"],
  ["Amber", "#f59e0b"],
  ["White", "#ffffff"],
] as const;

export function rgbToHex(rgb: Rgb | null, fallback = "#38bdf8") {
  return rgb
    ? "#" +
        [rgb.red, rgb.green, rgb.blue]
          .map((value) => value.toString(16).padStart(2, "0"))
          .join("")
    : fallback;
}

export function hexToRgb(hex: string): Rgb {
  return {
    red: parseInt(hex.slice(1, 3), 16),
    green: parseInt(hex.slice(3, 5), 16),
    blue: parseInt(hex.slice(5, 7), 16),
  };
}

export function isLightsOff(rgb: Rgb | null) {
  return rgb !== null && rgb.red === 0 && rgb.green === 0 && rgb.blue === 0;
}

/** How the controller's light looks with these settings (null: left as it was). */
export function lightbarLook(settings: FeedbackSettings): LightbarLook | null {
  if (!settings.lightbar) return null;
  return {
    color: rgbToHex(settings.lightbar),
    brightness: settings.brightness,
    off: isLightsOff(settings.lightbar),
  };
}
