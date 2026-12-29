import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error) {
    console.error('Minty runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F8F3] text-[#0F3D2E] font-sans">
          <div className="max-w-sm w-full rounded-3xl bg-white border border-[#D7E2D4] p-6 text-center space-y-3 shadow-sm">
            <h1 className="text-lg font-extrabold">Something went wrong</h1>
            <p className="text-xs text-[#4B675C]">
              Minty hit an unexpected error, but your saved data is safe on this device.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-2xl bg-[#0F3D2E] text-[#F6F8F3] text-xs font-bold"
            >
              Reload Minty
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
