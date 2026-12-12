import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected client error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[AUCTUM ErrorBoundary]", error, info.componentStack);
  }

  handleReset = () => {
    const isDynamicImportError = /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
      this.state.message
    );
    if (isDynamicImportError) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, message: "" });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="bg-fabric-parchment flex min-h-[100dvh] items-center justify-center p-6 text-ink">
        <div className="w-full max-w-lg border border-[var(--hairline)] bg-burlap-card p-6">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            <AlertTriangle size={14} />
            <span>RECOVERY CONSOLE</span>
          </div>
          <h1 className="statement mt-3 text-2xl text-ink">
            Something interrupted this ledger view.
          </h1>
          <p className="mt-2 text-sm text-slate">
            Your offline queue and local records remain safely persisted. You can retry rendering
            this view or reload the page.
          </p>
          {this.state.message && (
            <pre className="mt-3 max-h-32 overflow-auto border border-[var(--hairline)] bg-fabric-deep p-2.5 font-mono text-[11px] text-ink whitespace-pre-wrap">
              {this.state.message}
            </pre>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-fabric-ink px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)]"
            >
              <RefreshCw size={12} />
              RETRY VIEW
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="border border-[var(--hairline)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink hover:border-[var(--ink)]"
            >
              RELOAD APP
            </button>
          </div>
        </div>
      </div>
    );
  }
}
