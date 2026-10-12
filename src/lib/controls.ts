import type { ControllerButton, Family } from "./types";

/*
 * How buttons are named and grouped in the interface. Profiles always store canonical
 * positions (south, east, …); this only decides what a player sees, so a DualSense shows
 * Cross / L1 / Create and anything else shows the Xbox names the virtual output uses.
 */

export type Layout = "playstation" | "xbox";

export function layoutFor(family: Family | null | undefined): Layout {
  return family === "dualSense" || family === "dualShock4"
    ? "playstation"
    : "xbox";
}

const PLAYSTATION: Record<ControllerButton, string> = {
  south: "Cross",
  east: "Circle",
  west: "Square",
  north: "Triangle",
  leftBumper: "L1",
  rightBumper: "R1",
  leftStick: "L3",
  rightStick: "R3",
  start: "Options",
  select: "Create",
  guide: "PS",
  dpadUp: "Up",
  dpadRight: "Right",
  dpadDown: "Down",
  dpadLeft: "Left",
  touchpad: "Touchpad",
  mute: "Mic",
};

const XBOX: Record<ControllerButton, string> = {
  south: "A",
  east: "B",
  west: "X",
  north: "Y",
  leftBumper: "LB",
  rightBumper: "RB",
  leftStick: "LS",
  rightStick: "RS",
  start: "Menu",
  select: "View",
  guide: "Guide",
  dpadUp: "Up",
  dpadRight: "Right",
  dpadDown: "Down",
  dpadLeft: "Left",
  touchpad: "Touchpad",
  mute: "Mute",
};

/** Short name for a button on this kind of controller. */
export function buttonName(
  button: ControllerButton,
  family: Family | null | undefined,
) {
  if (button === "select" && family === "dualShock4") return "Share";
  return (layoutFor(family) === "playstation" ? PLAYSTATION : XBOX)[button];
}

/** What the virtual Xbox 360 controller receives for a position. */
export function xboxName(button: ControllerButton) {
  return XBOX[button];
}

export const buttonGroups: Array<{
  label: string;
  buttons: ControllerButton[];
}> = [
  { label: "Face", buttons: ["north", "west", "east", "south"] },
  {
    label: "Shoulders & sticks",
    buttons: ["leftBumper", "rightBumper", "leftStick", "rightStick"],
  },
  { label: "D-pad", buttons: ["dpadUp", "dpadLeft", "dpadRight", "dpadDown"] },
  {
    label: "System",
    buttons: ["select", "start", "guide", "touchpad", "mute"],
  },
];

/** Mappings that actually change something (a button mapped to itself doesn't count). */
export function remapCount(
  mappings: Partial<Record<ControllerButton, ControllerButton>>,
) {
  return Object.entries(mappings).filter(
    ([source, target]) => source !== target,
  ).length;
}

export function hex4(value: number) {
  return value.toString(16).padStart(4, "0").toUpperCase();
}
