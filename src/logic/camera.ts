/**
 * Scrolling camera math for the map view (GAMEPLAY.md > Level Layout).
 * Pure numbers in pixels, kept out of the DOM code so it can be tested.
 */

/**
 * Where to place the map's origin along one axis of the viewport, in pixels
 * (a translate offset, usually negative). Centers the target and stops at the
 * map's edges. `startInset` lets the map's starting edge scroll past an
 * overlay, such as the powerup buttons over the left edge, so the first
 * tiles never stay hidden under it. A map smaller than the view is centered
 * in the space after the inset.
 */
export function cameraOffset(targetCenterPx: number, mapPx: number, viewPx: number, startInset = 0): number {
  const maxOffset = startInset;
  const minOffset = viewPx - mapPx;
  if (minOffset >= maxOffset) {
    return startInset + (viewPx - startInset - mapPx) / 2;
  }
  const centered = viewPx / 2 - targetCenterPx;
  return Math.min(maxOffset, Math.max(minOffset, centered));
}
