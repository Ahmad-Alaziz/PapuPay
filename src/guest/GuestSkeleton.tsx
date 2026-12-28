/** Pure markup so the same card silhouette can paint before and after hydration. */
export const CardSkeleton = () => (
  <div className="guest-card-skeleton" aria-hidden="true">
    <div className="guest-skeleton-title" />
    <div className="guest-skeleton-pass" />
    <div className="guest-skeleton-lines" />
  </div>
);
