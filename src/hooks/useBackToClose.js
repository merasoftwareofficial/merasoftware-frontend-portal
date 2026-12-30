import { useEffect, useRef } from 'react';

// Ordered LIFO stack of currently open overlays so mobile Back closes only the top-most one.
const overlayStack = [];
const pushedOverlayIds = new Set();
let nextOverlayId = 1;
let listenerAttached = false;
let ignorePopCount = 0;

function popStaleOrphanedEntry() {
  const currentId = window.history.state?.__overlayBackId;
  if (currentId && pushedOverlayIds.has(currentId) && !overlayStack.some((item) => item.id === currentId)) {
    ignorePopCount += 1;
    window.history.back();
    return true;
  }
  return false;
}

function handlePopState() {
  if (ignorePopCount > 0) {
    ignorePopCount -= 1;
    popStaleOrphanedEntry();
    return;
  }

  const top = overlayStack[overlayStack.length - 1];
  if (!top) {
    popStaleOrphanedEntry();
    return;
  }

  overlayStack.pop();
  pushedOverlayIds.delete(top.id);
  top.closedByPop = true;
  top.onCloseRef.current?.();
}

function ensureListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  window.addEventListener('popstate', handlePopState);
  listenerAttached = true;
}

/**
 * Integrates an overlay (Modal, drawer, dialog) with browser/mobile Back navigation.
 * Closing via Back pops only the top-most overlay; once none remain, Back navigates normally.
 */
export function useBackToClose(active, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active || typeof window === 'undefined') return undefined;
    ensureListener();

    const id = nextOverlayId++;
    const entry = { id, onCloseRef, closedByPop: false };
    overlayStack.push(entry);
    pushedOverlayIds.add(id);

    const prevState = window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
    window.history.pushState({ ...prevState, __overlayBackId: id }, '');

    return () => {
      const idx = overlayStack.indexOf(entry);
      if (idx >= 0) overlayStack.splice(idx, 1);

      if (entry.closedByPop) return;

      if (window.history.state?.__overlayBackId === id) {
        pushedOverlayIds.delete(id);
        ignorePopCount += 1;
        window.history.back();
      }
    };
  }, [active]);
}
