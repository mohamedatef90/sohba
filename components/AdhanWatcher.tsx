'use client';
import { useEffect, useRef, useState } from 'react';
import { clock, dueAdhanEvents, prayerName, type PrayerKey } from '@/lib/prayer';
import { loadPlace, subscribe as onPlace } from '@/lib/place';
import { loadPrefs, subscribe as onPrefs } from '@/lib/prefs';
import { answerBack } from '@/lib/back';
import { isIOS, isNative } from '@/lib/phone';
import { alreadyFired, chime, minutesText, getAdhanPrefs, markFired, notify, voiceFor, type AdhanPrefs } from '@/lib/adhan';
import { useLive } from './live';
import { askOnFirstOpen } from '@/lib/locate';
import { native, phoneRings, syncNative, syncWidget } from '@/lib/adhanNative';

type Banner = { prayer: PrayerKey; title: string; body: string; kind: 'remind' | 'adhan'; phone: boolean };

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

  // the phone's own alarms: handed over on open, whenever the app comes back to
  // the front, and the moment the voice, the city or the method changes
  useEffect(() => {
    if (!isNative()) return;
    const hand = () => {
      void syncNative(new Date(), getAdhanPrefs());
      void syncWidget(new Date());
    };
    const onShow = () => {
      if (document.visibilityState === 'visible') hand();
    };
    hand();
    void askOnFirstOpen();
    window.addEventListener('sohba-adhan', hand);
    document.addEventListener('visibilitychange', onShow);
    const off = [onPlace(hand), onPrefs(hand)];
    return () => {
      window.removeEventListener('sohba-adhan', hand);
      document.removeEventListener('visibilitychange', onShow);
      off.forEach((fn) => fn());
    };
  }, []);

  // the iPhone plays the whole adhan when its notification is tapped, at any
  // moment: the banner follows it, because the stop button is there
  useEffect(() => {
    if (!isIOS()) return;
    const on = native()?.addListener('adhan', (e) => {
      if (e.playing) setBanner({ prayer: e.prayer as PrayerKey, title: `أذان ${prayerName(e.prayer as PrayerKey)}`, body: e.voiceName, kind: 'adhan', phone: true });
      else setBanner((b) => (b?.kind === 'adhan' && b.phone ? null : b));
    });
    return () => { void on?.then((h) => h.remove()); };
  }, []);

  // MainActivity asks this before the back button does anything
  useEffect(() => {
    if (!isNative()) return;
    const w = window as unknown as { sohbaBack?: () => string };
    w.sohbaBack = () => answerBack(window.location.pathname);
    return () => { delete w.sohbaBack; };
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
        const title = `أذان ${e.name} بعد ${minutesText(prefs.offset)}`;
        const line = `${c.time} ${c.mer} · ${voice.name}`;
        setBanner({ prayer: e.key, title, body: phoneRings() ? line : `${line} · التنبيه جوه الصفحة`, kind: 'remind', phone: phoneRings() });
        // the phone's alarm already posted its own notification
        if (phoneRings()) continue;
        chime();
        void notify(title, `الميعاد ${c.time} ${c.mer}`).then((sent) => {
          if (sent) setBanner((b) => (b?.title === title ? { ...b, body: `${line} · وصلك إشعار` } : b));
        });
      } else {
        setBanner({ prayer: e.key, title: `أذان ${e.name}`, body: `${voice.name} · ${c.time} ${c.mer}`, kind: 'adhan', phone: phoneRings() });
        // the phone's own service is already playing it: do not sound it twice
        if (phoneRings()) continue;
        void notify(`أذان ${e.name}`, `${voice.name} · ${c.time} ${c.mer}`);
        live.playAdhan(voice.id);
      }
    }
  }, [now, prefs, live]);

  if (!banner) return null;
  const startAdhan = () => {
    live.playAdhan(voiceFor(banner.prayer, prefs).id);
  };
  return (
    <div className={`adhan-banner is-${banner.kind}`} dir="rtl" role="status">
      <div className="adhan-banner-text">
        <b>{banner.title}</b>
        <span>
          {!banner.phone && banner.kind === 'adhan' && live.adhanLoading
            ? 'بيحمّل الأذان… ثانية واحدة'
            : !banner.phone && banner.kind === 'adhan' && !live.adhanOn
              ? 'المتصفح منع الصوت من غير لمسة — دوس تشغيل'
              : banner.body}
        </span>
      </div>
      {banner.kind === 'remind' && (
        <button className="adhan-banner-btn" type="button" onClick={startAdhan}>اسمع الأذان</button>
      )}
      {banner.kind === 'adhan' && banner.phone && (
        <button className="adhan-banner-btn is-ghost" type="button" onClick={() => { void native()?.stop(); setBanner(null); }}>إيقاف</button>
      )}
      {banner.kind === 'adhan' && !banner.phone && !live.adhanOn && !live.adhanLoading && (
        <button className="adhan-banner-btn" type="button" onClick={startAdhan}>شغّل الأذان</button>
      )}
      {banner.kind === 'adhan' && !banner.phone && live.adhanOn && (
        <button className="adhan-banner-btn is-ghost" type="button" onClick={live.stopAdhan}>إيقاف</button>
      )}
      <button className="adhan-banner-x" type="button" aria-label="إغلاق التنبيه" onClick={() => setBanner(null)}>✕</button>
    </div>
  );
}
