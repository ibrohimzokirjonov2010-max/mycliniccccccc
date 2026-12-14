import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Horizontal scroller with an edge fade when content overflows.
 * The active item is scrolled into view. Padding stays inside the scroller
 * so the last item never sits on the screen edge.
 */
export default function HorizontalFadeScroll({ children, className, activeKey, fade = '#F8FAFC' }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const next = {
      left: el.scrollLeft > 2,
      right: max - el.scrollLeft > 2,
    };
    setEdges((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const active = el.querySelector('[data-active="true"]');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeKey, measure]);

  return (
    <div className={cn('relative min-w-0', className)}>
      <div
        ref={ref}
        onScroll={measure}
        className="flex min-w-0 gap-1 overflow-x-auto no-scrollbar px-1 py-0.5"
      >
        {children}
      </div>
      {edges.left ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6"
          style={{ background: `linear-gradient(to right, ${fade}, transparent)` }}
        />
      ) : null}
      {edges.right ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6"
          style={{ background: `linear-gradient(to left, ${fade}, transparent)` }}
        />
      ) : null}
    </div>
  );
}
