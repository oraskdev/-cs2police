// Reserve the visible part of the result immediately, while the submit is still
// associated with the user's input. Never leave an empty slot on idle pages.
export function LookupPending({ label }: { label: string }) {
  return (
    <div role="status" className="mt-6 min-h-[clamp(12rem,35svh,22rem)] border-t border-line pt-6">
      <div className="flex items-center gap-3 text-sm font-semibold text-silver">
        <span aria-hidden="true" className="size-5 rounded-full border-2 border-line-2 border-t-blue motion-safe:animate-spin" />
        {label}
      </div>
      <div aria-hidden="true" className="mt-5 space-y-3 motion-safe:animate-pulse">
        <div className="h-3 w-2/3 rounded bg-line" />
        <div className="h-3 w-1/2 rounded bg-line" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-16 rounded-xl bg-line" />
          <div className="h-16 rounded-xl bg-line" />
        </div>
      </div>
    </div>
  );
}
