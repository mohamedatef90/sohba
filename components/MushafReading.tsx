'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE_PATH } from '@/lib/config';
import { ayahsOn } from '@/lib/mushafNav';
import AyahRosette from './AyahRosette';
import { prefsStyle, type ReaderPrefs } from '@/lib/readerPrefs';

// one fetch per surah for the whole session: paging back and forth must not
// re-download what it already has
const cache = new Map<number, string[]>();

function useVerses(surah: number) {
  const [verses, setVerses] = useState<string[] | null>(cache.get(surah) ?? null);
  useEffect(() => {
    const held = cache.get(surah);
    if (held) {
      setVerses(held);
      return;
    }
    let alive = true;
    setVerses(null);
    fetch(`${BASE_PATH}/quran/${surah}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{ verses: string[] }>;
      })
      .then((d) => {
        cache.set(surah, d.verses);
        if (alive) setVerses(d.verses);
      })
      .catch(() => {
        if (alive) setVerses(null);
      });
    return () => {
      alive = false;
    };
  }, [surah]);
  return verses;
}

type Group = { surah: number; ayahs: { a: number; text: string }[] };

/**
 * The reflowing page: the same ayahs the printed page holds, poured as text so
 * the size, the family, the line and the margin can actually change. The mushaf
 * itself is untouched: this is the other way of reading it.
 */
export default function MushafReading({
  page,
  prefs,
  onTurn,
  onTapBars,
}: {
  page: number;
  prefs: ReaderPrefs;
  onTurn: (page: number) => void;
  onTapBars: () => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const ayahs = useMemo(() => ayahsOn(page), [page]);
  const surahs = useMemo(() => [...new Set(ayahs.map((x) => x.s))], [ayahs]);
  const [texts, setTexts] = useState<Record<number, string[] | null>>({});

  // the page holds one or two surahs; ask for each and keep what comes back
  const groups: Group[] = useMemo(
    () =>
      surahs.map((s) => ({
        surah: s,
        ayahs: ayahs
          .filter((x) => x.s === s)
          .map((x) => ({ a: x.a, text: texts[s]?.[x.a - 1] ?? '' }))
          .filter((x) => x.text),
      })),
    [ayahs, surahs, texts],
  );

  return (
    <ReadingFetcher surahs={surahs} onText={(s, v) => setTexts((t) => (t[s] === v ? t : { ...t, [s]: v }))}>
      <div
        ref={surface}
        className={`rd-surface is-${prefs.theme}`}
        style={prefsStyle(prefs)}
        data-page={page}
        onTouchStart={(e) => {
          const t = e.touches[0];
          swipe.current = { x: t.clientX, y: t.clientY, at: Date.now() };
        }}
        onTouchEnd={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            onTurn(dx < 0 ? Math.min(604, page + 1) : Math.max(1, page - 1));
            return;
          }
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) onTapBars();
        }}
      >
        {groups.map((g) => (
          <div className="rd-block" key={g.surah}>
            <p className="rd-text">
              {g.ayahs.map((a) => (
                <span className="rd-ayah" key={a.a}>
                  {a.text} <AyahRosette n={a.a} />{' '}
                </span>
              ))}
            </p>
          </div>
        ))}
        {!groups.some((g) => g.ayahs.length) ? <p className="rd-fail">…جارٍ تحميل الصفحة</p> : null}
      </div>
    </ReadingFetcher>
  );
}

const swipe = { current: null as { x: number; y: number; at: number } | null };

/** fetches every surah the page needs and hands the text up once per surah */
function ReadingFetcher({
  surahs,
  onText,
  children,
}: {
  surahs: number[];
  onText: (surah: number, verses: string[] | null) => void;
  children: React.ReactNode;
}) {
  const first = surahs[0] ?? 1;
  const second = surahs[1];
  const v1 = useVerses(first);
  const v2 = useVerses(second ?? first);
  useEffect(() => {
    onText(first, v1);
  }, [first, v1, onText]);
  useEffect(() => {
    if (second) onText(second, v2);
  }, [second, v2, onText]);
  return <>{children}</>;
}
