'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { native, syncNative, type NativeStatus } from '@/lib/adhanNative';
import { getAdhanPrefs, setAdhanPrefs, voiceFor } from '@/lib/adhan';
import { useIOS, useNative } from '@/lib/phone';
import { usePlace } from '@/lib/place';
import NavBar from './NavBar';
import Screen from './Screen';

type Step = { title: string; body: string; which?: string; label?: string };

/** what each brand hides behind its own settings app, in its own words */
function brandSteps(brand: string): Step[] {
  const b = brand.toLowerCase();
  if (/xiaomi|redmi|poco/.test(b)) {
    return [
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'البطارية', body: 'الإعدادات ← التطبيقات ← صُحبة ← البطارية ← بدون قيود', which: 'appInfo', label: 'افتح شاشة التطبيق' },
      { title: 'ثبّت التطبيق في المهام الأخيرة', body: 'افتح شاشة التطبيقات الأخيرة، واسحب صُحبة لتحت واضغط على علامة القفل. كده النظام مش هيقفله مع باقي التطبيقات.' },
    ];
  }
  if (/oppo|realme|oneplus/.test(b)) {
    return [
      { title: 'توفير البطارية', body: 'الإعدادات ← البطارية ← توفير طاقة التطبيقات ← صُحبة ← مش محسّن', which: 'batteryList', label: 'افتح الشاشة' },
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'ثبّت التطبيق في المهام الأخيرة', body: 'من شاشة المهام: اسحب صُحبة لتحت واضغط على علامة القفل.' },
    ];
  }
  if (/vivo|iqoo/.test(b)) {
    return [
      { title: 'استهلاك الطاقة', body: 'الإعدادات ← البطارية ← استهلاك الطاقة في الخلفية ← صُحبة ← اسمح بيه' },
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'ثبّت التطبيق في المهام الأخيرة', body: 'من شاشة المهام: اسحب صُحبة لتحت واضغط على علامة القفل.' },
    ];
  }
  if (/samsung/.test(b)) {
    return [
      { title: 'البطارية', body: 'الإعدادات ← البطارية ← حدود استخدام الخلفية ← صُحبة ← بدون قيود', which: 'batteryList', label: 'افتح الشاشة' },
      { title: 'التطبيقات النايمة', body: 'الإعدادات ← البطارية ← التطبيقات النايمة ← شيل صُحبة من القايمة' },
    ];
  }
  if (/infinix|tecno|itel|transsion/.test(b)) {
    return [
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي والشغل في الخلفية ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'توفير الطاقة', body: 'الإعدادات ← البطارية ← توفير الطاقة ← شيل صُحبة من القايمة' },
    ];
  }
  return [
    { title: 'مفيش خطوات زيادة', body: 'أندرويد القياسي مش محتاج غير الإشعارات والمنبهات الدقيقة اللي فوق. مفيش تشغيل تلقائي ولا قيود بطارية خاصة.' },
  ];
}

const row = (ok: boolean, title: string, body: string, action?: { label: string; onClick: () => void }) => (
  <div className="adhan-block" key={title}>
    <div className="adhan-block-head">
      <span className="adhan-label">
        <span className={`adhan-check${ok ? ' is-ok' : ''}`} role="img" aria-label={ok ? 'تمام' : 'محتاج يتظبط'}>{ok ? '✓' : '!'}</span>
        {title}
      </span>
      {action && (
        <button className="adhan-btn is-small" type="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
    <p className="adhan-note">{body}</p>
  </div>
);

const TITLE = 'الأذان والتطبيق مقفول';
const UP = { label: 'الإعدادات', href: '/settings' };

/** in a browser there is nothing to set up: say what is true there, and where to go */
function Web() {
  return (
    <section className="adhan-card" aria-label={TITLE}>
      <p className="adhan-note">الخطوات دي لتطبيق أندرويد، اللي بيرن فيه الأذان والتطبيق مقفول. في المتصفح الأذان بيرن وصُحبة مفتوحة بس، وتفعيله من المواقيت.</p>
      <div className="my-row"><Link className="adhan-btn" href="/times/">روح للمواقيت</Link></div>
    </section>
  );
}

/** what only the person can change on an iPhone */
const IOS_STEPS: Step[] = [
  { title: 'افتح صُحبة كل كام يوم', body: 'الآيفون بيحفظ مواعيد من ٩ لـ١٢ يوم بس. كل ما تفتح التطبيق بتتجدد، وقبل ما تخلص بيوم بيجيلك تنبيه.' },
  { title: 'الأذان كامل', body: 'صوت الإشعار على الآيفون آخره نص دقيقة. دوس على الإشعار علشان تسمع الأذان كامل.' },
  { title: 'الوضع الصامت والتركيز', body: 'لو الآيفون صامت، الإشعار بيظهر من غير صوت. ولو بتستخدم «التركيز»، ضيف صُحبة للتطبيقات المسموح بيها: الإعدادات ← التركيز.' },
];

function Phone() {
  const { tz } = usePlace();
  const [status, setStatus] = useState<NativeStatus | null>(null);
  const [on, setOn] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const p = native();
  const ios = useIOS();

  // arm first, then ask: he may be back from granting the very permission
  const read = () => {
    const prefs = getAdhanPrefs();
    setOn(prefs.on);
    void syncNative(new Date(), prefs).then(() => p?.status()).then((s) => setStatus(s ?? null)).catch(() => setStatus(null));
  };

  useEffect(() => {
    read();
    const onShow = () => {
      if (document.visibilityState === 'visible') read();
    };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('sohba-adhan', read);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('sohba-adhan', read);
    };
  }, []);

  const open = (which: string) => () => void p?.openSettings({ which }).catch(() => setNote('الشاشة دي مش موجودة على الموبايل ده.'));

  const test = () => {
    const v = voiceFor('dhuhr', getAdhanPrefs());
    setBusy(true);
    void p
      ?.test({ seconds: 30, voice: v.id, voiceName: v.name, prayer: 'dhuhr' })
      .then((r) => setNote(r.armed ? 'الأذان اتظبط. اقفل الشاشة واستنى نص دقيقة.' : ios ? 'اسمح بالإشعارات الأول، وبعدين جرّب تاني.' : 'أندرويد رفض المنبه الدقيق. افتح «المنبهات الدقيقة» الأول.'))
      .catch(() => setNote('الأذان ما اتظبطش. جرّب تاني.'))
      .finally(() => setBusy(false));
  };

  if (!status) return <section className="adhan-card" aria-label={TITLE}><p className="adhan-note" role="status">بنشوف إعدادات الموبايل…</p></section>;

  const until = status.until ? new Intl.DateTimeFormat('ar-EG', { timeZone: tz, day: 'numeric', month: 'long', year: 'numeric' }).format(status.until) : '';
  const ready = on && status.armed > 0 && status.notifications && status.sound !== false;

  return (
    <section className="adhan-card" aria-label={TITLE}>
      <div className="adhan-head">
        <div>
          <h2>{!on ? 'الأذان مقفول' : ready ? 'الأذان جاهز' : 'فاضل خطوة'}</h2>
          <p role="status">
            {!on
              ? 'فعّله الأول، وبعدين ظبط اللي تحت.'
              : status.armed > 0
                ? `المواعيد محفوظة على الموبايل لحد ${until}، وبتتجدد كل ما تفتح التطبيق.`
                : ios ? 'مفيش ولا أذان محجوز. اسمح بالإشعارات.' : 'مفيش ولا أذان محجوز. اسمح بالمنبهات الدقيقة.'}
          </p>
        </div>
        {on ? null : <button className="adhan-btn is-primary" type="button" onClick={() => setAdhanPrefs({ on: true })}>فعّل الأذان</button>}
      </div>

      {row(status.notifications && status.sound !== false, 'الإشعارات', !ios ? 'منها بتوقف الأذان، ومنها بيجيلك التنبيه اللي قبله.' : status.sound === false && status.notifications ? 'الإشعارات مسموحة بس صوتها مقفول، فالأذان مش هيتسمع. افتح «الأصوات» من إعدادات الإشعارات.' : 'الأذان على الآيفون بييجي كإشعار بصوت المؤذن، ومن غيرها مش هيرن.', {
        label: status.notifications ? 'الإعدادات' : 'اسمح',
        // refused twice, Android stops asking and answers no by itself: its own screen is the only way
        onClick: status.notifications
          ? open('notifications')
          : () => void p?.requestNotifications().then((r) => { if (r.granted) read(); else open('notifications')(); }).catch(open('notifications')),
      })}

      {!ios && row(status.exactAlarms, 'المنبهات الدقيقة', 'من غيرها الأذان مش هيرن والتطبيق مقفول.', status.exactAlarms ? undefined : { label: 'اسمح', onClick: open('exact') })}

      {!ios && row(!status.batteryOptimised, 'البطارية', 'مش شرط، بس «بدون قيود» بتساعد على الموبايلات اللي بتقفل التطبيقات.', { label: 'افتح', onClick: open('batteryList') })}

      <div className="adhan-block">
        <span className="adhan-label">{ios ? 'على الآيفون' : `خطوات ${status.brand || 'الموبايل'} نفسه`}</span>
        {(ios ? IOS_STEPS : brandSteps(status.brand)).map((s) => (
          <div key={s.title} className="adhan-step">
            <b>{s.title}</b>
            <p className="adhan-note">{s.body}</p>
            {s.which && (
              <button className="adhan-btn is-small" type="button" onClick={open(s.which)}>{s.label ?? 'افتح الشاشة'}</button>
            )}
          </div>
        ))}
      </div>

      <div className="adhan-block">
        <span className="adhan-label">جرّب دلوقتي</span>
        <p className="adhan-note">أذان حقيقي بعد نص دقيقة، بنفس الطريقة اللي بيرن بيها وقت الصلاة.</p>
        <button className="adhan-btn is-primary" type="button" onClick={test} disabled={busy}>
          {busy ? 'بيتظبط…' : 'جرّب الأذان بعد ٣٠ ثانية'}
        </button>
        {note && <p className="adhan-note" role="status">{note}</p>}
      </div>
    </section>
  );
}

export default function AdhanSetupClient() {
  const body = useNative() ? <Phone /> : <Web />;
  return (
    <Screen
      desktop={<><header className="desk-b-head"><div className="desk-b-head-text"><h1>{TITLE}</h1><p>إعدادات الموبايل</p></div></header>{body}</>}
      mobile={<><NavBar back up={UP} title={TITLE} barTitle="الأذان" sub="إعدادات الموبايل" />{body}</>}
    />
  );
}
