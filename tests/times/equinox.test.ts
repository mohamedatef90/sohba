// the sun's two angles start over around 20 March, not on the same day: the day
// between them once came out 24 hours early, a day with no prayer in it at all
import { describe, it } from 'vitest';
import { CITIES } from '@/lib/place';
import { methodFor, prayerTimes } from '@/lib/solar';

describe('every day from 2024 to 2045', () => {
  it.each(['cairo', 'makkah', 'london', 'newyork', 'sydney', 'jakarta'])('%s keeps its times on their own day, close to the day before', (id) => {
    const c = CITIES.find((x) => x.id === id)!;
    let before = 0;
    for (let d = new Date(2024, 0, 1, 12); d.getFullYear() < 2046; d.setDate(d.getDate() + 1)) {
      // the zone's offset is left out: only the sun is looked at here
      const t = prayerTimes(d, c.lat, c.lon, Math.round(c.lon / 15), methodFor(c.tz));
      if (before && Math.abs(t.dhuhr - before) > 2) throw new Error(`${d.toDateString()}: dhuhr ${before} -> ${t.dhuhr}`);
      if (!(t.fajr > 0 && t.fajr < t.sunrise && t.sunrise < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha)) throw new Error(`${d.toDateString()}: ${JSON.stringify(t)}`);
      before = t.dhuhr;
    }
  });
});
