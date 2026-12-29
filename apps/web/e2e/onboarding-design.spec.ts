import { expect, test } from "@playwright/test";
import { captureScreenshot, signup } from "./helpers";

test("onboarding design pass at phone size", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const stamp = Date.now();
  await signup(page, `onboarding-design-${stamp}@rakazo.test`, "password12", `Design ${stamp}`);
  await expect(
    page.getByRole("heading", { name: "What should your first bot handle?" }),
  ).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: /Outbound research/ }).click();
  await captureScreenshot(page, testInfo, "phone-01-goal");

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Connect a model" })).toBeVisible({
    timeout: 20_000,
  });
  await captureScreenshot(page, testInfo, "phone-02-model");

  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Create your first bot" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("label:has-text('Name') input")).toHaveValue("Scout");
  await captureScreenshot(page, testInfo, "phone-03-bot");
});
