// how he wants the reading mode to look. one key, one shape, read through a
// parser so a hand-edited value can never put the page in an impossible state.
export type ReaderMode = 'auto' | 'mushaf' | 'reading';
export type ReaderFamily = 'amiri' | 'plex' | 'cairo';
export type ReaderTheme = 'white' | 'sepia' | 'dark';

export type ReaderPrefs = {
  mode: ReaderMode;
  size: number;
  family: ReaderFamily;
  line: number;
  margin: number;
  theme: ReaderTheme;
};

export const READER_KEY = 'sohba.reader';
export const READER_EVENT = 'sohba-reader';

export const SIZES = [18, 21, 24, 27, 30, 34, 38];
export const LINES = [1.7, 2, 2.3, 2.6];
export const MARGINS = [10, 16, 22, 30];
export const FAMILIES: { key: ReaderFamily; label: string; css: string }[] = [
  { key: 'amiri', label: 'أميري', css: "'Amiri', serif" },
  { key: 'plex', label: 'بلكس', css: "'IBM Plex Sans Arabic', sans-serif" },
  { key: 'cairo', label: 'القاهرة', css: "'Cairo', sans-serif" },
];
export const THEMES: { key: ReaderTheme; label: string }[] = [
  { key: 'white', label: 'أبيض' },
  { key: 'sepia', label: 'كريمي' },
  { key: 'dark', label: 'ليلي' },
];

export const DEFAULTS: ReaderPrefs = { mode: 'auto', size: 24, family: 'amiri', line: 2.3, margin: 22, theme: 'white' };

const one = <T,>(list: T[], v: unknown, fallback: T): T => {
  const n = typeof v === 'number' ? v : Number(v);
  return list.includes(n as T) ? (n as T) : fallback;
};

export function parsePrefs(raw: string | null, fromUrl: ReaderMode | null): ReaderPrefs {
  let v: Partial<ReaderPrefs> = {};
  try {
    v = JSON.parse(raw ?? 'null') ?? {};
  } catch {
    v = {};
  }
  const mode: ReaderMode =
    fromUrl ?? (v.mode === 'mushaf' || v.mode === 'reading' ? v.mode : 'auto');
  return {
    mode,
    size: one(SIZES, v.size, DEFAULTS.size),
    family: FAMILIES.some((f) => f.key === v.family) ? (v.family as ReaderFamily) : DEFAULTS.family,
    line: one(LINES, v.line, DEFAULTS.line),
    margin: one(MARGINS, v.margin, DEFAULTS.margin),
    theme: THEMES.some((t) => t.key === v.theme) ? (v.theme as ReaderTheme) : DEFAULTS.theme,
  };
}

export function readPrefs(): ReaderPrefs {
  let fromUrl: ReaderMode | null = null;
  try {
    const q = new URLSearchParams(window.location.search).get('reader');
    if (q === 'reading' || q === 'mushaf') fromUrl = q;
  } catch {
    fromUrl = null;
  }
  try {
    return parsePrefs(window.localStorage.getItem(READER_KEY), fromUrl);
  } catch {
    return { ...DEFAULTS, mode: fromUrl ?? DEFAULTS.mode };
  }
}

export function savePrefs(patch: Partial<ReaderPrefs>): ReaderPrefs {
  const next = { ...readPrefs(), ...patch };
  try {
    window.localStorage.setItem(READER_KEY, JSON.stringify(next));
  } catch {
    /* storage full: the choice still applies until the app closes */
  }
  window.dispatchEvent(new CustomEvent(READER_EVENT));
  return next;
}

/** the vars the reader's own CSS reads */
export function prefsStyle(p: ReaderPrefs): Record<string, string> {
  const family = FAMILIES.find((f) => f.key === p.family) ?? FAMILIES[0];
  return {
    '--rd-size': `${p.size}px`,
    '--rd-family': family.css,
    '--rd-line': String(p.line),
    '--rd-pad': `${p.margin}px`,
  };
}

export const isReading = (p: ReaderPrefs) => p.mode === 'reading';
