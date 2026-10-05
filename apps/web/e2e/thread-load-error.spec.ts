import { expect, test } from "@playwright/test";
import { captureScreenshot, completeOnboarding, signup } from "./helpers";

test("a thread that fails to load offers a retry instead of a blank transcript", async ({
  page,
}, testInfo) => {
  await signup(page, `thread-load-${Date.now()}@rakazo.test`, "password12", "Thread Load");
  await completeOnboarding(page);

  // Give the thread real content first, so recovery has something to show and
  // the loaded state is proven before the backend starts failing.
  await page.getByPlaceholder(/^Message /).fill("hello there");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByTestId("transcript").getByText("hello there", { exact: true }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("shell-root")).toHaveAttribute("data-ready", "true");

  // Block every path that can populate a thread. rpc.bootstrap primes the first
  // snapshot, so blocking threads alone still leaves a loaded conversation.
  await page.route("**/rpc/bootstrap", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "" }),
  );
  await page.route("**/rpc/threads/**", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "" }),
  );
  await page.reload();

  // Prove the thread surface actually mounted before asserting the error, so a
  // failure here distinguishes "no shell" from "shell without an error state".
  await expect(page.getByTestId("transcript")).toBeVisible({ timeout: 30_000 });

  const error = page.getByTestId("thread-load-error");
  await expect(error).toBeVisible({ timeout: 60_000 });
  await expect(error.getByRole("button", { name: "Try again" })).toBeVisible();
  await captureScreenshot(page, testInfo, "thread-load-error-with-retry");

  // Retrying while the backend is still failing keeps the affordance up instead
  // of silently reverting to a blank transcript.
  await error.getByRole("button", { name: "Try again" }).click();
  await expect(error).toBeVisible();

  // Once it recovers, the retry loads the real thread and the error clears.
  await page.unroute("**/rpc/threads/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByTestId("transcript").getByText("hello there", { exact: true }),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId("thread-load-error")).toHaveCount(0);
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
