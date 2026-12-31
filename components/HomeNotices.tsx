'use client';
// the move to the new address: see lib/newHome.ts. a card is in the page from
// the start and the body's attribute shows it, so nothing jumps
import { useLayoutEffect, useState } from 'react';
import Link from 'next/link';
import { MOVED_LATER, MOVED_TO, OFFER_RESTORE, RESTORE_DISMISSED, movedDue, restoreDue } from '@/lib/newHome';
import { isNative } from '@/lib/phone';
import { usePlace } from '@/lib/place';
import { exportNow } from './mine/Backup';
import { Alert } from './mine/common';

const put = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* no storage: hidden until the next visit */
  }
};

function useShown(attr: string, due: (s: Storage) => boolean) {
  useLayoutEffect(() => {
    try {
      document.body.toggleAttribute(attr, due(localStorage));
    } catch {
      /* storage blocked: what the boot script left stands */
    }
  });
}

/** the new address, on an empty first visit */
function Restore() {
  useShown('data-restore', (s) => !isNative() && restoreDue(s));
  return (
    <div className="set-card my-glass home-note is-restore">
      <Link className="home-note-line" href="/settings#backup">كنت بتستخدم صُحبة على العنوان القديم؟ رجّع نسختك الاحتياطية</Link>
      <button type="button" className="rd-btn" onClick={() => { put(RESTORE_DISMISSED, '1'); document.body.removeAttribute('data-restore'); }}>إخفاء</button>
    </div>
  );
}

/** the old address: take a copy, then go */
function Moved() {
  const { tz } = usePlace();
  const [error, setError] = useState('');
  const [said, setSaid] = useState('');
  useShown('data-moved', (s) => movedDue(s, Date.now()));
  const save = () => void exportNow(tz).then((r) => {
    setError(r.ok ? '' : r.error);
    setSaid(r.ok ? 'النسخة اتعملت. اتأكد إن الملف اتحفظ، وبعدين استوردها هناك.' : '');
  });
  return (
    <div className="set-card my-glass home-note is-moved">
      <p><b>صُحبة انتقلت لعنوان جديد</b></p>
      <p>بياناتك مش هتتنقل لوحدها: صدّر نسخة من هنا واستوردها هناك.</p>
      <div className="my-row">
        <button type="button" className="rd-btn is-primary" onClick={save}>احفظ نسخة احتياطية</button>
        <a className="rd-btn" href={MOVED_TO}>افتح العنوان الجديد</a>
        <button type="button" className="rd-btn" onClick={() => { put(MOVED_LATER, String(Date.now())); document.body.removeAttribute('data-moved'); }}>بعدين</button>
      </div>
      {said ? <p role="status">{said}</p> : null}
      <Alert text={error} />
    </div>
  );
}

export default function HomeNotices() {
  if (OFFER_RESTORE) return <Restore />;
  return MOVED_TO ? <Moved /> : null;
}
