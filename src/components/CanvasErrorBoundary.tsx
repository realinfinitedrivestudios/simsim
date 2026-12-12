import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { MICROCOPY } from '../data/microcopy';
import { TactileButton } from './TactileButton';

interface CanvasErrorBoundaryProps {
  children: ReactNode;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
  resetCount: number;
}

/**
 * React ErrorBoundary isolating the 3D <SimCanvas /> so any WebGL or GPU fault
 * pauses cleanly without crashing colony state or HUD controls.
 */
export class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  public override state: CanvasErrorBoundaryState = {
    hasError: false,
    resetCount: 0,
  };

  public static getDerivedStateFromError(): Partial<CanvasErrorBoundaryState> {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Calm isolation: simulation & Dexie saves continue unaffected
  }

  private handleReloadView = () => {
    this.setState((prev) => ({
      hasError: false,
      resetCount: prev.resetCount + 1,
    }));
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          data-testid="canvas-error-fallback"
          role="alert"
          className="fixed inset-0 z-10 flex items-center justify-center bg-[var(--color-void)] p-6 text-center"
        >
          <div className="max-w-sm rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-6 shadow-xl">
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink-primary)]">
              {MICROCOPY.photo.paused3dTitle}
            </h2>
            <p className="mt-2 text-sm text-[var(--color-ink-secondary)]">
              {MICROCOPY.photo.paused3dHelp}
            </p>
            <div className="mt-4 flex justify-center">
              <TactileButton
                variant="primary"
                size="md"
                data-testid="reload-3d-view-btn"
                dataTip={MICROCOPY.tooltips.reload3d}
                onClick={this.handleReloadView}
              >
                <RefreshCw className="h-4 w-4" />
                <span>{MICROCOPY.photo.reload3dBtn}</span>
              </TactileButton>
            </div>
          </div>
        </div>
      );
    }

    return <div key={this.state.resetCount}>{this.props.children}</div>;
  }
}
