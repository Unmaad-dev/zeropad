import { spawn } from "node:child_process";
import { mkdir, copyFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { chromium } from "@playwright/test";

// Capture the built interface in an isolated browser. No desktop IPC or hardware.
const url = "http://127.0.0.1:1421";
await mkdir("docs/screenshots", { recursive: true });
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "1421",
    "--strictPort",
  ],
  { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
);
let serverError = "";
server.stderr.on("data", (data) => {
  serverError += data;
});
server.stdout.resume();
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null)
      throw new Error("Preview server stopped: " + serverError);
    try {
      ready = (await fetch(url)).ok;
    } catch {
      /* Wait for the owned preview process. */
    }
    if (ready) break;
    await pause(300);
  }
  if (!ready) throw new Error("Preview server did not become ready.");
  // Check again so an occupied port cannot silently select a different app.
  await pause(300);
  if (server.exitCode !== null)
    throw new Error("Preview server stopped: " + serverError);
  browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  await page.addInitScript(() => {
    localStorage.setItem("zeropad.sounds.v1", "off");
    localStorage.setItem("zeropad.theme", "light");
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  await page
    .getByRole("heading", { name: "Plug in. Pair up. Play." })
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "docs/screenshots/controllers-empty.png" });
  await page
    .getByRole("button", { name: "Explore a sample", exact: true })
    .click();
  await page.getByText("Sample controller", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Purple lightbar", exact: true })
    .click();
  await page.locator("main").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.mouse.move(1430, 10);
  await page
    .locator(
      '[role="img"][aria-label="Live 3D controller input visualization"] canvas',
    )
    .waitFor({ timeout: 10000 })
    .catch(() => {});
  await page.waitForTimeout(1200);
  const notifications = page.getByRole("button", {
    name: "Dismiss notification",
    exact: true,
  });
  if (await notifications.count()) await notifications.first().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: "docs/screenshots/readme-workspace.png" });
  await copyFile(
    "docs/screenshots/readme-workspace.png",
    "docs/screenshots/controllers-sample.png",
  );
  await page
    .getByRole("button", { name: "Theme: light. Switch to dark.", exact: true })
    .click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/screenshots/readme-workspace-dark.png" });
  await page
    .getByRole("button", {
      name: "Theme: dark. Switch to system.",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", {
      name: "Theme: match system. Switch to light.",
      exact: true,
    })
    .click();
  await page.waitForTimeout(500);
  await page
    .locator("section")
    .filter({
      has: page.getByRole("heading", {
        name: "Lights & vibration",
        exact: true,
      }),
    })
    .screenshot({ path: "docs/screenshots/readme-feedback.png" });
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.getByRole("button", { name: "Xbox mode help" }).click();
  await page.getByRole("button", { name: "Profiles", exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/screenshots/profile-sharing.png" });
  await page
    .locator(".profile-card")
    .first()
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Edit profile", exact: true })
    .waitFor();
  await page.locator("main").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/screenshots/readme-profiles.png" });
  await copyFile(
    "docs/screenshots/readme-profiles.png",
    "docs/screenshots/profile-editor.png",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
  await page
    .getByRole("heading", { name: "Engine status", exact: true })
    .waitFor();
  await page.locator("main").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/screenshots/readme-diagnostics.png" });
  await copyFile(
    "docs/screenshots/readme-diagnostics.png",
    "docs/screenshots/diagnostics.png",
  );
  await page
    .getByRole("button", { name: "About ZeroPad", exact: true })
    .click();
  await page.getByRole("heading", { name: "Updates", exact: true }).waitFor();
  await page.locator("main").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "docs/screenshots/readme-updates.png" });
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Captured README screenshots from the built browser preview (sample data).",
  );
} finally {
  await browser?.close();
  server.kill();
}
