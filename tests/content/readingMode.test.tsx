import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import MushafReading from '@/components/MushafReading';
import { ayahsOn, PAGES } from '@/lib/mushafNav';
import { DEFAULTS } from '@/lib/readerPrefs';
import { holdSurahVerses } from '@/lib/readingVerses';

const versesOf = (surah: number) =>
  (JSON.parse(readFileSync(`public/quran/${surah}.json`, 'utf8')) as { verses: string[] }).verses;

const unescape = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

beforeAll(() => {
  for (let s = 1; s <= 114; s++) holdSurahVerses(s, versesOf(s));
});

const renderPage = (page: number) =>
  renderToStaticMarkup(<MushafReading page={page} prefs={DEFAULTS} onTurn={() => {}} onTapBars={() => {}} />);

/** surah:ayah keys and verse text in the order the reading page painted them */
function renderedAyahs(html: string) {
  return [...html.matchAll(/<span class="rd-ayah" data-ayah="(\d+):(\d+)">([\s\S]*?)<span class="rd-num"/g)].map((m) => ({
    key: `${m[1]}:${m[2]}`,
    text: unescape(m[3]).trim(),
  }));
}

describe('reading mode', () => {
  it('renders every ayah ayahsOn returns, on all 604 pages, in order', () => {
    for (let page = 1; page <= PAGES; page++) {
      const want = ayahsOn(page).map((x) => ({ key: `${x.s}:${x.a}`, text: versesOf(x.s)[x.a - 1] }));
      expect(renderedAyahs(renderPage(page)), `page ${page}`).toEqual(want);
    }
  });

  it('page 604 includes An-Nas 114:1-6', () => {
    const html = renderPage(604);
    const nas = versesOf(114);
    expect(nas).toHaveLength(6);
    for (let a = 1; a <= 6; a++) {
      expect(html, `114:${a}`).toContain(`data-ayah="114:${a}"`);
      expect(unescape(html), `114:${a} text`).toContain(nas[a - 1]);
    }
  });
});
