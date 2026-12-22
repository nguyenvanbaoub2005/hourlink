import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Ranh giới bắt lỗi render toàn cục cho cổng quản trị ADMIN Web.
 */
export class AdminErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.warn('[AdminErrorBoundary] Đã chặn lỗi render:', error?.message || error, info?.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-2 p-6 text-text">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-danger/10 text-2xl font-bold text-danger">
            !
          </div>
          <h1 className="mb-2 text-lg font-bold text-text">Trang quản trị gặp sự cố hiển thị</h1>
          <p className="mb-6 text-sm leading-relaxed text-text-muted">
            Đã xảy ra lỗi không mong muốn trong quá trình hiển thị dữ liệu. Vui lòng thử lại hoặc tải lại trang.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Thử lại
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm font-semibold text-text transition hover:bg-surface-2/80"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default AdminErrorBoundary;
