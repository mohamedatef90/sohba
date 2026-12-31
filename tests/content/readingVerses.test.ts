import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ayahsOn } from '@/lib/mushafNav';
import { heldSurahVerses, loadSurahs, loadSurahVerses } from '@/lib/readingVerses';

afterEach(() => {
  vi.unstubAllGlobals();
});

const fileOf = (surah: number) => JSON.parse(readFileSync(`public/quran/${surah}.json`, 'utf8')) as { verses: string[] };

describe('reading-mode surah loading', () => {
  it('asks for every surah on a page that holds three, including An-Nas on 604', async () => {
    const seen: number[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      const n = Number(/\/quran\/(\d+)\.json$/.exec(String(url))?.[1]);
      seen.push(n);
      return { ok: true, status: 200, json: async () => fileOf(n) };
    });
    const ids = [...new Set(ayahsOn(604).map((x) => x.s))];
    expect(ids).toEqual([112, 113, 114]);
    await loadSurahs(ids);
    expect(seen).toEqual([112, 113, 114]);
    expect(heldSurahVerses(114)).toEqual(fileOf(114).verses);
  });

  it('a failed fetch is not cached, so a retry really asks again', async () => {
    let down = true;
    let n = 0;
    vi.stubGlobal('fetch', async () => {
      n += 1;
      if (down) return { ok: false, status: 503, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => fileOf(1) };
    });
    await expect(loadSurahVerses(1)).rejects.toThrow('HTTP 503');
    expect(heldSurahVerses(1)).toBeUndefined();
    down = false;
    await expect(loadSurahVerses(1)).resolves.toEqual(fileOf(1).verses);
    expect(n).toBe(2);
  });
});
