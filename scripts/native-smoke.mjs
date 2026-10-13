import { chromium, expect } from "@playwright/test";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
const execFileAsync = promisify(execFile);
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
const executable = path.resolve(
  process.env.ZEROPAD_SMOKE_EXECUTABLE || "target/release/zeropad.exe",
);
if (!existsSync(executable))
  throw new Error("Build the desktop app first with npm run tauri build.");
const port = 9239;
const occupied = await fetch(`http://127.0.0.1:${port}/json/version`)
  .then(() => true)
  .catch(() => false);
if (occupied) throw new Error("Native smoke debugging port is already in use.");
mkdirSync("test-results", { recursive: true });
const child = spawn(executable, [], {
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`,
    WEBVIEW2_USER_DATA_FOLDER: path.resolve("test-results/native-webview"),
  },
  stdio: "ignore",
});
let browser;
try {
  await expect
    .poll(
      async () =>
        fetch(`http://127.0.0.1:${port}/json/version`)
          .then((r) => r.ok)
          .catch(() => false),
      { timeout: 20000 },
    )
    .toBe(true);
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context = browser.contexts()[0];
  await expect.poll(() => context.pages().length).toBeGreaterThan(0);
  const page = context.pages()[0];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
  const snapshot = () =>
    page.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_snapshot"));
  await expect
    .poll(
      async () => {
        const current = await snapshot();
        if (current.engineError) throw new Error(current.engineError);
        return current.outputDetail;
      },
      { timeout: 150000 },
    )
    .not.toBe("Checking output backend…");
  await expect
    .poll(async () => !(await snapshot()).scanning, { timeout: 150000 })
    .toBe(true);
  // Periodic hot-plug discovery must not pulse the sidebar's visible scan state.
  // Observe multiple two-second discovery cycles before requesting a manual scan.
  for (
    let sample = 0;
    sample < (process.env.ZEROPAD_SMOKE_PREVIOUS ? 0 : 130);
    sample++
  ) {
    expect((await snapshot()).scanning).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const before = await snapshot();
  expect(before.outputDeviceId).toBeNull();
  expect(before.profiles.some((profile) => profile.id === "default")).toBe(
    true,
  );
  expect(before.engineError).toBeNull();
  expect(before.inputBackendDetail).not.toBe("Checking Xbox-compatible input…");

  const rejection = await page.evaluate(async () => {
    try {
      await window.__TAURI_INTERNALS__.invoke("start_output", {
        deviceId: "smoke-missing-device",
        profileId: "default",
      });
      return null;
    } catch (error) {
      return String(error);
    }
  });
  expect(rejection).toContain("No recent input");
  await page
    .getByRole("button", { name: "Scan for controllers", exact: true })
    .click();
  expect((await snapshot()).outputDeviceId).toBeNull();
  await page.getByRole("button", { name: "Profiles", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Everyday", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Controllers", exact: true }).click();
  await page.screenshot({
    path: "test-results/native-startup.png",
    fullPage: true,
  });
  let physicalFeedback = "not tested";
  if (process.argv.includes("--feedback")) {
    await expect
      .poll(
        async () =>
          (await snapshot()).devices.some(
            (d) => d.state && d.descriptor.feedbackSupported,
          ),
        { timeout: 150000 },
      )
      .toBe(true);
    const selected = (await snapshot()).devices.find(
      (d) => d.state && d.descriptor.feedbackSupported,
    );
    console.log(
      JSON.stringify({
        feedbackController: selected.descriptor.family,
        feedbackTransport: selected.descriptor.transport,
      }),
    );
    const settings = {
      ...selected.feedback,
      lightbar: selected.descriptor.lightbarSupported
        ? { red: 56, green: 189, blue: 248 }
        : null,
      brightness: 40,
      rumbleEnabled: true,
      rumbleStrength: 30,
    };
    const feedbackInvoke = (command, values = {}) =>
      page.evaluate(
        ({ command, values, id }) =>
          window.__TAURI_INTERNALS__.invoke(command, {
            deviceId: id,
            ...values,
          }),
        { command, values, id: selected.descriptor.id },
      );
    try {
      await feedbackInvoke("configure_feedback", { settings });
      await expect
        .poll(
          async () =>
            (await snapshot()).devices.find(
              (d) => d.descriptor.id === selected.descriptor.id,
            )?.feedback,
        )
        .toEqual(settings);
      await feedbackInvoke("test_rumble");
      await expect
        .poll(
          async () =>
            (await snapshot()).devices.find(
              (d) => d.descriptor.id === selected.descriptor.id,
            )?.rumbleActive,
          { intervals: [20, 30, 50] },
        )
        .toBe(true);
      await expect
        .poll(
          async () =>
            (await snapshot()).devices.find(
              (d) => d.descriptor.id === selected.descriptor.id,
            )?.rumbleActive,
          { intervals: [50, 100], timeout: 2000 },
        )
        .toBe(false);
      expect(
        (await snapshot()).devices.find(
          (d) => d.descriptor.id === selected.descriptor.id,
        )?.feedbackError,
      ).toBeNull();
      await feedbackInvoke("configure_feedback", {
        settings: { ...settings, rumbleEnabled: false },
      });
      await expect(feedbackInvoke("test_rumble")).rejects.toBeDefined();
      physicalFeedback = selected.descriptor.lightbarSupported
        ? "HID accepted RGB settings, bounded test rumble, zero-motor stop and mute"
        : "Native provider accepted bounded test rumble, zero-motor stop and mute";
    } finally {
      await feedbackInvoke("stop_rumble").catch(() => {});
      await feedbackInvoke("configure_feedback", {
        settings: selected.feedback,
      }).catch(() => {});
    }
  }
  let outputLifecycle = "not tested";
  if (process.argv.includes("--output")) {
    const { stdout: initialJson } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-File", path.resolve("scripts/xinput-state.ps1")],
      { windowsHide: true },
    );
    const initialSlots = JSON.parse(initialJson);
    expect(initialSlots.length).toBeLessThan(4);
    await expect(
      page.getByRole("button", { name: "Turn on Xbox controller mode" }),
    ).toBeEnabled();
    try {
      await page
        .getByRole("button", { name: "Turn on Xbox controller mode" })
        .click();
      await expect
        .poll(async () => (await snapshot()).outputDeviceId, { timeout: 10000 })
        .not.toBeNull();
      let createdSlot;
      await expect
        .poll(
          async () => {
            const { stdout } = await execFileAsync(
              "powershell.exe",
              ["-NoProfile", "-File", path.resolve("scripts/xinput-state.ps1")],
              { windowsHide: true },
            );
            createdSlot = JSON.parse(stdout).find(
              (state) =>
                !initialSlots.some((previous) => previous.slot === state.slot),
            );
            return createdSlot !== undefined;
          },
          { timeout: 10000 },
        )
        .toBe(true);
      const awaitedOutputId = (await snapshot()).outputDeviceId;
      if (process.argv.includes("--feedback")) {
        const activeDevice = (await snapshot()).devices.find(
          (d) => d.descriptor.id === awaitedOutputId,
        );
        expect(activeDevice).toBeDefined();
        try {
          await execFileAsync(
            "powershell.exe",
            [
              "-NoProfile",
              "-File",
              path.resolve("scripts/xinput-vibration.ps1"),
              "-Slot",
              String(createdSlot.slot),
            ],
            { windowsHide: true },
          );
          await expect
            .poll(
              async () =>
                (await snapshot()).devices.find(
                  (d) => d.descriptor.id === awaitedOutputId,
                )?.rumbleActive,
              { timeout: 5000 },
            )
            .toBe(true);
          expect(
            (await snapshot()).devices.find(
              (d) => d.descriptor.id === awaitedOutputId,
            )?.feedbackError,
          ).toBeNull();
          physicalFeedback +=
            "; XInput vibration notification forwarded to physical HID";
        } finally {
          await execFileAsync(
            "powershell.exe",
            [
              "-NoProfile",
              "-File",
              path.resolve("scripts/xinput-vibration.ps1"),
              "-Slot",
              String(createdSlot.slot),
              "-Large",
              "0",
              "-Small",
              "0",
            ],
            { windowsHide: true },
          );
          await expect
            .poll(
              async () =>
                (await snapshot()).devices.find(
                  (d) => d.descriptor.id === awaitedOutputId,
                )?.rumbleActive,
              { timeout: 5000 },
            )
            .toBe(false);
        }
      }
      expect(createdSlot.leftX).toBeGreaterThanOrEqual(-32768);
      expect(createdSlot.leftX).toBeLessThanOrEqual(32767);
      await page
        .getByRole("button", { name: "Turn off Xbox controller mode" })
        .click();
      await expect
        .poll(async () => (await snapshot()).outputDeviceId)
        .toBeNull();
      await expect
        .poll(
          async () => {
            const { stdout } = await execFileAsync(
              "powershell.exe",
              ["-NoProfile", "-File", path.resolve("scripts/xinput-state.ps1")],
              { windowsHide: true },
            );
            return JSON.parse(stdout).some(
              (state) => state.slot === createdSlot.slot,
            );
          },
          { timeout: 10000 },
        )
        .toBe(false);
      outputLifecycle = "created, visible to XInput, and removed";
    } finally {
      await page.evaluate(() =>
        window.__TAURI_INTERNALS__.invoke("stop_output"),
      );
    }
  }
  await page
    .getByRole("button", { name: "About ZeroPad", exact: true })
    .click();
  const updateButton = page.getByRole("button", { name: "Check for updates" });
  await updateButton.click();
  await expect(updateButton).toBeEnabled({ timeout: 30000 });
  const updateState = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("get_update_state"),
  );
  expect(updateState.downloaded).toBe(false);
  if (updateState.info) {
    await expect(
      page.getByText("ZeroPad " + updateState.info.version + " is available."),
    ).toBeVisible();
  } else {
    await expect(
      page.getByText("You have the latest published version on this channel."),
    ).toBeVisible();
  }
  const unverifiedInstall = await page.evaluate(async () => {
    try {
      await window.__TAURI_INTERNALS__.invoke("install_update");
      return null;
    } catch (error) {
      return String(error);
    }
  });
  expect(unverifiedInstall).toMatch(
    /Check for an update first|Download and verify the update first/,
  );
  let updateDownload = "not tested";
  if (process.argv.includes("--download")) {
    expect(updateState.info).not.toBeNull();
    await page
      .getByRole("button", { name: "Download update", exact: true })
      .click();
    await expect(
      page.getByText("Your update is verified and ready to install."),
    ).toBeVisible({ timeout: 320000 });
    const verified = await page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("get_update_state"),
    );
    expect(verified.downloaded).toBe(true);
    expect(verified.info.version).toBe(updateState.info.version);
    await page
      .getByRole("button", { name: "Install and restart", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Later", exact: true }).click();
    expect((await snapshot()).outputDeviceId).toBeNull();
    updateDownload =
      "complete, native signature verified, installation consent shown and cancelled";
  }
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify(
      {
        nativeStartup: "passed",
        ipc: "passed",
        nativeUpdateCheck: "passed",
        updateDownload,
        unverifiedInstall: "rejected",
        missingDeviceOutput: "rejected",
        controllerCount: before.devices.length,
        inputBackend: before.inputBackendDetail,
        liveInput: before.devices
          .filter((device) => device.state)
          .map((device) => ({
            family: device.descriptor.family,
            transport: device.descriptor.transport,
            batteryPercent: device.state.batteryPercent,
            chargingStatus: device.state.chargingStatus,
          })),
        outputLifecycle,
        physicalFeedback,
        gameCompatibility: "not tested",
      },
      null,
      2,
    ),
  );
} finally {
  if (browser) await browser.close();
  // Send WM_CLOSE to this launched window so the native engine runs shutdown.
  const close = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `$p = Get-Process -Id ${child.pid} -ErrorAction SilentlyContinue; if ($p) { $p.CloseMainWindow() | Out-Null }`,
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  await new Promise((resolve) => close.on("exit", resolve));
  if (child.exitCode === null)
    await Promise.race([
      new Promise((resolve) => child.on("exit", resolve)),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  if (child.exitCode === null) child.kill();
}
