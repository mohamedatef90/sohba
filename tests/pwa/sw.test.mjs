import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://x.test';
const SOURCE = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
// the folder the one file is served from: both builds are checked
let B = '/';

// a CacheStorage that keeps insertion order, as the real one does
function fakeCaches() {
  const all = new Map();
  const url = (k) => (typeof k === 'string' ? k : k.url);
  return {
    all,
    async open(name) {
      if (!all.has(name)) all.set(name, new Map());
      const m = all.get(name);
      return {
        async put(k, v) { m.delete(url(k)); m.set(url(k), v); },
        async match(k) { return m.get(url(k))?.clone(); },
        async keys() { return [...m.keys()]; },
        async delete(k) { return m.delete(url(k)); },
      };
    },
    async keys() { return [...all.keys()]; },
    async delete(n) { return all.delete(n); },
  };
}

function load(source = SOURCE, caches = fakeCaches()) {
  const listeners = {};
  const self = {
    location: new URL(ORIGIN + B + 'sw.js'),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
    registration: { unregister: vi.fn() },
  };
  const net = vi.fn(async (req) => new Response('net:' + (req.url ?? req)));
  vm.runInNewContext(source, { self, caches, fetch: (...a) => net(...a), URL, Response, setTimeout, clearTimeout });

  const dispatch = async (type, extra = {}) => {
    const waits = [];
    let response;
    listeners[type]?.({ ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => { response = p; } });
    const res = response && (await response);
    for (let i = 0; i < waits.length; i++) await waits[i];
    return res;
  };
  const get = (path, { mode = 'cors', headers = {} } = {}) =>
    dispatch('fetch', { request: { url: new URL(path, ORIGIN).href, method: 'GET', mode, headers: new Headers(headers) } });
  return { self, caches, net, dispatch, get, listeners };
}

const text = async (res) => res && res.text();
const offline = async () => { throw new TypeError('offline'); };

describe.each(['/', '/sohba/'])('service worker served from %s', (base) => {
  let sw;
  beforeEach(() => { B = base; sw = load(); });

  it('leaves audio, streams, ranges, search files and other origins alone', async () => {
    for (const path of [
      B + 'audio/adhkar/27-1.mp3',
      B + 'data/hadith/bukhari-search.json',
      B + 'sw.js',
      // another app on the old origin; at the root everything here is ours
      ...(B === '/' ? [] : ['/other-app/']),
      'https://raw.githubusercontent.com/zonetecde/mushaf-layout/v2/mushaf/QPC2/page-001.json',
      'https://archive.org/download/a/a.mp3',
      'https://static.qurancdn.com/fonts/quran/hafs/v2/woff2/p1.woff2',
    ]) expect(await sw.get(path), path).toBeUndefined();
    expect(await sw.get(B + 'quran/1.json', { headers: { range: 'bytes=0-' } })).toBeUndefined();
    expect(sw.net).not.toHaveBeenCalled();
  });

  it('serves a visited page, surah and hadith chapter offline', async () => {
    const paths = ['times/', 'quran/2.json', 'data/hadith/bukhari/64.json', 'data/hadith/bukhari/index.json'].map((p) => B + p);
    for (const p of paths) await sw.get(p);
    sw.net.mockImplementation(offline);
    for (const p of paths) expect(await text(await sw.get(p))).toBe('net:' + ORIGIN + p);
  });

  it('asks the network first for HTML', async () => {
    await sw.get(B, { mode: 'navigate' });
    sw.net.mockImplementation(async () => new Response('newer'));
    expect(await text(await sw.get(B, { mode: 'navigate' }))).toBe('newer');
  });

  it('asks the cache first for hashed assets', async () => {
    await sw.get(B + '_next/static/chunks/a1.js');
    await sw.get(B + '_next/static/chunks/a1.js');
    expect(sw.net).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved page when the server errors, and does not save errors', async () => {
    await sw.get(B);
    sw.net.mockImplementation(async () => new Response('boom', { status: 503 }));
    expect(await text(await sw.get(B))).toBe('net:' + ORIGIN + B);
    await sw.get(B + 'quran/3.json');
    sw.net.mockImplementation(offline);
    await expect(sw.get(B + 'quran/3.json')).rejects.toThrow('offline');
  });

  it('explains itself for a page never visited, with a way home', async () => {
    sw.net.mockImplementation(offline);
    const res = await sw.get(B + 'sabha/', { mode: 'navigate' });
    expect(res.status).toBe(503);
    const page = await res.text();
    expect(page).toContain('مفيش نت');
    expect(page).toContain(`href="${B}"`);
  });

  it('keeps every screen and every adhkar chapter a reader has opened', async () => {
    await sw.get(B + 'times/');
    for (let i = 0; i < 132; i++) for (const p of ['/', '/__next.txt']) await sw.get(`${B}adhkar/c${i}${p}`);
    sw.net.mockImplementation(offline);
    expect(await text(await sw.get(B + 'times/'))).toBe('net:' + ORIGIN + B + 'times/');
    expect(sw.caches.all.get('sohba-pages-v1').size).toBe(265);
  });

  it('caps the content cache, oldest first', async () => {
    for (let i = 1; i <= 290; i++) await sw.get(`${B}data/hadith/muslim/${i}.json`);
    const kept = [...sw.caches.all.get('sohba-content-v1').keys()];
    expect(kept).toHaveLength(280);
    expect(kept[0]).toContain('/muslim/11.json');
  });

  it('saves what the page loaded before the worker was in control', async () => {
    await sw.dispatch('message', { data: { type: 'CACHE_URLS', urls: [ORIGIN + B + 'wird/', ORIGIN + B + '_next/static/chunks/a1.js', 'https://archive.org/x.mp3'] } });
    expect(sw.net).toHaveBeenCalledTimes(2);
    sw.net.mockImplementation(offline);
    expect(await text(await sw.get(B + 'wird/', { mode: 'navigate' }))).toContain(B + 'wird/');
  });

  it('deletes only its own old caches on upgrade and keeps opened surahs', async () => {
    await sw.get(B);
    await sw.get(B + 'quran/1.json');
    await sw.caches.open('portfolio-v1');
    const next = load(SOURCE.replace("const VERSION = 'v1'", "const VERSION = 'v2'"), sw.caches);
    await next.dispatch('install');
    await next.dispatch('activate');
    expect(next.self.skipWaiting).toHaveBeenCalled();
    expect((await sw.caches.keys()).sort()).toEqual(['portfolio-v1', 'sohba-content-v1']);
  });

  it('kill switch removes caches, unregisters and stops intercepting', async () => {
    await sw.get(B);
    await sw.get(B + 'quran/1.json');
    await sw.caches.open('portfolio-v1');
    const dead = load(SOURCE.replace('const KILL = false', 'const KILL = true'), sw.caches);
    await dead.dispatch('activate');
    expect(await sw.caches.keys()).toEqual(['portfolio-v1']);
    expect(dead.self.registration.unregister).toHaveBeenCalled();
    expect(dead.listeners.fetch).toBeUndefined();
    expect(dead.listeners.message).toBeUndefined();
  });
});
