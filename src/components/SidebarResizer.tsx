import { cn } from '../lib/cn';
import type { KeyboardEvent, PointerEvent } from 'react';

type Props = {
  width: number;
  min: number;
  max: number;
  onResize: (width: number) => void;
  /** Double-click restores this width. */
  defaultWidth: number;
  /** Which edge of the panel the handle sits on: `right` for a panel on the left of the window. */
  side?: 'left' | 'right';
  label?: string;
};

const keyStep = 16;

/** Drag handle on a side panel's inner edge. Also a focusable separator: arrow keys resize, Home and End jump to the limits. */
export default function SidebarResizer({ width, min, max, onResize, defaultWidth, side = 'right', label = 'Resize sidebar' }: Props) {
  const direction = side === 'right' ? 1 : -1;
  const clamp = (value: number) => Math.round(Math.max(min, Math.min(max, value)));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = width;
    handle.setPointerCapture(event.pointerId);
    // Keep the resize cursor and stop text selection while the pointer crosses the editor.
    const { cursor, userSelect } = document.body.style;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    const move = (moveEvent: globalThis.PointerEvent) => onResize(clamp(startWidth + (moveEvent.clientX - startX) * direction));
    const end = () => {
      document.body.style.cursor = cursor;
      document.body.style.userSelect = userSelect;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowLeft: width - keyStep * direction, ArrowRight: width + keyStep * direction, Home: min, End: max }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onResize(clamp(next));
  };

  return <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={width} aria-valuemin={min} aria-valuemax={max}
    tabIndex={0} title="Drag to resize · double-click to reset" onPointerDown={onPointerDown} onKeyDown={onKeyDown} onDoubleClick={() => onResize(defaultWidth)}
    className={cn(side === 'right' ? '-right-1' : '-left-1', 'absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:transition-colors hover:after:bg-ink/20 focus-visible:after:bg-ink/40')}/>;
}
