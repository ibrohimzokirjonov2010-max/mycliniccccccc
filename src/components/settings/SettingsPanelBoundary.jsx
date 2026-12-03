import { Component } from 'react';

/** Keeps one settings tab from blanking the rest of the page. */
export default class SettingsPanelBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm" data-testid="settings-panel-error">
          <p className="text-sm font-black text-slate-900">{this.props.title}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">{this.state.error.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}
