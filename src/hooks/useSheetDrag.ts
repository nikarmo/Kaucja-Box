import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';

const CLOSE_DISTANCE_PX = 90;
/** A quick flick closes the sheet even when it is short */
const CLOSE_SPEED_PX_PER_MS = 0.5;
const MIN_FLICK_PX = 24;
const SLIDE_MS = 180;

/** Lets a bottom sheet be pulled down by its top part; on wide screens it is an ordinary window. */
export function useSheetDrag(onClose: () => void) {
  const [offset, setOffset] = useState<number | 'closing'>(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ id: number; y: number; time: number } | null>(null);

  const close = () => {
    setOffset('closing');
    window.setTimeout(() => {
      setOffset(0);
      onClose();
    }, SLIDE_MS);
  };

  const end = (e: PointerEvent, cancelled: boolean) => {
    const from = start.current;
    if (!from || from.id !== e.pointerId) return;
    start.current = null;
    setDragging(false);
    const distance = e.clientY - from.y;
    const speed = distance / Math.max(1, e.timeStamp - from.time);
    const flicked = distance > MIN_FLICK_PX && speed > CLOSE_SPEED_PX_PER_MS;
    if (!cancelled && (distance > CLOSE_DISTANCE_PX || flicked)) close();
    else setOffset(0);
  };

  const sheetStyle: CSSProperties = {
    transform: offset === 'closing' ? 'translateY(100%)' : offset > 0 ? `translateY(${offset}px)` : undefined,
    transition: dragging ? 'none' : `transform ${SLIDE_MS}ms ease-out`,
  };

  return {
    sheetStyle,
    dragProps: {
      style: { touchAction: 'none' } as CSSProperties,
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (offset === 'closing' || start.current || (e.target as Element).closest('button')) return;
        if (window.matchMedia('(min-width: 40rem)').matches) return;
        start.current = { id: e.pointerId, y: e.clientY, time: e.timeStamp };
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      },
      onPointerMove: (e: PointerEvent) => {
        if (start.current?.id === e.pointerId) setOffset(Math.max(0, e.clientY - start.current.y));
      },
      onPointerUp: (e: PointerEvent) => end(e, false),
      onPointerCancel: (e: PointerEvent) => end(e, true),
    },
  };
}
