// session cache for reading-mode surah text. a successful fetch is kept so
// paging back and forth does not download the same surah again. the request
// itself stays `fetch(/quran/N.json)` so the service worker still sees it.
import { BASE_PATH } from '@/lib/config';

const cache = new Map<number, string[]>();
const inflight = new Map<number, Promise<string[]>>();

/** keep verses the way a successful fetch would, so the next read is local */
export function holdSurahVerses(surah: number, verses: string[]) {
  cache.set(surah, verses);
}

export function heldSurahVerses(surah: number) {
  return cache.get(surah);
}

/** one surah: cache hit, or the in-flight request, or a fresh fetch */
export function loadSurahVerses(surah: number): Promise<string[]> {
  const held = cache.get(surah);
  if (held) return Promise.resolve(held);
  let pending = inflight.get(surah);
  if (!pending) {
    pending = fetch(`${BASE_PATH}/quran/${surah}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{ verses: string[] }>;
      })
      .then((d) => {
        if (!Array.isArray(d.verses) || !d.verses.length) throw new Error(`surah ${surah}: not the text`);
        cache.set(surah, d.verses);
        return d.verses;
      })
      .finally(() => {
        inflight.delete(surah);
      });
    inflight.set(surah, pending);
  }
  return pending;
}

/** every surah the page needs; rejects if any one of them fails */
export function loadSurahs(ids: number[]) {
  return Promise.all(ids.map(loadSurahVerses));
}
