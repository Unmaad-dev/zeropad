import { expect, it, vi } from "vitest";
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, Channel: class {} }));
vi.mock("./bridge", () => ({ desktop: false }));
import {
  checkUpdate,
  downloadUpdate,
  getUpdateState,
  installUpdate,
} from "./updates";
it("browser preview never checks, downloads or installs native updates", async () => {
  expect(await getUpdateState()).toEqual({ info: null, downloaded: false });
  await expect(checkUpdate()).rejects.toThrow("desktop");
  await expect(downloadUpdate(() => {})).rejects.toThrow("desktop");
  await expect(installUpdate()).rejects.toThrow("desktop");
  expect(invoke).not.toHaveBeenCalled();
});
