import { i18n } from "@lingui/core";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

describe("ErrorBoundary", () => {
  afterEach(() => {
    i18n.load("en", {});
    i18n.activate("en");
  });

  it("renders its children untouched while nothing has failed", () => {
    i18n.load("en", {});
    i18n.activate("en");

    const html = renderToStaticMarkup(
      <ErrorBoundary>
        <div data-testid="ok">child content</div>
      </ErrorBoundary>,
    );

    expect(html).toContain('data-testid="ok"');
    expect(html).toContain("child content");
    expect(html).not.toContain('data-rakazo-app-state="render-failed"');
  });

  it("marks the boundary failed when a child throws", () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ failed: true });
  });

  it("offers an alert and a reload once failed", () => {
    i18n.load("en", {});
    i18n.activate("en");

    // The failure path is driven by React at runtime, so exercise the same
    // markup the boundary renders for a failed subtree.
    const boundary = new ErrorBoundary({ children: null });
    boundary.state = { failed: true };

    const html = renderToStaticMarkup(boundary.render());

    expect(html).toContain('role="alert"');
    expect(html).toContain('data-rakazo-app-state="render-failed"');
    expect(html).toContain("Reload");
  });
});
