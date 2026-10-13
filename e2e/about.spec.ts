import { expect, test } from "@playwright/test";

test("About explains compatibility and leads to connection diagnostics", async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 680 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "About ZeroPad", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "About ZeroPad", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Controller compatibility" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Xbox & XInput-compatible" }),
  ).toBeVisible();
  await expect(page.getByText("Testing needed", { exact: true })).toHaveCount(
    3,
  );
  await page
    .getByText("My game does not see the controller.", { exact: true })
    .click();
  await expect(
    page.getByText(
      "For a PlayStation controller, turn on Xbox controller mode",
      { exact: false },
    ),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/about.png", fullPage: true });
  await page.getByRole("button", { name: "Check your connection" }).click();
  await expect(
    page.getByRole("heading", { name: "Engine status" }),
  ).toBeVisible();
});
