/** Shown while a lazy route chunk or the clinic gate is still resolving. */
export default function RouteSkeleton() {
  return (
    <div className="w-full space-y-4 pt-2" aria-busy="true" data-testid="route-skeleton">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-48 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-3 w-32 animate-pulse rounded-md bg-slate-100" />
        </div>
        <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-200" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-slate-100 bg-white" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl border border-slate-100 bg-white" />
    </div>
  );
}
