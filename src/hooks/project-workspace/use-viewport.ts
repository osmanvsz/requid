import { useSyncExternalStore } from 'react';

const DEFAULT_VIEWPORT = { width: 1440, height: 900 };

let viewportSnapshot = DEFAULT_VIEWPORT;

function subscribeToViewport(onStoreChange: () => void) {
  window.addEventListener('resize', onStoreChange);
  return () => window.removeEventListener('resize', onStoreChange);
}

function getViewportSnapshot() {
  if (typeof window === 'undefined') {
    return DEFAULT_VIEWPORT;
  }

  const nextWidth = window.innerWidth;
  const nextHeight = window.innerHeight;

  if (viewportSnapshot.width !== nextWidth || viewportSnapshot.height !== nextHeight) {
    viewportSnapshot = {
      width: nextWidth,
      height: nextHeight,
    };
  }

  return viewportSnapshot;
}

function getViewportServerSnapshot() {
  return DEFAULT_VIEWPORT;
}

export function useViewport() {
  return useSyncExternalStore(subscribeToViewport, getViewportSnapshot, getViewportServerSnapshot);
}
