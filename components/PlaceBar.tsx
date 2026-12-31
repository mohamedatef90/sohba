'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { routeOf } from './shellNav';
import { CitySheet, LocateNote } from './Grouped';
import { locate, useLocating } from '@/lib/locate';
import { CITIES, decline, hasChosen, setPlace, usePlace } from '@/lib/place';

/** the screens the answer changes: the question waits for one of them */
const ASKED_ON = ['/', '/times', '/qibla', '/night', '/fasting', '/ramadan', '/friday'];

/** Asked once, on the first visit, with the reason in one line. */
export function PlaceBar() {
  const place = usePlace();
  const [ready, setReady] = useState(true);
  const { busy } = useLocating();
  const [picking, setPicking] = useState(false);
  // the strip outlives the screen now: its sheet must not follow to the next one
  const pathname = usePathname();
  useEffect(() => setPicking(false), [pathname]);

  useEffect(() => {
    setReady(hasChosen());
  }, [place]);

  // asked once, and never again: once a city is chosen the strip is gone and
  // the page starts at its content. changing the city lives in الإعدادات
  if (ready || !ASKED_ON.includes(routeOf(pathname))) return null;

  return (
    <div className="place-bar" dir="rtl">
      <div className="place-bar-text">
        <b>نحسب المواقيت لمكانك؟</b>
        <span>المواقيت بتتحسب على جهازك. اللي بيتبعت مكان تقريبي (حوالي ١٠ كم) لخدمة الطقس بس.</span>
      </div>
      <div className="place-bar-actions">
        <button type="button" className="place-btn is-main" onClick={() => void locate()} disabled={busy}>
          {busy ? 'بنجيب الموقع…' : 'استخدم موقعي'}
        </button>
        <button
          type="button"
          className="place-btn"
          onClick={() => {
            decline();
            setReady(true);
          }}
        >
          سيبها القاهرة
        </button>
        <select
          className="place-select"
          aria-label="اختار المدينة"
          defaultValue=""
          onChange={(e) => {
            const city = CITIES.find((c) => c.id === e.target.value);
            if (city) {
              setPlace({ ...city, source: 'manual' });
              setReady(true);
            }
          }}
        >
          <option value="">اختار مدينة</option>
          {CITIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        {/* a phone picks from a sheet instead */}
        <button type="button" className="place-btn place-city" aria-haspopup="dialog" onClick={() => setPicking(true)}>اختار مدينة</button>
        {picking ? <CitySheet onClose={() => setPicking(false)} /> : null}
      </div>
      <LocateNote />
    </div>
  );
}
