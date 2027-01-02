'use client';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { dateKey, instantOf, slotsFor, getDay } from '@/lib/prayer';
import { placeDate } from '@/lib/time';
import { getPlace } from '@/lib/place';
import { getMethodId } from '@/lib/prefs';
import { getAdhanPrefs, voiceById, type AdhanPrefs } from '@/lib/adhan';
import { isIOS, isNative } from '@/lib/phone';

/** what the phone keeps: the times are worked out here only, never natively */
export type AdhanPlan = {
  /** [instant in ms, prayer], in order */
  adhans: [number, string][];
  /** minutes before each adhan for the reminder; 0 = none */
  offset: number;
  voice: string;
  voiceName: string;
  fajr: string;
  fajrName: string;
};

export type NativeStatus = {
  notifications: boolean;
  /** iPhone: the notification may make a sound */
  sound?: boolean;
  exactAlarms: boolean;
  batteryOptimised: boolean;
  /** alarms the system is holding now */
  armed: number;
  /** the last adhan the phone knows about, 0 for none */
  until: number;
  sdk: number;
  brand: string;
  model: string;
};

type SohbaAdhan = {
  status(): Promise<NativeStatus>;
  schedule(plan: AdhanPlan): Promise<{ armed: number }>;
  rearm(): Promise<{ armed: number }>;
  cancelAll(): Promise<void>;
  requestNotifications(): Promise<{ granted: boolean }>;
  openSettings(o: { which: string }): Promise<void>;
  test(o: { seconds: number; voice: string; voiceName: string; prayer?: string }): Promise<{ armed: number; at: number }>;
  stop(): Promise<void>;
  /** iPhone: what the widget counts down to, with the adhan on or off */
  times(o: { times: [number, string][]; city: string; tz: string }): Promise<void>;
  /** iPhone: the whole adhan started (a tap on its notification) or ended */
  addListener(event: 'adhan', fn: (e: { playing: boolean; prayer: string; voiceName: string }) => void): Promise<PluginListenerHandle>;
};

let cached: SohbaAdhan | null = null;

export function native(): SohbaAdhan | null {
  if (!isNative()) return null;
  cached = cached ?? registerPlugin<SohbaAdhan>('SohbaAdhan');
  return cached;
}

/** a year and a month: the app can stay closed that long and the adhan goes on */
export const PLAN_DAYS = 400;

/**
 * Absolute instants on purpose: the device's own timezone and any clock change
 * leave these alone, so a stored adhan is still the right moment after a reboot.
 */
export function buildPlan(now: Date, prefs: AdhanPrefs, days = PLAN_DAYS): AdhanPlan {
  const { tz } = getPlace();
  const adhans: [number, string][] = [];
  // from yesterday: an isha past midnight belongs to the day before
  for (let i = -1; i < days; i += 1) {
    const day = getDay(placeDate(now, tz, i));
    if (!day) continue;
    for (const s of slotsFor(day)) {
      const at = instantOf(day, s.at);
      if (at > now.getTime()) adhans.push([at, s.key]);
    }
  }
  adhans.sort((a, b) => a[0] - b[0]);
  const voice = voiceById(prefs.voice);
  const fajr = voiceById(prefs.fajr);
  return { adhans, offset: prefs.offset, voice: voice.id, voiceName: voice.name, fajr: fajr.id, fajrName: fajr.name };
}

/** the widget shows this many days without the app being opened */
const WIDGET_DAYS = 60;
let shown = '';

export async function syncWidget(now: Date) {
  if (!isIOS()) return;
  const p = getPlace();
  const key = [dateKey(placeDate(now, p.tz)), p.lat, p.lon, p.tz, p.label, getMethodId()].join('|');
  if (key === shown) return;
  shown = key;
  try {
    await native()?.times({ times: buildPlan(now, getAdhanPrefs(), WIDGET_DAYS).adhans, city: p.label, tz: p.tz });
  } catch {
    shown = '';
  }
}

/** everything the plan is made of: while it is the same, the stored plan stands */
function planKey(now: Date, prefs: AdhanPrefs) {
  const p = getPlace();
  return [dateKey(placeDate(now, p.tz)), p.lat, p.lon, p.tz, getMethodId(), prefs.on, prefs.voice, prefs.fajr, prefs.offset].join('|');
}

let sent = '';
let armed = 0;

/** true when the phone itself will sound the adhan; otherwise the page has to */
export const phoneRings = () => isNative() && armed > 0;

let last: Promise<void> = Promise.resolve();

/** hands the phone its year of adhans, or clears them when the adhan is off.
    one at a time: an «off» must not be overtaken by the «on» before it */
export function syncNative(now: Date, prefs: AdhanPrefs) {
  last = last.then(() => hand(now, prefs));
  return last;
}

async function hand(now: Date, prefs: AdhanPrefs) {
  const p = native();
  if (!p) return;
  const key = planKey(now, prefs);
  try {
    if (!prefs.on) {
      armed = 0;
      if (key !== sent) await p.cancelAll();
    } else {
      // the same plan is only armed again: a permission may have been given since
      armed = (key === sent ? await p.rearm() : await p.schedule(buildPlan(now, prefs))).armed;
    }
    sent = key;
  } catch {
    sent = '';
    armed = 0;
  }
}
