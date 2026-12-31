import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { anchorOf, screenOf } from '@/lib/readerFlow';
import { joinSplit } from '@/lib/quranSearch';

// ayah 2 runs from screen 0 to 3, ayah 4 from 4 to the end
const flow = { screens: 7, starts: [0, 0, 3, 4] };

describe('the reading mode keeps the place, not the screen', () => {
  it('comes back to every screen from its own place', () => {
    for (let i = 0; i < flow.screens; i++) expect(screenOf(flow, anchorOf(flow, i))).toBe(i);
  });

  it('opens a screen at its first new ayah, or inside the one running through it', () => {
    expect(anchorOf(flow, 3)).toEqual({ a: 3, part: 0 });
    expect(anchorOf(flow, 1)).toMatchObject({ a: 2 });
    expect(anchorOf(flow, 6)).toEqual({ a: 4, part: 1 });
  });

  it('stays at the same ayah when bigger type makes more screens', () => {
    const big = { screens: 14, starts: [0, 1, 6, 8] };
    expect(screenOf(big, anchorOf(flow, 3))).toBe(6);
    expect(screenOf(big, anchorOf(flow, 6))).toBe(13);
  });

  it('never leaves the surah', () => {
    expect(screenOf({ screens: 1, starts: [0, 0, 0] }, { a: 3, part: 1 })).toBe(0);
  });
});

it('joins the words the text file splits, and changes nothing but those spaces', () => {
  let joined = 0;
  for (let n = 1; n <= 114; n++) {
    const { verses } = JSON.parse(readFileSync(`public/quran/${n}.json`, 'utf8')) as { verses: string[] };
    for (const raw of verses) {
      const shown = joinSplit(raw);
      expect(shown.replace(/\s/g, '')).toBe(raw.replace(/\s/g, ''));
      // no word of the Quran is a lone alef or alef maqsura
      expect(shown.split(/\s+/).some((w) => /^[اى][^\u0621-\u064A\u0671]*$/.test(w))).toBe(false);
      joined += raw.length - shown.length;
    }
  }
  expect(joined).toBe(2418);
});
