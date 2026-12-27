import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { check, wrong } from '@/scripts/check-base.mjs';
import { MOVED_LATER, RESTORE_DISMISSED, WEEK, movedDue, newAddress, noticeBoot, restoreDue } from '@/lib/newHome';

const store = (values: Record<string, string>) => ({
  getItem: (k: string) => values[k] ?? null,
  key: (i: number) => Object.keys(values)[i] ?? null,
  length: Object.keys(values).length,
});

const NOW = 1_800_000_000_000;

/** the boot script's piece, over a fake page: did it mark the body? */
function booted(restore: boolean, moved: boolean, values: Record<string, string>) {
  const marks: string[] = [];
  const s = store(values);
  class Clock extends Date {
    static now() { return NOW; }
  }
  new Function('b', 'get', 'localStorage', 'Date', noticeBoot(restore, moved))({ setAttribute: (k: string) => marks.push(k) }, s.getItem, s, Clock);
  return marks;
}

describe('the line that offers the old backup', () => {
  const cases: [string, Record<string, string>, boolean][] = [
    ['a first visit', {}, true],
    ['only the city question answered', { 'sohba.place.declined': '1' }, true],
    ['only a city chosen', { 'sohba.place.v1': '{}' }, true],
    ['another app on the origin', { 'other.key': '1' }, true],
    ['a name', { 'sohba.name': 'x' }, false],
    ['a reading place', { 'sohba.quran.pos': '{}' }, false],
    ['an imported collection', { 'sohba.mine.favorites': '{}' }, false],
    ['dismissed', { [RESTORE_DISMISSED]: '1' }, false],
  ];
  it.each(cases)('%s', (_, values, due) => {
    expect(restoreDue(store(values))).toBe(due);
    expect(booted(true, false, values)).toEqual(due ? ['data-restore'] : []);
  });
});

describe('the card on the old address', () => {
  const cases: [string, Record<string, string>, boolean][] = [
    ['never put off', { 'sohba.name': 'x' }, true],
    ['put off yesterday', { [MOVED_LATER]: String(NOW - 86_400_000) }, false],
    ['a week later', { [MOVED_LATER]: String(NOW - WEEK) }, true],
    ['a clock set back', { [MOVED_LATER]: String(NOW + 86_400_000) }, true],
    ['junk', { [MOVED_LATER]: 'x' }, true],
  ];
  it.each(cases)('%s', (_, values, due) => {
    expect(movedDue(store(values), NOW)).toBe(due);
    expect(booted(false, true, values)).toEqual(due ? ['data-moved'] : []);
  });

  it('takes an https address and nothing else', () => {
    expect(newAddress('https://sohba.pxlmint.com')).toBe('https://sohba.pxlmint.com/');
    for (const bad of [undefined, '', 'sohba.pxlmint.com', 'http://sohba.pxlmint.com', 'javascript:alert(1)']) expect(newAddress(bad)).toBe('');
  });

  it('adds nothing to the boot script when neither card applies', () => {
    expect(noticeBoot(false, false)).toBe('');
  });
});

describe('check-base, run after every build', () => {
  it('finds the old folder in a root build, not the names that only look like it', () => {
    for (const bad of ['"/sohba/sw.js"', 'url(/sohba/_next/x.woff2)', 'href="/sohba"']) expect(wrong('a.js', bad, ''), bad).not.toEqual([]);
    for (const fine of ['https://sohba.pxlmint.com/', 'sohba-pages-v1', 'sohba.theme', 'sohba-backup']) expect(wrong('a.js', fine, ''), fine).toEqual([]);
  });

  it('finds an address that misses the base in the old build', () => {
    const html = '<a href="/sohba/quran/">a</a><a href="/sohba">b</a><link href="//cdn.test/x"><img src="/icons/a.png"><link rel="preconnect" href="/" crossorigin="">';
    expect(wrong('index.html', html, '/sohba')).toEqual(['/icons/a.png']);
  });

  // the built folder itself is checked by `npm run build` (postbuild)
  it('reads nothing from an empty folder, which the script treats as a failure', () => {
    const empty = mkdtempSync(join(tmpdir(), 'sohba-check-'));
    expect(check(empty, '')).toEqual({ bad: [], read: 0 });
    rmSync(empty, { recursive: true });
  });
});
