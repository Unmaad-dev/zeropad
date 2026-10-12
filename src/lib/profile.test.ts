import { describe, it, expect } from "vitest";
import { defaultProfile, neutralInput } from "./types";
import { applyProfile, validateProfile } from "./profile";
describe("profile pipeline", () => {
  it("applies simultaneous remaps without changing input", () => {
    const input = { ...neutralInput, buttons: ["south" as const] };
    const profile = {
      ...defaultProfile,
      mappings: { south: "east" as const, east: "south" as const },
    };
    expect(applyProfile(input, profile).buttons).toEqual(["east"]);
    expect(input.buttons).toEqual(["south"]);
  });
  it("removes drift and preserves full diagonal direction", () => {
    const output = applyProfile(
      {
        ...neutralInput,
        leftStick: { x: 0.03, y: 0.04 },
        rightStick: { x: 1, y: 1 },
      },
      defaultProfile,
    );
    expect(output.leftStick).toEqual({ x: 0, y: 0 });
    expect(Math.hypot(output.rightStick.x, output.rightStick.y)).toBeCloseTo(1);
  });
  it("rejects invalid imported values", () => {
    expect(
      validateProfile({ ...defaultProfile, leftDeadzone: NaN }),
    ).toBeTruthy();
    expect(validateProfile({ ...defaultProfile, name: " " })).toBeTruthy();
    expect(validateProfile({ ...defaultProfile, id: "../bad" })).toBeTruthy();
  });
});
