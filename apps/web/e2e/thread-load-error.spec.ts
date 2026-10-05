import { expect, test } from "@playwright/test";
import { captureScreenshot, completeOnboarding, signup } from "./helpers";

test("a thread that fails to load offers a retry instead of a blank transcript", async ({
  page,
}, testInfo) => {
  await signup(page, `thread-load-${Date.now()}@rakazo.test`, "password12", "Thread Load");
  await completeOnboarding(page);

  // Give the thread real content first, so the recovery path has something to show.
  await page.getByPlaceholder(/^Message /).fill("hello there");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByTestId("transcript").getByText("hello there", { exact: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.route("**/rpc/threads/get", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "" }),
  );
  await page.reload();
  await expect(page.getByTestId("shell-root")).toHaveAttribute("data-ready", "true");

  const alert = page.getByRole("alert").filter({ hasText: "didn't load" });
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await captureScreenshot(page, testInfo, "thread-load-error-with-retry");

  // Retrying while the backend is still failing keeps the affordance visible
  // rather than silently reverting to a blank transcript.
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toBeVisible();

  // Once it recovers, the retry loads the real thread and the alert clears.
  await page.unroute("**/rpc/threads/get");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByTestId("transcript").getByText("hello there", { exact: true }),
  ).toBeVisible();
  await expect(alert).toHaveCount(0);
  await captureScreenshot(page, testInfo, "thread-load-error-recovered");
});

test("the transcript is announced as a log", async ({ page }) => {
  await signup(page, `thread-log-${Date.now()}@rakazo.test`, "password12", "Thread Log");
  await completeOnboarding(page);

  const transcript = page.getByTestId("transcript");
  await expect(transcript).toHaveAttribute("role", "log");
  await expect(transcript).toHaveAttribute("aria-live", "polite");
  await expect(transcript).toHaveAttribute("aria-label", "Conversation");
});
