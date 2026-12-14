import { useEffect } from 'react';
import { adjustExplicitDirty, adjustUpdateBlock } from '@/lib/swUpdatePolicy';

/**
 * Keep an explicit dirty flag for forms that do not emit a native input event.
 * While `dirty` is true, a waiting service-worker update will not reload.
 */
export function useUnsavedGuard(dirty) {
  useEffect(() => {
    if (!dirty) return undefined;
    adjustExplicitDirty(1);
    return () => adjustExplicitDirty(-1);
  }, [dirty]);
}

/**
 * Register a modal, sheet, or other overlay that is not a Radix dialog.
 * Radix dialogs, sheets, and alert dialogs already call this while open.
 */
export function useUpdateBlock(active) {
  useEffect(() => {
    if (!active) return undefined;
    adjustUpdateBlock(1);
    return () => adjustUpdateBlock(-1);
  }, [active]);
}
