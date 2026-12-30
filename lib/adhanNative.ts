'use client';
import { registerPlugin } from '@capacitor/core';
import { instantOf, placeDay, slotsFor } from '@/lib/prayer';
import { voiceFor, type AdhanPrefs } from '@/lib/adhan';

/** one alarm the phone should ring, as an absolute instant */
export type NativeEvent = {
  at: number;
  kind: 'adhan' | 'remind';
  prayer: string;
  voice: string;
  voiceName: string;
  minutes: number;
};

export type NativeStatus = {
  notifications: boolean;
  exactAlarms: boolean;
  batteryOptimised: boolean;
  scheduled: number;
  sdk: number;
  brand: string;
  model: string;
};

type SohbaAdhan = {
  status(): Promise<NativeStatus>;
  schedule(o: { events: NativeEvent[] }): Promise<{ armed: number; exactAlarms: boolean }>;
  cancelAll(): Promise<void>;
  requestNotifications(): Promise<{ granted: boolean }>;
  openSettings(o: { which: string }): Promise<void>;
  test(o: { seconds: number; voice: string; voiceName: string; prayer?: string }): Promise<{ armed: number; at: number }>;
  stop(): Promise<void>;
};

let cached: SohbaAdhan | null = null;

/** true only inside the Android app, where the native side exists */
export function isNative() {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function native(): SohbaAdhan | null {
  if (!isNative()) return null;
  cached = cached ?? registerPlugin<SohbaAdhan>('SohbaAdhan');
  return cached;
}

/**
 * The next `days` days of adhans and reminders, as absolute instants.
 *
 * Absolute on purpose: the device's own timezone and any clock change leave
 * these alone, so a stored alarm is still the right moment after a reboot.
 */
export function buildEvents(now: Date, prefs: AdhanPrefs, days = 10): NativeEvent[] {
  const t = now.getTime();
  const out: NativeEvent[] = [];
  for (let i = 0; i <= days; i += 1) {
    const day = placeDay(now, i);
    if (!day) continue;
    for (const s of slotsFor(day)) {
      const at = instantOf(day, s.at);
      if (at <= t) continue;
      const v = voiceFor(s.key, prefs);
      out.push({ at, kind: 'adhan', prayer: s.key, voice: v.id, voiceName: v.name, minutes: prefs.offset });
      if (prefs.offset > 0) {
        const r = at - prefs.offset * 60000;
        if (r > t) out.push({ at: r, kind: 'remind', prayer: s.key, voice: v.id, voiceName: v.name, minutes: prefs.offset });
      }
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 200);
}

/** hands the phone its alarms, or clears them when the adhan is off */
export async function syncNative(now: Date, prefs: AdhanPrefs) {
  const p = native();
  if (!p) return null;
  try {
    if (!prefs.on) {
      await p.cancelAll();
      return { armed: 0, exactAlarms: true };
    }
    return await p.schedule({ events: buildEvents(now, prefs) });
  } catch {
    return null;
  }
}
