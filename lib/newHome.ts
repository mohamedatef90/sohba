// the move to sohba.pxlmint.com: two quiet cards on Home. storage belongs to an
// origin, so what was saved on the old address is carried over by a backup file.
// read by the root layout too (the boot script): no hooks here
import { BASE_PATH } from '@/lib/config';

export const RESTORE_DISMISSED = 'sohba.restore.dismissed';
export const MOVED_LATER = 'sohba.moved.later';
export const WEEK = 7 * 24 * 60 * 60 * 1000;

/** written without the person having saved anything. the city question is the
    first thing a visitor answers, so its answer does not count either */
const NOT_DATA = ['sohba.place.declined', 'sohba.place.v1', 'sohba.theme.resolved', 'sohba.adhan.fired', 'sohba.mine.persist-asked', 'sohba.asked', RESTORE_DISMISSED, MOVED_LATER];

/** the new address, only if it is one: https and nothing else */
export function newAddress(value: string | undefined): string {
  try {
    const u = new URL(value ?? '');
    return u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

/** offered on the new address (the root build) */
export const OFFER_RESTORE = BASE_PATH === '';
/** set on the old address once the build names the new one */
export const MOVED_TO = BASE_PATH === '' ? '' : newAddress(process.env.NEXT_PUBLIC_MOVED_TO);

type Read = Pick<Storage, 'getItem' | 'key' | 'length'>;

export function restoreDue(s: Read): boolean {
  if (s.getItem(RESTORE_DISMISSED)) return false;
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k?.startsWith('sohba.') && !NOT_DATA.includes(k)) return false;
  }
  return true;
}

/** «later» lasts a week. a time from the future (a clock set back) does not hide it for good */
export function movedDue(s: Pick<Storage, 'getItem'>, now: number): boolean {
  const at = Number(s.getItem(MOVED_LATER));
  return !(at > 0 && now - at >= 0 && now - at < WEEK);
}

/** the same two answers before the first paint, so a card never pushes the page
    down after it is drawn. plain ES5, run inside the boot script */
export function noticeBoot(restore: boolean, moved: boolean): string {
  if (restore) {
    return `
  try {
    var has = typeof Capacitor !== 'undefined' || !!localStorage.getItem('${RESTORE_DISMISSED}'), skip = ${JSON.stringify(NOT_DATA)};
    for (var i = 0; !has && i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('sohba.') === 0 && skip.indexOf(k) < 0) has = true;
    }
    // the Android app has no old address to come from (Capacitor is there first)
    if (!has) b.setAttribute('data-restore', '');
  } catch (e) {}
`;
  }
  if (moved) {
    return `
  var later = Number(get('${MOVED_LATER}')), since = Date.now() - later;
  if (!(later > 0 && since >= 0 && since < ${WEEK})) b.setAttribute('data-moved', '');
`;
  }
  return '';
}
