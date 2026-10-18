/**
 * Placeholder shown while the cart is read from localStorage after hydration. It is at least one
 * viewport tall, so the footer stays below the fold until the real cart renders (no layout shift),
 * and it never flashes "Your cart is empty" for a cart that is not empty.
 */
export default function CartSkeleton() {
  return (
    <div className="min-h-[100svh] bg-ivory-50 py-8" aria-busy="true" aria-label="Loading cart">
      <div className="container-main">
        <div className="mb-6 h-4 w-40 rounded skeleton-shimmer" />
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4 rounded-xl border border-store-divider bg-white p-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex gap-4">
                <div className="h-20 w-20 shrink-0 rounded-xl skeleton-shimmer" />
                <div className="flex-1 space-y-3">
                  <div className="h-4 w-3/4 rounded skeleton-shimmer" />
                  <div className="h-3 w-1/3 rounded skeleton-shimmer" />
                  <div className="h-11 w-32 rounded-md skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
          <div className="h-64 rounded-xl border border-store-divider bg-white p-5">
            <div className="h-5 w-1/2 rounded skeleton-shimmer" />
            <div className="mt-6 space-y-3">
              <div className="h-4 rounded skeleton-shimmer" />
              <div className="h-4 rounded skeleton-shimmer" />
              <div className="h-12 rounded-lg skeleton-shimmer" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
