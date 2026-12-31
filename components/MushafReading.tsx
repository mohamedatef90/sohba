'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ayahsOn } from '@/lib/mushafNav';
import { heldSurahVerses, loadSurahs } from '@/lib/readingVerses';
import AyahRosette from './AyahRosette';
import { LoadFail } from './skel';
import { prefsStyle, type ReaderPrefs } from '@/lib/readerPrefs';

type Group = { surah: number; ayahs: { a: number; text: string }[] };

/** load every surah the page holds; cache hits are ready on the first paint */
function useSurahs(ids: number[]) {
  const key = ids.join(',');
  const [, bump] = useState(0);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const texts: Record<number, string[]> = {};
  for (const id of ids) {
    const held = heldSurahVerses(id);
    if (held) texts[id] = held;
  }
  const failed = failedFor === key;

  useEffect(() => {
    let alive = true;
    setFailedFor(null);
    if (ids.every((id) => heldSurahVerses(id))) return;
    loadSurahs(ids)
      .then(() => {
        if (alive) bump((n) => n + 1);
      })
      .catch(() => {
        if (alive) setFailedFor(key);
      });
    return () => {
      alive = false;
    };
    // ids is represented by key so a new array of the same surahs does not refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);

  return {
    texts,
    failed,
    retry: () => {
      setFailedFor(null);
      setNonce((n) => n + 1);
    },
  };
}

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
  const { texts, failed, retry } = useSurahs(surahs);
  const ready = surahs.length > 0 && surahs.every((s) => texts[s]) && ayahs.every((x) => Boolean(texts[x.s]?.[x.a - 1]));

  // every surah on the page, and every ayah of those surahs that the page holds
  const groups: Group[] = useMemo(
    () =>
      surahs.map((s) => ({
        surah: s,
        ayahs: ayahs.filter((x) => x.s === s).map((x) => ({ a: x.a, text: texts[s]?.[x.a - 1] ?? '' })),
      })),
    [ayahs, surahs, texts],
  );

  return (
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
      {failed ? (
        <LoadFail onRetry={retry} note="نص الصفحة ما وصلش" />
      ) : !ready ? (
        <p className="rd-fail">…جارٍ تحميل الصفحة</p>
      ) : (
        groups.map((g) => (
          <div className="rd-block" key={g.surah}>
            <p className="rd-text">
              {g.ayahs.map((a) => (
                <span className="rd-ayah" key={a.a} data-ayah={`${g.surah}:${a.a}`}>
                  {a.text} <AyahRosette n={a.a} />{' '}
                </span>
              ))}
            </p>
          </div>
        ))
      )}
    </div>
  );
}

const swipe = { current: null as { x: number; y: number; at: number } | null };
