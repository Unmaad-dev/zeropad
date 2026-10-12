import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => false,
  invoke: vi.fn(),
}));
import {
  getSnapshot,
  saveProfile,
  activateProfile,
  deleteProfile,
  setPreview,
  startOutput,
  configureFeedback,
  testRumble,
  stopRumble,
} from "./bridge";
import { defaultProfile } from "./types";
describe("browser preview isolation", () => {
  beforeEach(() => {
    localStorage.clear();
    setPreview(false);
  });
  it("does not invent connected hardware on startup", async () => {
    const snapshot = await getSnapshot();
    expect(snapshot.devices).toEqual([]);
    expect(snapshot.mode).toBe("preview");
    expect(snapshot.outputAvailable).toBe(false);
    await expect(startOutput("sample", "default")).rejects.toThrow("desktop");
    await expect(
      configureFeedback("sample", {
        lightbar: null,
        brightness: 100,
        rumbleEnabled: true,
        rumbleStrength: 100,
      }),
    ).rejects.toThrow("desktop");
    await expect(testRumble("sample")).rejects.toThrow("desktop");
    await expect(stopRumble("sample")).rejects.toThrow("desktop");
  });
  it("persists profiles and applies the active profile to sample input", async () => {
    await saveProfile({
      ...defaultProfile,
      id: "test",
      name: "Test",
      mappings: { south: "north" },
    });
    await activateProfile("test");
    setPreview(true);
    const snapshot = await getSnapshot();
    expect(snapshot.profiles).toHaveLength(2);
    expect(snapshot.devices[0].mappedState?.buttons).toEqual(["north"]);
    await expect(deleteProfile("test")).rejects.toThrow("another profile");
    await activateProfile("default");
    await deleteProfile("test");
    expect((await getSnapshot()).profiles).toHaveLength(1);
  });
  it("reports corrupt stored profiles instead of overwriting them", async () => {
    localStorage.setItem("zeropad.preview.profiles.v1", "{broken");
    await expect(getSnapshot()).rejects.toThrow();
    expect(localStorage.getItem("zeropad.preview.profiles.v1")).toBe("{broken");
  });
});
