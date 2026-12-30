'use client';
import { useEffect, useState } from 'react';
import { isNative, native, type NativeStatus } from '@/lib/adhanNative';
import { getAdhanPrefs, voiceFor } from '@/lib/adhan';

type Step = { title: string; body: string; which?: string; label?: string };

/** what each brand hides behind its own settings app, in its own words */
function brandSteps(brand: string): Step[] {
  const b = brand.toLowerCase();
  if (/xiaomi|redmi|poco/.test(b)) {
    return [
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'البطارية', body: 'الإعدادات ← التطبيقات ← صُحبة ← البطارية ← بدون قيود', which: 'appInfo', label: 'افتح شاشة التطبيق' },
      { title: 'اقفل التطبيق', body: 'افتح شاشة التطبيقات الأخيرة، واسحب صُحبة لتحت واقفله. من غير القفل ده النظام بيرجّعه ورا.' },
    ];
  }
  if (/oppo|realme|oneplus/.test(b)) {
    return [
      { title: 'توفير البطارية', body: 'الإعدادات ← البطارية ← توفير طاقة التطبيقات ← صُحبة ← مش محسّن', which: 'batteryList', label: 'افتح الشاشة' },
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'اقفل التطبيق', body: 'من شاشة المهام: اسحب صُحبة لتحت واقفله.' },
    ];
  }
  if (/vivo|iqoo/.test(b)) {
    return [
      { title: 'استهلاك الطاقة', body: 'الإعدادات ← البطارية ← استهلاك الطاقة في الخلفية ← صُحبة ← اسمح بيه' },
      { title: 'التشغيل التلقائي', body: 'الإعدادات ← التطبيقات ← صُحبة ← التشغيل التلقائي ← اسمح', which: 'autostart', label: 'افتح الشاشة' },
      { title: 'اقفل التطبيق', body: 'من شاشة المهام: اسحب صُحبة لتحت واقفله.' },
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
        <span aria-hidden="true" style={{ marginInlineEnd: 6 }}>{ok ? '✓' : '✗'}</span>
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

export default function AdhanSetupClient() {
  const [status, setStatus] = useState<NativeStatus | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const here = isNative();

  const read = () => {
    const p = native();
    if (!p) return;
    void p.status().then(setStatus).catch(() => setStatus(null));
  };

  useEffect(() => {
    read();
    const onShow = () => {
      if (document.visibilityState === 'visible') read();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  if (!here) {
    return (
      <section className="adhan-card" aria-label="الأذان على الموبايل">
        <div className="adhan-head">
          <div>
            <h2>الأذان على الموبايل</h2>
            <p>الشاشة دي بتخص تطبيق أندرويد. في المتصفح مفيش منبهات، والأذان بيرن والتطبيق مفتوح بس.</p>
          </div>
        </div>
      </section>
    );
  }

  const p = native();
  const brand = status?.brand ?? '';
  const open = (which: string) => () => void p?.openSettings({ which }).then(read).catch(() => setNote('الشاشة دي مش موجودة على الموبايل ده.'));

  const test = () => {
    const prefs = getAdhanPrefs();
    const v = voiceFor('dhuhr', prefs);
    setBusy(true);
    void p
      ?.test({ seconds: 30, voice: v.id, voiceName: v.name, prayer: 'dhuhr' })
      .then((r) => setNote(r.armed ? 'المنبه اتظبط. اقفل الشاشة واستنى نص دقيقة.' : 'أندرويد رفض المنبه الدقيق. افتح «المنبهات الدقيقة» فوق.'))
      .catch(() => setNote('المنبه مش اتظبط. جرّب تفتح «المنبهات الدقيقة» فوق الأول.'))
      .finally(() => setBusy(false));
  };

  return (
    <section className="adhan-card" aria-label="الأذان على الموبايل">
      <div className="adhan-head">
        <div>
          <h2>الأذان والتطبيق مقفول</h2>
          <p>
            {status?.scheduled
              ? `${status.scheduled} منبه محجوز على الموبايل، لآخر ١٠ أيام جاية.`
              : 'مفيش منبهات محجوزة دلوقتي. فعّل الأذان من شاشة المواقيت.'}
          </p>
        </div>
      </div>

      {row(Boolean(status?.notifications), 'الإشعارات', 'من غيرها مفيش أذان ومفيش تنبيه.', {
        label: status?.notifications ? 'الإعدادات' : 'اسمح',
        onClick: () => {
          if (!status?.notifications) {
            void p?.requestNotifications().then(() => read()).catch(() => open('notifications')());
          } else open('notifications')();
        },
      })}

      {row(Boolean(status?.exactAlarms), 'المنبهات الدقيقة', 'من غيرها أندرويد بيأخر المنبه لحد ساعة.', {
        label: 'افتح',
        onClick: open('exact'),
      })}

      {row(!status?.batteryOptimised, 'البطارية', 'لما تبقى «بدون قيود» النظام مش بيقفل التطبيق في الخلفية.', {
        label: 'افتح',
        onClick: open('battery'),
      })}

      <div className="adhan-block">
        <span className="adhan-label">خطوات {brand ? brand : 'الموبايل'} نفسه</span>
        {brandSteps(brand).map((s) => (
          <div key={s.title} style={{ marginTop: 10 }}>
            <b>{s.title}</b>
            <p className="adhan-note">{s.body}</p>
            {s.which && (
              <button className="adhan-btn is-small" type="button" onClick={open(s.which)}>
                {s.label ?? 'افتح الشاشة'}
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="adhan-block">
        <span className="adhan-label">جرّب دلوقتي</span>
        <p className="adhan-note">منبه حقيقي بعد نص دقيقة، بنفس الطريقة اللي بيشتغل بيها الأذان.</p>
        <button className="adhan-btn is-primary" type="button" onClick={test} disabled={busy}>
          {busy ? 'بيتظبط…' : 'جرّب الأذان بعد ٣٠ ثانية'}
        </button>
      </div>

      {note && <div className="adhan-foot"><span className="adhan-note">{note}</span></div>}
    </section>
  );
}
