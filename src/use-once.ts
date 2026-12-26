import { useRef } from 'react';

const DOUBLE_TAP_MS = 700;

/** Wraps an action so a double tap runs it once. For screens where the next thing to tap looks like the last. */
export function useOnce() {
  const last = useRef(0);
  return (act: () => void) => () => {
    const now = Date.now();
    if (now - last.current < DOUBLE_TAP_MS) return;
    last.current = now;
    act();
  };
}
