import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADHAN_VOICES, DEFAULT_PREFS, FAJR_VOICES, getAdhanPrefs, setAdhanPrefs, voiceById, voiceFor } from '@/lib/adhan';
import { dueAdhanEvents, type AdhanEvent, type PrayerKey } from '@/lib/prayer';

const PRAYERS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ids = (list: { id: string }[]) => list.map((v) => v.id);

const store = (value?: unknown) => {
  const data = new Map<string, string>(value === undefined ? [] : [['sohba.adhan', JSON.stringify(value)]]);
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) },
    dispatchEvent: () => true,
  });
  return data;
};
afterEach(() => vi.unstubAllGlobals());

describe('the two adhan lists', () => {
  it('share no id and no recording', () => {
    expect(ids(ADHAN_VOICES)).toEqual(['afasy', 'surayhi', 'nayf']);
    expect(ids(FAJR_VOICES)).toEqual(['afasy-fajr', 'mullah-fajr', 'sunbul-fajr']);
    const all = [...ADHAN_VOICES, ...FAJR_VOICES];
    for (const k of ['id', 'url'] as const) expect(new Set(all.map((v) => v[k])).size, k).toBe(all.length);
    for (const v of all) expect(voiceById(v.id)).toBe(v);
    // the old default recording was a fajr adhan
    expect(voiceById('afasy').url).toMatch(/adhan-2\.mp3$/);
  });

  it('never cross, for any stored choice, at any of the five prayers', () => {
    const chosen = [...ADHAN_VOICES, ...FAJR_VOICES].map((v) => v.id).concat('gone', '');
    for (const voice of chosen) for (const fajr of chosen) for (const p of PRAYERS) {
      expect(ids(p === 'fajr' ? FAJR_VOICES : ADHAN_VOICES), `${p} ${voice} ${fajr}`).toContain(voiceFor(p, { voice, fajr }).id);
    }
    expect(voiceFor('fajr', { voice: 'nayf', fajr: 'sunbul-fajr' }).id).toBe('sunbul-fajr');
    expect(voiceFor('isha', { voice: 'nayf', fajr: 'sunbul-fajr' }).id).toBe('nayf');
  });

  it('picks by the prayer of each event of a day, the reminder included', () => {
    const seen: AdhanEvent[] = [];
    const done = new Set<string>();
    // every minute of a little over a day
    for (let t = Date.parse('2027-03-10T00:00:00Z'), end = t + 30 * 3600000; t < end; t += 60000) {
      for (const e of dueAdhanEvents(new Date(t), 10, (day, what) => done.has(`${day} ${what}`))) {
        done.add(`${e.dayKey} ${e.what}`);
        seen.push(e);
      }
    }
    for (const p of PRAYERS) for (const kind of ['remind', 'adhan']) expect(seen.some((e) => e.key === p && e.kind === kind), `${kind} ${p}`).toBe(true);
    for (const e of seen) expect(voiceFor(e.key, DEFAULT_PREFS).id).toBe(e.key === 'fajr' ? 'afasy-fajr' : 'afasy');
  });
});

describe('the stored adhan choice', () => {
  it('keeps what the live version wrote and adds the default fajr voice', () => {
    for (const voice of ['afasy', 'surayhi', 'nayf']) {
      store({ on: true, voice, offset: 5 });
      expect(getAdhanPrefs()).toEqual({ on: true, voice, fajr: 'afasy-fajr', offset: 5 });
    }
  });

  it('keeps a fajr choice and drops one that is not a fajr voice', () => {
    store({ on: true, voice: 'nayf', fajr: 'mullah-fajr', offset: 0 });
    expect(getAdhanPrefs().fajr).toBe('mullah-fajr');
    expect(setAdhanPrefs({ voice: 'surayhi' })).toMatchObject({ voice: 'surayhi', fajr: 'mullah-fajr' });
    store({ on: true, voice: 'afasy-fajr', fajr: 'nayf', offset: 0 });
    expect(getAdhanPrefs()).toMatchObject({ voice: 'afasy', fajr: 'afasy-fajr' });
  });
});
