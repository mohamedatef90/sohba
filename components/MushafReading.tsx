'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type Ref, useImperativeHandle } from 'react';
import { BASE_PATH } from '@/lib/config';
import { firstOn, pageOfAyah } from '@/lib/mushafNav';
import { joinSplit } from '@/lib/quranSearch';
import { SURAHS } from '@/lib/surahs';
import { anchorOf, screenOf, type Anchor, type Flow } from '@/lib/readerFlow';
import { prefsStyle, type ReaderPrefs } from '@/lib/readerPrefs';
import AyahRosette, { RosetteShape } from './AyahRosette';
import { EDGE, dragAxis, dragEnd, dragStarts } from './shellNav';

// one fetch per surah for the whole session: paging back and forth must not
// re-download what it already has
const cache = new Map<number, string[]>();
const LAST = 114;
const SETTLE_MS = 230;
const BASMALA = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ';

function useVerses(surah: number) {
  const [verses, setVerses] = useState<string[] | null>(cache.get(surah) ?? null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (cache.has(surah)) return;
    let alive = true;
    setFailed(false);
    fetch(`${BASE_PATH}/quran/${surah}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{ verses: string[] }>;
      })
      .then((d) => {
        // the file splits a word before its silent alef: «قليلࣰ ا» is one word
        const verses = d.verses.map(joinSplit);
        cache.set(surah, verses);
        if (alive) setVerses(verses);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [surah, tries]);
  return { verses, failed, retry: () => setTries((n) => n + 1) };
}

/**
 * One surah poured into screens: columns exactly as wide as the text, running
 * to the left. The browser breaks the lines, so nothing is cut or lost.
 */
const Surah = memo(function Surah({ n, at, layout, hidden, onFlow }: {
  n: number;
  /** screens to the left of the surah on show; negative is to its right */
  at: number;
  /** changes when the type does: measure again */
  layout: string;
  hidden: boolean;
  onFlow: (n: number, flow: Flow) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { verses, failed, retry } = useVerses(n);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !verses) return;
    const measure = () => {
      const width = el.parentElement!.getBoundingClientRect().width;
      if (!width) return;
      const right = el.getBoundingClientRect().right;
      const screen = (r?: DOMRect) => (r ? Math.max(0, Math.floor((right - r.right + 1) / width)) : 0);
      const spans = [...el.querySelectorAll('.rd-ayah')];
      const ends = spans[spans.length - 1].getClientRects();
      onFlow(n, { screens: screen(ends[ends.length - 1]) + 1, starts: spans.map((s) => screen(s.getClientRects()[0])) });
    };
    measure();
    // a turned phone, and a font that arrives after its text, both move the lines
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    document.fonts?.addEventListener('loadingdone', measure);
    return () => {
      seen.disconnect();
      document.fonts?.removeEventListener('loadingdone', measure);
    };
  }, [n, verses, layout, onFlow]);

  return (
    <div ref={box} className="rd-flow" data-surah={n} style={{ right: `calc(var(--rd-side) + ${at * 100}%)` }} aria-hidden={hidden || undefined}>
      {verses ? (
        <>
          <h2 className="rd-surah">سورة {SURAHS[n - 1].name}</h2>
          {n !== 1 && n !== 9 ? <p className="rd-basmala">{BASMALA}</p> : null}
          <p className="rd-text">
            {verses.map((text, i) => (
              <span className="rd-ayah" key={i}>{text} <AyahRosette n={i + 1} />{' '}</span>
            ))}
          </p>
        </>
      ) : failed ? (
        <div className="rd-fail" role="alert">
          <p>السورة ما اتحملتش.</p>
          <button type="button" className="rd-btn" onClick={retry}>جرّب تاني</button>
        </div>
      ) : (
        <p className="rd-fail" role="status">جارٍ تحميل السورة…</p>
      )}
    </div>
  );
});

export type ReadingHandle = { open: (surah: number, ayah: number) => void };
type Spot = { surah: number; anchor: Anchor };

// the very screen he left, inside the printed page that is his saved place. the
// page stays the one place the app knows; this only refines it, on the same page
const SPOT_KEY = 'sohba.reader.at';
const keepSpot = (page: number, { surah, anchor }: Spot) => {
  try { localStorage.setItem(SPOT_KEY, JSON.stringify({ page, surah, ...anchor })); } catch { /* no storage: the page is enough */ }
};
const opens = (page: number): Spot => {
  const f = firstOn(page);
  return { surah: f.s, anchor: { a: f.a, part: 0 } };
};
const leftAt = (page: number): Spot | null => {
  try {
    const k = JSON.parse(localStorage.getItem(SPOT_KEY) ?? 'null');
    if (k?.page !== page || !(k.a >= 1 && k.a <= SURAHS[k.surah - 1]?.verses) || !(k.part >= 0 && k.part <= 1)) return null;
    return pageOfAyah(k.surah, k.a) === page ? { surah: k.surah, anchor: { a: k.a, part: k.part } } : null;
  } catch {
    return null;
  }
};

/**
 * The reading mode, an e-book: a surah is a chapter, a screen is a page, and
 * nothing scrolls. It turns the way a mushaf does, the next page comes from the
 * left. The printed page number follows the text, so his place is one place in
 * both ways of reading.
 */
export default function MushafReading({ page, prefs, onPage, onSurah, onBars, onRead, ref }: {
  page: number;
  prefs: ReaderPrefs;
  /** the printed page the screen opens, when turning reaches another one */
  onPage: (page: number) => void;
  onSurah: (surah: number) => void;
  onBars: () => void;
  /** he turned from the page itself, not from the tools */
  onRead: () => void;
  ref?: Ref<ReadingHandle>;
}) {
  const [spot, setSpot] = useState<Spot>(() => opens(page));
  const flows = useRef(new Map<number, Flow>());
  const [, redraw] = useState(0);
  const onFlow = useCallback((n: number, flow: Flow) => {
    const old = flows.current.get(n);
    if (old && old.screens === flow.screens && old.starts.every((s, i) => s === flow.starts[i])) return;
    flows.current.set(n, flow);
    redraw((v) => v + 1);
  }, []);

  const flow = flows.current.get(spot.surah);
  const screen = flow ? screenOf(flow, spot.anchor) : 0;

  const said = useRef(page);
  const show = (surah: number, anchor: Anchor) => {
    setSpot({ surah, anchor });
    onSurah(surah);
    const p = pageOfAyah(surah, anchor.a);
    if (p !== said.current) {
      said.current = p;
      onPage(p);
    }
  };
  // the page he left opens on the screen he left. any later page comes from
  // elsewhere, the slider, a juz, the recitation moving on, and opens at its top
  const opened = useRef(false);
  useEffect(() => {
    const first = !opened.current;
    opened.current = true;
    const to = first ? leftAt(page) : page === said.current ? null : opens(page);
    said.current = page;
    if (!to) return;
    setSpot(to);
    onSurah(to.surah);
  }, [page]);

  /** the place one screen away, or null at either end of the mushaf */
  const beside = (way: 1 | -1): Spot | null => {
    if (!flow) return null;
    const to = screen + way;
    if (to >= 0 && to < flow.screens) return { surah: spot.surah, anchor: anchorOf(flow, to) };
    const surah = spot.surah + way;
    if (surah < 1 || surah > LAST) return null;
    // back into a surah that is not laid out yet: its last ayah, to the end
    return { surah, anchor: way > 0 ? { a: 1, part: 0 } : { a: SURAHS[surah - 1].verses, part: 1 } };
  };

  /* ---- turning: transforms only ---- */
  const surface = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; edge: boolean; on: boolean; trail: [number, number][] } | null>(null);
  const settling = useRef<{ timer: ReturnType<typeof setTimeout>; done: () => void } | null>(null);
  const touched = useRef(0);

  const place = (dx: number, smooth: boolean) => {
    const t = track.current;
    if (!t) return;
    t.style.transition = smooth ? `transform ${SETTLE_MS}ms cubic-bezier(0.22, 0.7, 0.3, 1)` : 'none';
    t.style.transform = `translate3d(calc(${screen * 100}% + ${dx}px), 0, 0)`;
  };
  // the new screen is in place in the same frame the old transform goes
  useLayoutEffect(() => { if (!drag.current?.on && !settling.current) place(0, false); });
  useEffect(() => () => clearTimeout(settling.current?.timer), []);

  const settle = (dx: number, done: () => void) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
    place(dx, true);
    const end = () => { settling.current = null; done(); };
    settling.current = { timer: setTimeout(end, SETTLE_MS), done: end };
  };
  const turn = (way: 1 | -1) => {
    // still arriving from the last turn: this tap is dropped, not queued
    if (settling.current) return;
    const to = beside(way);
    if (!to) { place(0, true); return; }
    settle(way * surface.current!.clientWidth, () => { keepSpot(pageOfAyah(to.surah, to.anchor.a), to); show(to.surah, to.anchor); });
  };
  const read = (way: 1 | -1) => { onRead(); turn(way); };
  useImperativeHandle(ref, () => ({
    open: (surah, ayah) => show(surah, { a: ayah, part: 0 }),
  }));

  const touchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 1) { drag.current = null; place(0, true); return; }
    // a quick reader: the last turn lands now and this one starts
    if (settling.current) { clearTimeout(settling.current.timer); settling.current.done(); }
    const t = e.touches[0];
    const edge = !dragStarts(t.clientX, window.innerWidth, EDGE);
    drag.current = { x: t.clientX, y: t.clientY, edge, on: false, trail: [[e.timeStamp, t.clientX]] };
  };
  const touchMove = (e: React.TouchEvent) => {
    const d = drag.current;
    if (!d) return;
    const t = e.touches[0];
    const dx = t.clientX - d.x;
    if (!d.on) {
      const axis = dragAxis(dx, t.clientY - d.y);
      // the very edge is the system's back swipe: a tap there still counts
      if (axis === 'y' || (axis && d.edge)) { drag.current = null; return; }
      if (axis !== 'x') return;
      d.on = true;
    }
    d.trail.push([e.timeStamp, t.clientX]);
    while (d.trail.length > 2 && e.timeStamp - d.trail[0][0] > 100) d.trail.shift();
    place(beside(dx > 0 ? 1 : -1) ? dx : dx * 0.2, false);
  };
  const touchEnd = (e: React.TouchEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const x = e.changedTouches[0].clientX;
    if (!d.on) {
      // read here and not from the click: the browser drops the click of a tap
      // that comes right after a swipe. a finger held down is not a tap
      if ((e.target as HTMLElement).closest('button') || e.timeStamp - d.trail[0][0] > 500) return;
      touched.current = Date.now();
      tapAt(x);
      return;
    }
    touched.current = Date.now();
    const [t0, x0] = d.trail[0];
    const way = dragEnd(x - d.x, (x - x0) / Math.max(16, e.timeStamp - t0), surface.current!.clientWidth);
    if (way && beside(way === 'next' ? 1 : -1)) read(way === 'next' ? 1 : -1);
    else place(0, true);
  };
  // a mouse; a finger was already answered above
  const click = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button') || Date.now() - touched.current < 600) return;
    tapAt(e.clientX);
  };
  const tapAt = (x: number) => {
    const at = x / surface.current!.clientWidth;
    if (at < 0.3) read(1);
    else if (at > 0.7) read(-1);
    else onBars();
  };

  // the surah on show, and the one across the nearest edge once it is near
  const { surah } = spot;
  const parts = [{ n: surah, at: 0 }];
  if (flow && surah < LAST && screen >= flow.screens - 2) parts.push({ n: surah + 1, at: flow.screens });
  if (flow && surah > 1 && screen <= 1) parts.push({ n: surah - 1, at: -(flows.current.get(surah - 1)?.screens ?? 1) });
  const layout = [prefs.size, prefs.family, prefs.line, prefs.margin].join('|');

  return (
    <div
      ref={surface}
      className={`rd-surface is-${prefs.theme}`}
      style={prefsStyle(prefs)}
      data-page={page}
      data-screen={flow ? `${surah}:${screen + 1}/${flow.screens}` : undefined}
      onTouchStart={touchStart}
      onTouchMove={touchMove}
      onTouchEnd={touchEnd}
      onTouchCancel={() => { drag.current = null; place(0, true); }}
      onClick={click}
    >
      <RosetteShape />
      <div ref={track} className="rd-track">
        {parts.map((p) => <Surah key={p.n} n={p.n} at={p.at} hidden={p.n !== surah} layout={layout} onFlow={onFlow} />)}
      </div>
      <button type="button" className="sr-only" onClick={() => turn(1)}>الشاشة التالية</button>
      <button type="button" className="sr-only" onClick={() => turn(-1)}>الشاشة السابقة</button>
      <button type="button" className="sr-only" onClick={onBars}>أدوات القراءة</button>
    </div>
  );
}
