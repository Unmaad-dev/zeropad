import { describe, expect, it } from "vitest";
import { defaultProfile } from "./types";
import { parseProfile, serializeProfile } from "./profile-transfer";
describe("shared profile files", () => {
  it("round trips layouts independently of saved IDs", () => {
    const p = {
      ...defaultProfile,
      name: "Precision",
      mappings: { south: "north" as const },
    };
    expect(parseProfile(serializeProfile(p))).toEqual(p);
  });
  it("rejects future versions, unknown fields, malformed shapes and unsafe settings", () => {
    const base = JSON.parse(serializeProfile(defaultProfile));
    const variants = [
      null,
      [],
      { ...base, schemaVersion: 2 },
      { ...base, extra: true },
      ...[
        { leftDeadzone: 0.9 },
        { swapSticks: "false" },
        { name: [] },
        { mappings: [] },
        { mappings: { south: "unknown" } },
        { futureOption: 1 },
        { id: "../bad" },
      ].map((p) => ({ ...base, profile: { ...base.profile, ...p } })),
    ];
    for (const value of variants)
      expect(() => parseProfile(JSON.stringify(value))).toThrow();
    expect(() => parseProfile("broken")).toThrow();
    expect(() => parseProfile(" ".repeat(65_537))).toThrow(/64 KiB/);
  });
});
