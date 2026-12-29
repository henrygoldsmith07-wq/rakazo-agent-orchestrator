import { expect, test } from "@playwright/test";
import { captureScreenshot } from "./helpers";

test("auth screens at phone size", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "Create your Rakazo" })).toBeVisible();
  await captureScreenshot(page, testInfo, "phone-auth-01-sign-up");

  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in to Rakazo" })).toBeVisible();
  await captureScreenshot(page, testInfo, "phone-auth-02-sign-in");
});
