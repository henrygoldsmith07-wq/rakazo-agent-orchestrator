import { expect, test } from "@playwright/test";
import { captureScreenshot, signup } from "./helpers";

test("onboarding before the design pass at phone size", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const stamp = Date.now();
  await signup(page, `onboarding-before-${stamp}@rakazo.test`, "password12", `Before ${stamp}`);
  await expect(page.getByRole("heading", { name: "Connect a model" })).toBeVisible({
    timeout: 20_000,
  });
  await captureScreenshot(page, testInfo, "phone-before-01-model");

  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Create your first bot" })).toBeVisible({
    timeout: 20_000,
  });
  await captureScreenshot(page, testInfo, "phone-before-02-bot");
});
