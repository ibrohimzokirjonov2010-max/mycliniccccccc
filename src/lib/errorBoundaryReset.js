/** True when a route change should clear a page error so it cannot stick to the next screen. */
export function errorBoundaryShouldReset(previousKey, nextKey, hasError) {
  return !!hasError && previousKey !== nextKey;
}
