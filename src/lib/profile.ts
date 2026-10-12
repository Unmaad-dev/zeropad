import { buttons, type Profile, type InputState, type Stick } from "./types";
export function validateProfile(profile: Profile): string | null {
  if (!/^[a-zA-Z0-9-]{1,64}$/.test(profile.id)) return "Invalid profile ID.";
  if (!profile.name.trim() || [...profile.name].length > 48)
    return "Use a name between 1 and 48 characters.";
  if ([...profile.description].length > 240)
    return "Keep the description under 240 characters.";
  if (
    [profile.leftDeadzone, profile.rightDeadzone].some(
      (value) => !Number.isFinite(value) || value < 0 || value > 0.5,
    )
  )
    return "Deadzones must be between 0% and 50%.";
  if (
    Object.entries(profile.mappings).some(
      ([source, target]) =>
        !buttons.includes(source as (typeof buttons)[number]) ||
        !buttons.includes(target as (typeof buttons)[number]),
    )
  )
    return "Invalid button mapping.";
  return null;
}
export function radialDeadzone(stick: Stick, deadzone: number): Stick {
  const length = Math.hypot(stick.x, stick.y);
  if (!Number.isFinite(length) || length <= deadzone || length === 0)
    return { x: 0, y: 0 };
  const scale = (Math.min(length, 1) - deadzone) / (1 - deadzone) / length;
  return { x: stick.x * scale, y: stick.y * scale };
}
export function applyProfile(input: InputState, profile: Profile): InputState {
  let leftStick = radialDeadzone(input.leftStick, profile.leftDeadzone);
  let rightStick = radialDeadzone(input.rightStick, profile.rightDeadzone);
  if (profile.invertLeftY) leftStick.y *= -1;
  if (profile.invertRightY) rightStick.y *= -1;
  if (profile.swapSticks) [leftStick, rightStick] = [rightStick, leftStick];
  return {
    ...input,
    leftStick,
    rightStick,
    buttons: [
      ...new Set(
        input.buttons.map((button) => profile.mappings[button] ?? button),
      ),
    ],
  };
}
