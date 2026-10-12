import type { Button as ControllerButton } from "./generated/Button";
import type { Family } from "./generated/Family";
import type { InputState } from "./generated/InputState";
import type { Profile } from "./generated/Profile";
import type { Snapshot as NativeSnapshot } from "./generated/Snapshot";
export type { ControllerButton, Family, InputState, Profile };
export type { FeedbackSettings } from "./generated/FeedbackSettings";
export type { ChargingStatus } from "./generated/ChargingStatus";
export type { Rgb } from "./generated/Rgb";
export type { Stick } from "./generated/Stick";
export type { DeviceDescriptor } from "./generated/DeviceDescriptor";
export type { DeviceSnapshot } from "./generated/DeviceSnapshot";
export type Snapshot = NativeSnapshot & { mode: "desktop" | "preview" };
export const buttons = [
  "south",
  "east",
  "west",
  "north",
  "leftBumper",
  "rightBumper",
  "leftStick",
  "rightStick",
  "start",
  "select",
  "guide",
  "dpadUp",
  "dpadRight",
  "dpadDown",
  "dpadLeft",
  "touchpad",
  "mute",
] as const satisfies readonly ControllerButton[];
export const defaultProfile: Profile = {
  id: "default",
  name: "Everyday",
  description: "A clean starting point for any controller.",
  leftDeadzone: 0.08,
  rightDeadzone: 0.08,
  swapSticks: false,
  invertLeftY: false,
  invertRightY: false,
  mappings: {},
};
export const neutralInput: InputState = {
  leftStick: { x: 0, y: 0 },
  rightStick: { x: 0, y: 0 },
  leftTrigger: 0,
  rightTrigger: 0,
  buttons: [],
  batteryPercent: null,
  chargingStatus: "unknown",
};
export const buttonLabels: Record<ControllerButton, string> = {
  south: "South · A / Cross",
  east: "East · B / Circle",
  west: "West · X / Square",
  north: "North · Y / Triangle",
  leftBumper: "Left bumper",
  rightBumper: "Right bumper",
  leftStick: "Left stick click",
  rightStick: "Right stick click",
  start: "Start / Options",
  select: "Select / Create",
  guide: "Home / Guide",
  dpadUp: "D-pad up",
  dpadRight: "D-pad right",
  dpadDown: "D-pad down",
  dpadLeft: "D-pad left",
  touchpad: "Touchpad click",
  mute: "Microphone button",
};
export const familyLabels: Record<Family, string> = {
  dualSense: "DualSense",
  dualShock4: "DualShock 4",
  xbox: "Xbox",
  nintendo: "Nintendo",
  generic: "Generic HID",
};
