// the phone's back button. what is open on top of a screen (a sheet, a menu, the
// full-screen reader) registers here while it is open, and back closes the last one
import { useEffect, useRef } from 'react';
import { BASE_PATH } from '@/lib/config';

const open: (() => void)[] = [];

export function onBack(close: () => void) {
  open.push(close);
  return () => {
    const i = open.lastIndexOf(close);
    if (i >= 0) open.splice(i, 1);
  };
}

/** `close` answers back while `on` */
export function useBack(on: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => (on ? onBack(() => latest.current()) : undefined), [on]);
}

/** asked by MainActivity: 'handled' closed something, 'home' may leave the app, 'go' goes back a screen */
export function answerBack(path: string): 'handled' | 'home' | 'go' {
  const top = open[open.length - 1];
  if (top) {
    top();
    return 'handled';
  }
  return path.replace(/\/+$/, '') === BASE_PATH ? 'home' : 'go';
}
