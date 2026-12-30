'use client';
import { useEffect, useRef, useState } from 'react';
import { clock, dueAdhanEvents, type PrayerKey } from '@/lib/prayer';
import { loadPlace } from '@/lib/place';
import { loadPrefs } from '@/lib/prefs';
import { alreadyFired, chime, getAdhanPrefs, markFired, notify, voiceFor, type AdhanPrefs } from '@/lib/adhan';
import { useLive } from './live';
import { isNative, syncNative } from '@/lib/adhanNative';

type Banner = { prayer: PrayerKey; title: string; body: string; kind: 'remind' | 'adhan'; blocked?: boolean };

// watches the clock and sounds the reminder and the adhan while the app is open
export default function AdhanWatcher() {
  // its own clock: this sits in the root layout, outside AppShell's NowProvider,
  // where useNow() is always null and nothing would ever sound
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    loadPlace();
    loadPrefs();
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 1000);
    // a sleeping tab catches up the moment it is looked at again
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const live = useLive();
  const [prefs, setPrefs] = useState<AdhanPrefs>(() => getAdhanPrefs());
  const [banner, setBanner] = useState<Banner | null>(null);

  useEffect(() => {
    const sync = () => setPrefs(getAdhanPrefs());
    window.addEventListener('sohba-adhan', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('sohba-adhan', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // the phone's own alarms: handed over on open, on every change, and again
  // whenever the app comes back to the front, so the window never runs dry
  useEffect(() => {
    if (!isNative()) return;
    const hand = () => void syncNative(new Date(), getAdhanPrefs());
    hand();
    window.addEventListener('sohba-adhan', hand);
    const onShow = () => {
      if (document.visibilityState === 'visible') hand();
    };
    document.addEventListener('visibilitychange', onShow);
    // the city or the method can change without an event of its own: a slow
    // refresh while the app is open keeps the window right and never lets it run dry
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') hand();
    }, 30 * 60 * 1000);
    return () => {
      window.removeEventListener('sohba-adhan', hand);
      document.removeEventListener('visibilitychange', onShow);
      clearInterval(timer);
    };
  }, []);

  // also remembered here: with storage blocked, the late window must not repeat the adhan
  const sounded = useRef(new Set<string>());

  useEffect(() => {
    if (!now || !prefs.on) return;
    const fired = (dayKey: string, what: string) => sounded.current.has(`${dayKey} ${what}`) || alreadyFired(dayKey, what);
    for (const e of dueAdhanEvents(now, prefs.offset, fired)) {
      sounded.current.add(`${e.dayKey} ${e.what}`);
      const c = clock(e.at);
      const voice = voiceFor(e.key, prefs);
      markFired(e.dayKey, e.what);
      if (e.kind === 'remind') {
        const title = `أذان ${e.name} بعد ${prefs.offset} دقيقة`;
        const line = `${c.time} ${c.mer} · ${voice.name}`;
        setBanner({ prayer: e.key, title, body: `${line} · التنبيه جوه الصفحة`, kind: 'remind' });
        // on the phone the alarm already posted its own notification and chime
        if (isNative()) return;
        chime();
        void notify(title, `الميعاد ${c.time} ${c.mer}`).then((sent) => {
          if (sent) setBanner((b) => (b?.title === title ? { ...b, body: `${line} · وصلك إشعار` } : b));
        });
      } else {
        setBanner({ prayer: e.key, title: `أذان ${e.name}`, body: `${voice.name} · ${c.time} ${c.mer}`, kind: 'adhan' });
        // the phone's own service is already playing it: do not sound it twice
        if (isNative()) return;
        void notify(`أذان ${e.name}`, `${voice.name} · ${c.time} ${c.mer}`);
        live.playAdhan(voice.id);
      }
    }
  }, [now, prefs, live]);

  if (!banner) return null;
  const startAdhan = () => {
    live.playAdhan(voiceFor(banner.prayer, prefs).id);
    setBanner((b) => (b ? { ...b, blocked: false } : b));
  };
  return (
    <div className={`adhan-banner is-${banner.kind}`} dir="rtl" role="status">
      <div className="adhan-banner-text">
        <b>{banner.title}</b>
        <span>
          {banner.kind === 'adhan' && live.adhanLoading
            ? 'بيحمّل الأذان… ثانية واحدة'
            : banner.kind === 'adhan' && !live.adhanOn
              ? 'المتصفح منع الصوت من غير لمسة — دوس تشغيل'
              : banner.body}
        </span>
      </div>
      {banner.kind === 'remind' && (
        <button className="adhan-banner-btn" type="button" onClick={startAdhan}>اسمع الأذان</button>
      )}
      {banner.kind === 'adhan' && !live.adhanOn && !live.adhanLoading && (
        <button className="adhan-banner-btn" type="button" onClick={startAdhan}>شغّل الأذان</button>
      )}
      {banner.kind === 'adhan' && live.adhanOn && (
        <button className="adhan-banner-btn is-ghost" type="button" onClick={live.stopAdhan}>إيقاف</button>
      )}
      <button className="adhan-banner-x" type="button" aria-label="إغلاق التنبيه" onClick={() => setBanner(null)}>✕</button>
    </div>
  );
}
