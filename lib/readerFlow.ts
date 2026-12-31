// the reading mode's places. a surah is poured into screens, and how many there
// are changes with the type, so a place is held as an ayah and never as a screen

/** a place in the text: an ayah, and how far through it (0 = where it starts) */
export type Anchor = { a: number; part: number };
/** a surah laid out: how many screens, and the screen each ayah starts on */
export type Flow = { screens: number; starts: number[] };

/** the screen that shows a place */
export function screenOf({ screens, starts }: Flow, { a, part }: Anchor): number {
  const from = starts[a - 1] ?? 0;
  const to = starts[a] ?? screens - 1;
  return Math.min(screens - 1, Math.max(0, from + Math.round(part * (to - from))));
}

/** the place a screen opens: its first new ayah, or the one still running through it */
export function anchorOf({ screens, starts }: Flow, screen: number): Anchor {
  const first = starts.indexOf(screen);
  if (first >= 0) return { a: first + 1, part: 0 };
  let a = 1;
  while (a < starts.length && starts[a] < screen) a += 1;
  const from = starts[a - 1] ?? 0;
  const to = starts[a] ?? screens - 1;
  return { a, part: to > from ? (screen - from) / (to - from) : 0 };
}
