// the sky's weather, from Open-Meteo: no key, nothing of ours in the middle.
// the card shows the last answer first and refreshes it in the background, so a
// slow or missing connection never holds the home screen up. no answer at all
// means no weather: the card falls back to the plain time-based scene.
import { getPlace } from './place';

export const WEATHER_KEY = 'sohba.weather';

export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

/** `day` is the service's own answer for whether the sun is up where he is */
export type Weather = { kind: WeatherKind; day: boolean; at: number };

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: 'صافي',
  partly: 'غيوم متفرقة',
  cloudy: 'غائم',
  fog: 'شبورة',
  rain: 'مطر',
  snow: 'تلج',
  storm: 'رعد',
};

/** older than this and it is not shown at all */
const USABLE_MS = 3 * 60 * 60 * 1000;
/** older than this and it is refreshed, but still shown while that happens */
const FRESH_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 6000;

/** WMO weather codes, grouped into the seven states the sky draws */
export function codeToKind(code: number): WeatherKind {
  if (code === 0) return 'clear';
  if (code === 1 || code === 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([95, 96, 99].includes(code)) return 'storm';
  return 'partly';
}

export function readWeather(): Weather | null {
  try {
    const raw = window.localStorage.getItem(WEATHER_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Weather>;
    if (typeof v.at !== 'number' || Date.now() - v.at > USABLE_MS) return null;
    if (!v.kind || !(v.kind in WEATHER_LABEL)) return null;
    return { kind: v.kind, day: !!v.day, at: v.at };
  } catch {
    return null;
  }
}

/** the network answer, or the last good one when the network says nothing */
export async function refreshWeather(force = false): Promise<Weather | null> {
  const held = readWeather();
  if (!force && held && Date.now() - held.at < FRESH_MS) return held;

  // one decimal is about 10 km: enough for a sky, and not where he is
  const { lat, lon } = getPlace();
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}` +
    '&current=weather_code,is_day&timezone=auto&forecast_days=1';

  try {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    const res = await fetch(url, { signal: abort.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!res.ok) return held;
    const data = (await res.json()) as { current?: { weather_code?: unknown; is_day?: unknown } };
    const code = data.current?.weather_code;
    if (typeof code !== 'number') return held;
    const next: Weather = { kind: codeToKind(code), day: data.current?.is_day !== 0, at: Date.now() };
    try {
      window.localStorage.setItem(WEATHER_KEY, JSON.stringify(next));
    } catch {
      /* storage full: the answer still reaches the card */
    }
    window.dispatchEvent(new CustomEvent('sohba-weather'));
    return next;
  } catch {
    return held;
  }
}
