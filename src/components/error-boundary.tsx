"use client";

import { WarningCircleIcon } from "@phosphor-icons/react";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { t } from "@/lib/i18n";

import { Button } from "./ui/button";

type Props = {
  children: ReactNode;
  /** Runs before showing the screen again, e.g. to drop cached data that may be bad. */
  onReset?: () => void;
  /** A change (such as going to another page) clears a shown error; otherwise nothing remounts. */
  resetKey?: string;
};

type State = { error: Error | null };

/**
 * When a screen fails while rendering, show what happened and a way back instead of a blank
 * page (LLD-frontend 12). The technical detail is collapsed, for bug reports.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // No telemetry (LLD-frontend 12): the console only, for the person debugging.
    console.error(error, info.componentStack);
  }

  override componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey)
      this.setState({ error: null });
  }

  private reset = () => {
    this.props.onReset?.();
    this.setState({ error: null });
  };

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div
        role="alert"
        className="mx-auto flex w-full max-w-(--width-page) flex-col items-start gap-3 px-4 py-8 sm:px-6"
      >
        <WarningCircleIcon aria-hidden className="size-6 text-danger" />
        <h1 className="text-xl font-semibold text-fg">{t("crash.heading")}</h1>
        <p className="text-sm text-fg-secondary">{t("crash.body")}</p>
        <Button onClick={this.reset}>{t("common.retry")}</Button>
        <details className="w-full text-sm text-fg-muted">
          <summary className="cursor-pointer">{t("crash.details")}</summary>
          <pre className="mt-2 overflow-x-auto rounded-chip bg-surface-muted p-3 text-xs whitespace-pre-wrap">
            {error.message}
          </pre>
        </details>
      </div>
    );
  }
}
