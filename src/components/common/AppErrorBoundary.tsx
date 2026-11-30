import { Component, type ReactNode } from 'react';
import { MessageText } from '@/ui-v2/i18n';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main role="alert" className="min-h-screen bg-surface p-6 text-ink">
          <section className="mx-auto mt-16 max-w-lg rounded-2xl border border-border bg-panel p-6 shadow-sm">
            <h1 className="text-xl font-semibold"><MessageText source={"This view could not load"} /></h1>
            <p className="mt-2 text-sm text-ink-muted">
              <MessageText source={"Your campus data is still on this device. Return to Explore or reload this view."} /></p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a className="rounded-xl bg-atlas-accent px-4 py-2 text-sm font-semibold text-white" href={import.meta.env.BASE_URL}>
                <MessageText source={"Return to Explore"} /></a>
              <button
                className="rounded-xl border border-border px-4 py-2 text-sm font-semibold text-ink"
                onClick={() => window.location.reload()}
                type="button"
              >
                <MessageText source={"Reload view"} /></button>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
