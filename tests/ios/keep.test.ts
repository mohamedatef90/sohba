// the script the iPhone app runs before the page's own (ios/App/App/keep.js)
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SOURCE = readFileSync('ios/App/App/keep.js', 'utf8');

class Storage {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

/** one opening of the app over `disk`, with the copy the phone holds */
function open(disk: Record<string, string>, saved: Record<string, string> | null, protocol = 'capacitor:') {
  class Page extends Storage {}
  const store = new Page();
  for (const [k, v] of Object.entries(disk)) store.map.set(k, v);
  const sent: Record<string, string>[] = [];
  const on: Record<string, () => void> = {};
  const listen = (name: string, fn: () => void) => { on[name] = fn; };
  const document = { visibilityState: 'visible', addEventListener: listen };
  const window = { addEventListener: listen, webkit: { messageHandlers: { sohbaKeep: { postMessage: (d: Record<string, string>) => sent.push(d) } } } };
  new Function('location', 'localStorage', 'Storage', 'document', 'window', SOURCE.replaceAll('__SAVED__', JSON.stringify(saved)))(
    { protocol }, store, Page, document, window,
  );
  return { store, sent, hide: () => { document.visibilityState = 'hidden'; on.visibilitychange(); } };
}

describe("the iPhone's own copy of his data", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('puts everything back when iOS emptied the storage', () => {
    const { store } = open({}, { 'sohba.mine.duas': 'x', 'sohba.place': 'y' });
    expect(store.getItem('sohba.mine.duas')).toBe('x');
    expect(store.getItem('sohba.place')).toBe('y');
  });

  it('does not bring back what he deleted himself', () => {
    const { store } = open({ 'sohba.kept': '1', 'sohba.place': 'y' }, { 'sohba.mine.duas': 'x', 'sohba.place': 'old' });
    expect(store.getItem('sohba.mine.duas')).toBeNull();
    expect(store.getItem('sohba.place')).toBe('y');
  });

  it('sends one copy after a burst of changes, and only the app’s own keys', () => {
    const { store, sent } = open({ 'sohba.kept': '1', other: 'z' }, null);
    store.setItem('sohba.a', '1');
    store.setItem('sohba.b', '2');
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([{ 'sohba.a': '1', 'sohba.b': '2' }]);
  });

  it('sends at once when he leaves the app, and not twice', () => {
    const { store, sent, hide } = open({ 'sohba.kept': '1' }, null);
    store.setItem('sohba.a', '1');
    hide();
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([{ 'sohba.a': '1' }]);
  });

  it('never replaces the copy with a storage iOS emptied while the app was open', () => {
    const { store, sent, hide } = open({ 'sohba.kept': '1', 'sohba.a': '1' }, { 'sohba.a': '1' });
    store.map.clear();
    hide();
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([]);
  });

  it('a clear by the page itself is his, and stays', () => {
    const first = open({ 'sohba.kept': '1', 'sohba.a': '1' }, null);
    first.store.clear();
    first.hide();
    expect(first.sent).toEqual([{}]);
    expect(open(Object.fromEntries(first.store.map), {}).store.getItem('sohba.a')).toBeNull();
  });

  it('a storage that refuses to write leaves the copy alone', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); };
    try {
      const { sent, hide } = open({}, { 'sohba.a': '1' });
      expect(hide).toThrow(); // it stopped before listening for anything
      expect(sent).toEqual([]);
    } finally {
      Storage.prototype.setItem = real;
    }
  });

  it('does nothing on any other page', () => {
    const { store, sent } = open({}, { 'sohba.a': '1' }, 'https:');
    vi.advanceTimersByTime(1000);
    expect(store.length).toBe(0);
    expect(sent).toEqual([]);
  });
});
