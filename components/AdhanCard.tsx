'use client';
import { useEffect, useState } from 'react';
import { ADHAN_CHOICES, ADHAN_LIMIT, DEFAULT_PREFS, getAdhanPrefs, minutesText, primeChime, setAdhanPrefs, voiceById, type AdhanPrefs } from '@/lib/adhan';
import { useLive } from './live';
import { native } from '@/lib/adhanNative';
import { isIOS, useNative } from '@/lib/phone';
import Link from 'next/link';

const OFFSETS = [0, 5, 10, 15];

// where the adhan is set up: which muezzin, how long before, and a way to hear it
export default function AdhanCard({ variant }: { variant: 'desk' | 'mob' }) {
  const live = useLive();
  // the first render is the prerendered one: it cannot know the saved prefs or
  // the browser's notification permission, so both arrive after mount. reading
  // them here instead is what threw React #418 on /times/ at every width.
  const [prefs, setPrefs] = useState<AdhanPrefs>(DEFAULT_PREFS);
  const [note, setNote] = useState('');
  const [permission, setPermission] = useState<string>('none');
  // inside the Android app the adhan really does ring with the app closed
  const nativeApp = useNative();

  useEffect(() => {
    setPrefs(getAdhanPrefs());
    setPermission(typeof Notification === 'undefined' ? 'none' : Notification.permission);
    const sync = () => setPrefs(getAdhanPrefs());
    window.addEventListener('sohba-adhan', sync);
    return () => window.removeEventListener('sohba-adhan', sync);
  }, []);

  const enable = () => {
    // this tap is what lets the browser start a sound later, at prayer time
    live.unlockAdhan();
    primeChime();
    setPrefs(setAdhanPrefs({ on: true }));
    if (nativeApp) {
      // the phone asks for its own notification permission, not the browser's
      setNote('الأذان اتفعّل، وهيرن حتى والتطبيق مقفول.');
      void native()?.requestNotifications()
        .then((r) => { if (!r.granted) setNote(isIOS() ? 'من غير إذن الإشعارات الأذان مش هيرن والتطبيق مقفول. اسمح بيها من «إعدادات الموبايل».' : 'الأذان هيرن، بس من غير إذن الإشعارات مش هتلاقي زرار الإيقاف. اسمح بيها من «إعدادات الموبايل».'); })
        .catch(() => undefined);
      return;
    }
    setNote('الصوت اتفتح على الجهاز ده. سيب الصفحة مفتوحة لحد ميعاد الصلاة.');
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission().then(setPermission);
    }
  };

  return (
    <section className={`adhan-card is-${variant}`} aria-label="الأذان">
      <div className="adhan-head">
        <div>
          <h2>الأذان</h2>
          <p>{prefs.on ? `بيشتغل على ${voiceById(prefs.voice).name}، وفي الفجر ${voiceById(prefs.fajr).name}` : 'مقفول — مفيش صوت هيطلع'}</p>
        </div>
        {prefs.on ? (
          <button
            className="adhan-switch is-on"
            type="button"
            aria-pressed
            onClick={() => {
              setPrefs(setAdhanPrefs({ on: false }));
              live.stopAdhan();
              setNote('الأذان مقفول. تقدر ترجّعه في أي وقت.');
            }}
          >
            <i aria-hidden="true" />مفتوح
          </button>
        ) : (
          <button className="adhan-btn is-primary" type="button" onClick={enable}>فعّل الأذان</button>
        )}
      </div>

      {ADHAN_CHOICES.map(({ key, label, voices }) => {
        const sounding = live.adhanOn && voices.some((v) => v.id === live.adhanVoice);
        const busy = sounding && live.adhanLoading;
        return (
          <div key={key} className="adhan-block">
            <div className="adhan-block-head">
              <span className="adhan-label">{label}</span>
              <button
                className={`adhan-btn is-small${busy ? ' is-busy' : ''}`}
                type="button"
                onClick={() => {
                  if (sounding) return live.stopAdhan();
                  primeChime();
                  live.playAdhan(prefs[key]);
                }}
                disabled={busy}
                aria-busy={busy}
                aria-label={sounding ? undefined : `جرّب الصوت: ${label}`}
              >
                {busy ? 'بيحمّل…' : sounding ? 'إيقاف الصوت' : 'جرّب الصوت'}
              </button>
            </div>
            {variant === 'mob' ? (
              // one line each on a phone: six rows of names would bury the card
              <select className="set-select" value={prefs[key]} aria-label={`مؤذن ${label}`} onChange={(e) => setPrefs(setAdhanPrefs({ [key]: e.target.value }))}>
                {voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            ) : (
              <div className="adhan-voices">
                {voices.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`adhan-voice${prefs[key] === v.id ? ' is-on' : ''}`}
                    aria-pressed={prefs[key] === v.id}
                    onClick={() => setPrefs(setAdhanPrefs({ [key]: v.id }))}
                  >
                    <b>{v.name}</b>
                    <span>{v.note}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className="adhan-block">
        <span className="adhan-label">تنبيه قبل الأذان</span>
        <div className="adhan-chips" role="group" aria-label="تنبيه قبل الأذان">
          {OFFSETS.map((m) => (
            <button
              key={m}
              type="button"
              className={`adhan-chip${prefs.offset === m ? ' is-on' : ''}`}
              aria-pressed={prefs.offset === m}
              onClick={() => setPrefs(setAdhanPrefs({ offset: m }))}
            >
              {m === 0 ? 'بدون' : minutesText(m)}
            </button>
          ))}
        </div>
      </div>

      <div className="adhan-foot">
        <span className="adhan-note">
          {nativeApp ? (
            note || 'المواعيد محفوظة على الموبايل نفسه، فالأذان بيرن والتطبيق مقفول ومن غير نت.'
          ) : (
            <>
              {note ||
                (permission === 'granted'
                  ? 'إشعارات المتصفح مسموحة — هيوصلك إشعار برضه طول ما التطبيق مفتوح.'
                  : permission === 'denied'
                    ? 'إشعارات المتصفح مرفوضة — التنبيه هيظهر جوه الصفحة بس.'
                    : 'التنبيه هيظهر جوه الصفحة. إشعارات المتصفح بتتطلب لما تفعّل.')}
              <br />
              {ADHAN_LIMIT}
            </>
          )}
        </span>
        {nativeApp && (
          <Link className="adhan-btn is-small" href="/adhan/">
            إعدادات الموبايل
          </Link>
        )}
      </div>
    </section>
  );
}
