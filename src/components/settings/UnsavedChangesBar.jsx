import { Button } from '@/components/ui/button';

export default function UnsavedChangesBar({
  visible,
  saving = false,
  onSave,
  onCancel,
  message,
  saveLabel,
  cancelLabel,
}) {
  if (!visible) return null;
  return (
    <div
      data-testid="unsaved-changes-bar"
      className="sticky z-[45] mx-0 mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 shadow-sm"
      style={{ top: 'calc(var(--app-safe-top, 0px) + 8px)' }}
    >
      <p className="min-w-0 flex-1 text-[12px] font-bold leading-tight text-amber-900">{message}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onCancel}
        disabled={saving}
        className="h-8 shrink-0 rounded-lg border-amber-200 bg-white px-2.5 text-[11px] font-bold text-slate-700"
      >
        {cancelLabel}
      </Button>
      <Button
        type="button"
        size="sm"
        onClick={onSave}
        disabled={saving}
        className="h-8 shrink-0 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white"
      >
        {saving ? '…' : saveLabel}
      </Button>
    </div>
  );
}
