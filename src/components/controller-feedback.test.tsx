import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => false,
  invoke: vi.fn(),
}));
import { ControllerFeedback } from "./controller-feedback";
import { getSnapshot, setPreview } from "@/lib/bridge";

beforeEach(() => {
  localStorage.clear();
  setPreview(true);
});
it("an Xbox rumble-only controller has no lightbar commands", async () => {
  const device = (await getSnapshot()).devices[0];
  device.descriptor = {
    ...device.descriptor,
    family: "xbox",
    adapter: "Windows GameInput (XInput)",
    lightbarSupported: false,
    feedbackSupported: true,
  };
  render(
    <ControllerFeedback
      device={device}
      preview={false}
      busy={false}
      run={vi.fn()}
      draft={null}
      onDraftChange={vi.fn()}
    />,
  );
  expect(screen.getByRole("heading", { name: "Vibration" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Test rumble" })).toBeEnabled();
  expect(
    screen.queryByRole("slider", { name: "Lightbar brightness" }),
  ).toBeNull();
  expect(screen.queryByRole("button", { name: "Purple lightbar" })).toBeNull();
});
