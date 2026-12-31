// what the phone is given: it rings from this alone, with the app closed
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, minutesText } from '@/lib/adhan';
import { PLAN_DAYS, buildPlan } from '@/lib/adhanNative';
import { CITIES, setPlace } from '@/lib/place';
import { methodDetail } from '@/lib/solar';

const city = (id: string) => setPlace(CITIES.find((c) => c.id === id)!);
const now = new Date('2026-12-31T00:00:00Z');
afterEach(() => { city('cairo'); vi.unstubAllGlobals(); });

describe('the plan the phone rings from', () => {
  it('covers more than a year, in order, five a day and nothing in the past', () => {
    const { adhans } = buildPlan(now, DEFAULT_PREFS);
    expect(adhans).toHaveLength(PLAN_DAYS * 5);
    expect(adhans[0][1]).toBe('fajr');
    for (let i = 1; i < adhans.length; i++) expect(adhans[i][0]).toBeGreaterThan(adhans[i - 1][0]);
    expect(adhans[0][0]).toBeGreaterThan(now.getTime());
    expect(adhans[adhans.length - 1][0] - now.getTime()).toBeGreaterThan(395 * 86400000);
  });

  it('keeps an isha that falls after midnight', () => {
    city('london');
    // 00:05 in London on a June night: the 14th's isha may still be ahead
    const night = new Date('2026-06-14T23:05:00Z');
    const { adhans } = buildPlan(night, DEFAULT_PREFS, 3);
    for (let i = 1; i < adhans.length; i++) expect(adhans[i][0]).toBeGreaterThan(adhans[i - 1][0]);
    expect(adhans.every(([at]) => at > night.getTime())).toBe(true);
  });

  it('follows the city, and carries both voices and the reminder', () => {
    const cairo = buildPlan(now, DEFAULT_PREFS, 2);
    city('makkah');
    expect(buildPlan(now, DEFAULT_PREFS, 2).adhans[0][0]).not.toBe(cairo.adhans[0][0]);
    expect(cairo).toMatchObject({ offset: 10, voice: DEFAULT_PREFS.voice, fajr: DEFAULT_PREFS.fajr });
    expect(cairo.voiceName && cairo.fajrName).toBeTruthy();
  });
});

describe('handing it over', () => {
  // a phone that answers, and remembers what it was asked
  async function onPhone(armed = 30) {
    vi.resetModules();
    const calls: string[] = [];
    const answer = (name: string) => async () => { calls.push(name); return { armed }; };
    vi.doMock('@capacitor/core', () => ({ registerPlugin: () => ({ schedule: answer('schedule'), rearm: answer('rearm'), cancelAll: answer('cancelAll') }) }));
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } });
    const mod = await import('@/lib/adhanNative');
    const place = await import('@/lib/place');
    return { ...mod, ...place, calls };
  }
  const on = { ...DEFAULT_PREFS, on: true };

  it('sends a plan once, arms again after, and sends a new one when the city changes', async () => {
    const m = await onPhone();
    await m.syncNative(now, on);
    await m.syncNative(now, on);
    m.setPlace(m.CITIES.find((c) => c.id === 'makkah')!);
    await m.syncNative(now, on);
    expect(m.calls).toEqual(['schedule', 'rearm', 'schedule']);
    expect(m.phoneRings()).toBe(true);
    await m.syncNative(now, { ...on, on: false });
    expect(m.calls.at(-1)).toBe('cancelAll');
    expect(m.phoneRings()).toBe(false);
  });

  it('leaves the sound to the page when the phone armed nothing', async () => {
    const m = await onPhone(0);
    await m.syncNative(now, on);
    expect(m.phoneRings()).toBe(false);
  });
});

it('says the minutes the way they are said', () => {
  expect([5, 10, 15].map(minutesText)).toEqual(['5 دقايق', '10 دقايق', '15 دقيقة']);
});

it('says 90 minutes for Umm al-Qura, and 120 only for Ramadan', () => {
  expect(methodDetail('Asia/Riyadh')).toContain('العشاء بعد المغرب 90 دقيقة، و120 في رمضان');
});
