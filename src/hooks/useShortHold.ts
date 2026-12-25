import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** An ordinary tap takes about 100 ms */
const HOLD_MS = 250;
const MAX_MOVE_PX = 12;

/** The finger is still down when the view closes; its release must not press what appears underneath. */
function swallowClickOnRelease() {
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const release = () => {
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
    window.setTimeout(() => window.removeEventListener('click', swallow, true), 100);
  };
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
}

/** Handlers for a press slightly longer than a tap, anywhere except on buttons. */
export function useShortHold(onHold: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const cancel = () => window.clearTimeout(timer.current);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return {
    onPointerDown: (e: PointerEvent) => {
      cancel();
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        swallowClickOnRelease();
        onHold();
      }, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MAX_MOVE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };
}
