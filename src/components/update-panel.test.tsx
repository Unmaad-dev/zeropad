import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const api = vi.hoisted(() => ({
  check: vi.fn(),
  download: vi.fn(),
  install: vi.fn(),
  state: vi.fn(),
}));
vi.mock("@/lib/bridge", () => ({ desktop: true, openLink: vi.fn() }));
vi.mock("@/lib/updates", () => ({
  checkUpdate: api.check,
  downloadUpdate: api.download,
  installUpdate: api.install,
  getUpdateState: api.state,
  releaseRepository: "https://git.checkpointzero.net/coldweather/zeropad",
  updateChannel: "alpha",
}));
import { UpdatePanel } from "./update-panel";
describe("update consent and recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.state.mockResolvedValue({ info: null, downloaded: false });
    api.check.mockResolvedValue({
      version: "0.2.2",
      notes: "Improved controller support.",
      releaseUrl:
        "https://git.checkpointzero.net/coldweather/zeropad/releases/tag/v0.2.2-alpha.1",
    });
  });
  it("does not check or install on mount", async () => {
    render(<UpdatePanel />);
    await waitFor(() => expect(api.state).toHaveBeenCalled());
    expect(api.check).not.toHaveBeenCalled();
    expect(api.install).not.toHaveBeenCalled();
  });
  it("requires verified download and separate installation confirmation; setup failure is retryable", async () => {
    const user = userEvent.setup();
    api.download.mockImplementation(async (callback) =>
      callback({ downloaded: 5, total: 10 }),
    );
    api.install.mockRejectedValue(new Error("Setup failed to start."));
    render(<UpdatePanel />);
    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    await user.click(
      await screen.findByRole("button", { name: "Download update" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Install and restart" }),
    );
    expect(api.install).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Later" }));
    expect(api.install).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Install and restart" }),
    );
    await user.click(
      screen.getAllByRole("button", { name: "Install and restart" }).at(-1)!,
    );
    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "Setup failed to start.",
    );
    expect(
      screen.getByRole("button", { name: "Install and restart" }),
    ).toBeEnabled();
  });
  it("signature rejection never exposes the install action", async () => {
    const user = userEvent.setup();
    api.download.mockRejectedValue(new Error("Update signature rejected."));
    render(<UpdatePanel />);
    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    await user.click(
      await screen.findByRole("button", { name: "Download update" }),
    );
    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "signature rejected",
    );
    expect(
      screen.queryByRole("button", { name: "Install and restart" }),
    ).not.toBeInTheDocument();
  });
});
