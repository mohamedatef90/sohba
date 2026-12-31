'use client';
// the adhkar recordings are 117 MB, two thirds of the app: the Android build
// leaves them out (scripts/android-sync.mjs) and plays them from the site. each
// one is kept on the phone the first time it is played, and works offline after
import { BASE_PATH } from '@/lib/config';
import { isNative } from '@/lib/phone';

const SITE = 'https://sohba.pxlmint.com';
const KEPT = 'sohba-dhikr-audio-v1';

/** `path` is the data's own: audio/adhkar/1-1.mp3 */
export async function dhikrSrc(path: string): Promise<string> {
  if (!isNative()) return `${BASE_PATH}/${path}`;
  const url = `${SITE}/${path}`;
  try {
    const cache = await caches.open(KEPT);
    const hit = await cache.match(url);
    if (hit) return URL.createObjectURL(await hit.blob());
    // it starts from the network now; the copy is for next time
    void cache.add(url).catch(() => {});
  } catch {
    /* no cache storage: the network still plays it */
  }
  return url;
}
