import { i18n } from "@lingui/core";
import { Button } from "@rakazo/ui-web";
import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Keeps one failing surface from blanking the whole app.
 *
 * Without a boundary anywhere in the tree, a throw while rendering a message
 * block unmounts React's entire tree and leaves a blank window with no way back.
 * Place this around a region whose failure should be recoverable; the fallback
 * offers a reload because a partial render cannot be resumed safely.
 *
 * Strings go through `i18n._` rather than the macro so this stays unit-testable
 * in the same environment as the other component tests.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept on the existing logger path so a render failure is diagnosable from
    // the same place as every other error rather than as console noise.
    console.error("Unhandled render error", error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        className="grid h-full place-items-center bg-background px-6 text-center"
        role="alert"
        data-rakazo-app-state="render-failed"
      >
        <div className="flex flex-col items-center">
          <p className="text-[13.5px] text-muted-foreground/80">
            {i18n._("Something went wrong on this screen.")}
          </p>
          <Button
            variant="secondary"
            className="mt-4 rounded-full"
            onClick={() => window.location.reload()}
          >
            {i18n._("Reload")}
          </Button>
        </div>
      </div>
    );
  }
}
