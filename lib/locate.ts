'use client';
// where he is. the browser is asked on the web; inside the Android app the
// phone is asked directly (PhonePlugin.kt), because the WebView gives one vague
// error for "location is off", "no signal" and "refused"
import { useSyncExternalStore } from 'react';
import { isIOS, phone } from './phone';
import { getPlace, hasChosen, placeFromCoords, setPlace } from './place';

/** a refusal and a phone with location off are the two he can fix himself */
export type Miss = 'denied' | 'off' | 'none' | 'late' | 'unsupported';
/** why: what the phone's sources said, to read off a screenshot */
type Where = { busy: boolean; miss: Miss | null; why?: string };

export const MISS_TEXT: Record<Miss, string> = {
  denied: 'من غير إذن الموقع، هنحسب بمدينة تختارها. اسمح بالموقع من إعدادات التطبيق، أو اختار مدينتك من القايمة.',
  off: 'خدمة الموقع مقفولة على الموبايل. افتحها وارجع هنا، أو اختار مدينتك من القايمة.',
  none: 'الجهاز مش لاقي إشارة موقع دلوقتي. جرّب تاني بعد شوية، أو اختار مدينتك من القايمة.',
  late: 'الموقع اتأخر في الرد. جرّب تاني، أو اختار مدينتك من القايمة.',
  unsupported: 'مش قادرين نعرف الموقع من هنا. اختار مدينتك من القايمة.',
};

/** the same, where the iPhone's own screens are called something else */
const MISS_IOS: Partial<Record<Miss, string>> = {
  denied: 'من غير إذن الموقع، هنحسب بمدينة تختارها. افتح إعدادات التطبيق ودوس «الموقع»، أو اختار مدينتك من القايمة.',
  off: 'خدمات الموقع مقفولة على الآيفون كله. افتحها من الإعدادات ← الخصوصية والأمن ← خدمات الموقع، وارجع هنا. أو اختار مدينتك من القايمة.',
};
export const missText = (miss: Miss) => (isIOS() && MISS_IOS[miss]) || MISS_TEXT[miss];

const IDLE: Where = { busy: false, miss: null };
let now: Where = IDLE;
const listeners = new Set<() => void>();
const say = (next: Where) => {
  now = next;
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
/** one answer for every screen that shows it */
export const useLocating = () => useSyncExternalStore(subscribe, () => now, () => IDLE);

type Found = { lat: number; lon: number } | { miss: Miss; why?: string };

async function fromPhone(p: NonNullable<ReturnType<typeof phone>>): Promise<Found> {
  const r = await p.locate();
  return r.state === 'ok' ? { lat: r.lat, lon: r.lon } : { miss: r.state, why: r.why };
}

/** a device indoors answers late on the first try: one more go with a wider window */
function fromBrowser(triesLeft = 1): Promise<Found> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve({ miss: 'unsupported' });
  return new Promise((done) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => done({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => {
        console.warn('[place] geolocation failed', { code: err.code, message: err.message, triesLeft });
        if (err.code === err.PERMISSION_DENIED) done({ miss: 'denied' });
        else if (triesLeft > 0) void fromBrowser(triesLeft - 1).then(done);
        else done({ miss: err.code === err.POSITION_UNAVAILABLE ? 'none' : 'late' });
      },
      triesLeft > 0
        ? { timeout: 10000, maximumAge: 600000 }
        : { timeout: 25000, maximumAge: 0, enableHighAccuracy: true }
    );
  });
}

/** true once the place is his own; otherwise the reason is in useLocating() */
export async function locate(): Promise<boolean> {
  if (now.busy) return false;
  say({ busy: true, miss: null });
  const from = getPlace();
  const p = phone();
  const found = await (p ? fromPhone(p) : fromBrowser()).catch((e): Found => ({ miss: 'none', why: String(e?.message ?? e) }));
  // he picked a city while we were looking: his choice stands
  if (getPlace() !== from) {
    say(IDLE);
    return false;
  }
  if ('miss' in found) {
    say({ busy: false, ...found });
    return false;
  }
  setPlace(placeFromCoords(found.lat, found.lon));
  say(IDLE);
  return true;
}

/** the phone screen that fixes it; the place is asked for again on the way back */
export function fixLocation(miss: Miss) {
  const p = phone();
  if (!p) return;
  const onBack = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', onBack);
    void locate();
  };
  document.addEventListener('visibilitychange', onBack);
  void p.openSettings({ which: miss === 'off' ? 'location' : 'app' }).catch(() => document.removeEventListener('visibilitychange', onBack));
}

export const FIRST_ASK = 'sohba.asked';

/** the app's first open: notifications and location, asked by Android itself, once */
export async function askOnFirstOpen() {
  const p = phone();
  if (!p) return;
  try {
    if (localStorage.getItem(FIRST_ASK)) return;
    // before the answer: closed on the question, the app does not nag every time
    localStorage.setItem(FIRST_ASK, '1');
  } catch {
    return; // nothing to remember the answer in: the buttons still ask
  }
  const r = await p.askPermissions().catch(() => null);
  if (!r) return;
  // the adhan is armed again and its screen reads the new answer
  window.dispatchEvent(new Event('sohba-adhan'));
  // a city picked earlier stays, unless he has just said yes to his location
  if (r.location && (r.locationAsked || !hasChosen())) await locate();
}
