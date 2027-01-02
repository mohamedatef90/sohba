import { afterEach, describe, expect, it, vi } from 'vitest';

const times = vi.fn(async (_: { times: [number, string][]; city: string; tz: string }) => {});
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ times }) }));

const on = (platform: string) => vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => platform !== 'web', getPlatform: () => platform } });
const now = new Date('2027-01-01T10:00:00Z');

describe('what the widget is handed', () => {
  afterEach(() => { vi.unstubAllGlobals(); times.mockClear(); vi.resetModules(); });

  it.each(['web', 'android'])('%s hands nothing', async (platform) => {
    on(platform);
    await (await import('@/lib/adhanNative')).syncWidget(now);
    expect(times).not.toHaveBeenCalled();
  });

  it('the iPhone gets the prayers ahead and the city, once while nothing changed', async () => {
    on('ios');
    const { syncWidget } = await import('@/lib/adhanNative');
    await syncWidget(now);
    await syncWidget(now);
    expect(times).toHaveBeenCalledTimes(1);
    const sent = times.mock.calls[0][0];
    expect(sent.city).toBe('القاهرة');
    expect(sent.tz).toBe('Africa/Cairo');
    expect(sent.times.length).toBeGreaterThan(290);
    expect(sent.times[0][0]).toBeGreaterThan(now.getTime());
  });
});
