import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIOS, isNative } from '@/lib/phone';
import { MISS_TEXT, missText } from '@/lib/locate';

const on = (platform?: string) => vi.stubGlobal('window', platform ? { Capacitor: { isNativePlatform: () => platform !== 'web', getPlatform: () => platform } } : {});

describe('which app this is', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each([[undefined, false, false], ['web', false, false], ['android', true, false], ['ios', true, true]])('%s', (platform, native, ios) => {
    on(platform);
    expect([isNative(), isIOS()]).toEqual([native, ios]);
  });

  it('the website and Android keep their own words for a location that did not come', () => {
    for (const platform of [undefined, 'android']) {
      on(platform);
      expect(missText('off')).toBe(MISS_TEXT.off);
      expect(missText('denied')).toBe(MISS_TEXT.denied);
    }
    on('ios');
    expect(missText('off')).toContain('خدمات الموقع');
    expect(missText('none')).toBe(MISS_TEXT.none);
  });
});
