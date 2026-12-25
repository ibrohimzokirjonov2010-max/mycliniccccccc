import { Component } from 'react';
import { translate } from '@/lib/appTranslate';

/** Last-resort screen if boot throws before the route ErrorBoundary mounts. */
export default class RootErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('[RootErrorBoundary]', error?.message || error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-6">
        <div className="max-w-sm text-center">
          <p className="text-lg font-black text-slate-900">{translate('remaining.api.rootErrorTitle')}</p>
          <p className="mt-2 text-sm font-medium text-slate-500">
            {translate('remaining.api.rootErrorBody')}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center justify-center rounded-2xl bg-slate-900 px-6 py-3 text-xs font-black uppercase tracking-widest text-white"
          >
            {translate('remaining.api.rootErrorRetry')}
          </button>
        </div>
      </div>
    );
  }
}
