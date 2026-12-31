'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { routeOf } from './shellNav';
import { CitySheet } from './Grouped';
import { CITIES, decline, hasChosen, placeFromCoords, setPlace, usePlace } from '@/lib/place';

/** the screens the answer changes: the question waits for one of them */
const ASKED_ON = ['/', '/times', '/qibla', '/night', '/fasting', '/ramadan', '/friday'];

/** Asked once, on the first visit, with the reason in one line. */
export function PlaceBar() {
  const place = usePlace();
  const [ready, setReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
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

  const ask = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNote('مش قادرين نعرف الموقع من هنا. اختار مدينتك من القايمة.');
      return;
    }
    setBusy(true);
    setNote(null);
    // a phone indoors answers late on the first try, so a timeout or a "no fix"
    // gets one more go with a wider window before he is told anything
    const attempt = (triesLeft: number) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setBusy(false);
          setPlace(placeFromCoords(pos.coords.latitude, pos.coords.longitude));
          setReady(true);
        },
        (err) => {
          // the reason is written down before it is turned into a sentence:
          // a swallowed code looks exactly like a refusal in a screenshot
          try {
            console.warn('[place] geolocation failed', { code: err.code, message: err.message, triesLeft });
          } catch {
            /* no console: the message below still shows */
          }
          if (triesLeft > 0 && err.code !== err.PERMISSION_DENIED) {
            attempt(triesLeft - 1);
            return;
          }
          setBusy(false);
          // say which of the three it was: a swallowed reason looks the same as a
          // refusal, and a refusal is the only one he can fix from the phone
          setNote(
            err.code === err.PERMISSION_DENIED
              ? 'من غير إذن الموقع، هنحسب بالقاهرة. افتح إعدادات التطبيق واسمح بالموقع، أو غيّر المدينة من هنا.'
              : err.code === err.POSITION_UNAVAILABLE
                ? 'الجهاز مش لاقي إشارة موقع دلوقتي. جرّب تاني بعد شوية، أو اختار مدينتك من القايمة.'
                : 'الموقع اتأخر في الرد. جرّب تاني، أو اختار مدينتك من القايمة.'
          );
        },
        triesLeft > 0
          ? { timeout: 10000, maximumAge: 600000 }
          : { timeout: 25000, maximumAge: 0, enableHighAccuracy: true }
      );
    };
    attempt(1);
  };

  return (
    <div className="place-bar" dir="rtl">
      <div className="place-bar-text">
        <b>نحسب المواقيت لمكانك؟</b>
        <span>المواقيت بتتحسب على جهازك. اللي بيتبعت مكان تقريبي (حوالي ١٠ كم) لخدمة الطقس بس.</span>
      </div>
      <div className="place-bar-actions">
        <button type="button" className="place-btn is-main" onClick={ask} disabled={busy}>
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
      {note ? <p className="place-note">{note}</p> : null}
    </div>
  );
}
