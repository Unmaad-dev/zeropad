import { expect, test } from "@playwright/test";
test("preview clearly labels sample input and disables hardware output", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Plug in. Pair up. Play." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Explore a sample", exact: true })
    .click();
  await expect(
    page.getByText("Sample controller", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Turn on Xbox controller mode" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("heading", { name: "Lights & vibration", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Purple lightbar", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Purple lightbar", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("slider", { name: "Lightbar brightness", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", {
      name: "Apply controller settings",
      exact: true,
    }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Test rumble", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("switch", { name: "Enable controller rumble", exact: true })
    .click();
  await expect(
    page.getByRole("slider", { name: "Rumble strength", exact: true }),
  ).toBeDisabled();
  // Xbox mode help explains why output can't start in the browser.
  await page.getByRole("button", { name: "Xbox mode help" }).click();
  await expect(
    page.getByRole("list", { name: "Before you can turn it on" }),
  ).toContainText("Runs in the Windows desktop app");
  await page.screenshot({
    path: "test-results/controllers-sample.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Edit active profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit profile", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/profile-editor.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Engine status" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/diagnostics.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("profile creation, editing, activation, persistence, and deletion", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Profiles", exact: true }).click();
  await page.getByRole("button", { name: "New profile", exact: true }).click();
  await page.getByLabel("Profile name", { exact: true }).fill("Precision");
  await page
    .getByLabel("Description", { exact: true })
    .fill("An input layout that travels with you.");
  await page
    .getByRole("combobox", { name: "Map south button", exact: true })
    .click();
  await page
    .getByRole("option", { name: "North · Y / Triangle", exact: true })
    .click();
  // The remap shows on the Cross tile right away.
  await expect(
    page
      .getByRole("button", { name: "Remap Cross", exact: true })
      .getByRole("img", { name: "Triangle", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  const card = page.locator(".profile-card").filter({
    has: page.getByRole("heading", { name: "Precision", exact: true }),
  });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Remaps");
  await card.getByRole("button", { name: "Use", exact: true }).click();
  await expect(card.getByText("Active", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Profiles", exact: true }).click();
  await expect(card.getByRole("heading", { name: "Precision" })).toBeVisible();
  const everyday = page.locator(".profile-card").filter({
    has: page.getByRole("heading", { name: "Everyday", exact: true }),
  });
  // Active profile is session-local and resets after a reload.
  await expect(everyday.getByText("Active", { exact: true })).toBeVisible();
  await card
    .getByRole("button", { name: "Delete Precision", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete profile", exact: true })
    .click();
  await expect(card).toHaveCount(0);
});
test("workspace fits the minimum desktop width", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 680 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Plug in. Pair up. Play." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Explore a sample", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Input monitor" }),
  ).toBeVisible();
  // Verify the final font metrics and a full action button without scrolling.
  await page.evaluate(() => document.fonts.ready);
  await page.locator("main").evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect(
    page.getByRole("button", { name: "Turn on Xbox controller mode" }),
  ).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("browser update actions stay disabled", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "About ZeroPad", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Updates", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Check for updates" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "View releases" }),
  ).toBeEnabled();
  await expect(
    page.getByText("Check and install updates in the Windows desktop app."),
  ).toBeVisible();
});
