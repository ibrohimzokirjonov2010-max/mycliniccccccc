import { Component } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw, AlertTriangle, Loader2 } from 'lucide-react';
import { claimChunkReload, chunkReloadClaimed, currentBuildToken, isChunkLoadError } from '@/lib/chunkReload';
import { errorBoundaryShouldReset } from '@/lib/errorBoundaryReset';
import { useTranslation } from '@/i18n/LanguageContext';

/**
 * ErrorBoundary - Catches errors in page components.
 * ChunkLoadError: soft-reloads once automatically (no manual Retry flash when possible).
 * A new pathname clears the error and remounts the page. Retry does the same remount.
 */
class PageErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, remountKey: 0, softReloading: false };
  }

  static getDerivedStateFromError(error) {
    const soft = typeof window !== 'undefined' && isChunkLoadError(error);
    const already = soft && chunkReloadClaimed(window.sessionStorage, currentBuildToken());
    return {
      hasError: true,
      error,
      softReloading: soft && !already,
    };
  }

  componentDidUpdate(prevProps) {
    if (errorBoundaryShouldReset(prevProps.resetKey, this.props.resetKey, this.state.hasError)) {
      this.clearError();
    }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Page error caught:', error?.message, info?.componentStack?.slice(0, 200));

    if (typeof window !== 'undefined' && isChunkLoadError(error) && claimChunkReload(window.sessionStorage, currentBuildToken())) {
      window.location.reload();
    }
  }

  clearError = () => {
    this.setState((s) => ({
      hasError: false,
      error: null,
      softReloading: false,
      remountKey: s.remountKey + 1,
    }));
  };

  handleRetry = () => {
    if (isChunkLoadError(this.state.error)) {
      window.location.reload();
      return;
    }
    this.clearError();
  };

  render() {
    const t = this.props.t;
    if (this.state.hasError) {
      if (this.state.softReloading) {
        return (
          <div className="flex items-center justify-center min-h-[60vh]">
            <div className="text-center max-w-sm px-8">
              <Loader2 className="w-8 h-8 text-[#1499AD] animate-spin mx-auto mb-4" />
              <p className="text-xs font-black text-slate-500 uppercase tracking-widest">
                {t('remaining.layout.pageRefreshing')}
              </p>
            </div>
          </div>
        );
      }

      return (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center max-w-sm px-8">
            <div className="w-16 h-16 bg-rose-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <AlertTriangle className="w-8 h-8 text-rose-400" />
            </div>
            <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter mb-2">
              {t('remaining.layout.pageError')}
            </h2>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-8">
              {this.state.error?.message || t('remaining.layout.unknownError')}
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-3 px-8 py-4 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-xl shadow-slate-900/20 hover:bg-slate-800 transition-all active:scale-95"
            >
              <RefreshCw className="w-4 h-4" />
              {t('remaining.layout.retry')}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div key={this.state.remountKey} className="contents">
        {this.props.children}
      </div>
    );
  }
}

export default function ErrorBoundary(props) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  return <PageErrorBoundary {...props} t={t} resetKey={props.resetKey ?? pathname} />;
}
