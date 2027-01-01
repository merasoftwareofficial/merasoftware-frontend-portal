let lockCount = 0;
let previousOverflow = "";

/**
 * Reference-counted body scroll lock shared by Modal and MobileSidebarDrawer.
 * Prevents nested/overlapping overlays from capturing `overflow: hidden` as the
 * "previous" value or unlocking scroll while another overlay is still open.
 */
export function acquireBodyScrollLock() {
  if (typeof document === "undefined") return () => {};

  if (lockCount === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }

  lockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.body.style.overflow = previousOverflow;
    }
  };
}
