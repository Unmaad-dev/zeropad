import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("profile files open a reviewed copy and preserve the active layout", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Profiles", exact: true }).click();
  const original = page.locator(".profile-card").filter({
    has: page.getByRole("heading", { name: "Everyday", exact: true }),
  });
  const downloadEvent = page.waitForEvent("download");
  await original
    .getByRole("button", { name: "Export Everyday", exact: true })
    .click();
  const download = await downloadEvent;
  const path = await download.path();
  expect(path).toBeTruthy();
  const text = await readFile(path!, "utf8");
  const document = JSON.parse(text);
  expect(document.schemaVersion).toBe(1);
  await page.getByLabel("Import profile file").setInputFiles({
    name: "layout.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await expect(page.getByLabel("Profile name", { exact: true })).toHaveValue(
    "Everyday",
  );
  await page
    .getByLabel("Profile name", { exact: true })
    .fill("Imported layout");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Imported layout", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Import profile file").setInputFiles({
    name: "layout.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await page
    .getByLabel("Profile name", { exact: true })
    .fill("Imported layout");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(original.getByText("Active", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Imported layout", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Profiles", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Imported layout", exact: true }),
  ).toBeVisible();
  document.schemaVersion = 2;
  await page.getByLabel("Import profile file").setInputFiles({
    name: "future.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(document)),
  });
  await expect(
    page.getByText(
      "Unsupported profile format or version. Original file preserved.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.locator(".profile-card")).toHaveCount(2);
  const popup = page.waitForEvent("popup", { timeout: 1000 }).then(
    () => true,
    () => false,
  );
  await page
    .getByRole("button", { name: "ZeroPad — go to Controllers", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Plug in. Pair up. Play." }),
  ).toBeVisible();
  expect(await popup).toBe(false);
});
