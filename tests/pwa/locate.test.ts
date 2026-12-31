import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = {
  askPermissions: vi.fn(),
  locate: vi.fn(),
  openSettings: vi.fn(),
};
vi.mock('@/lib/phone', () => ({ phone: () => phone, isNative: () => true, useNative: () => true }));

const ALEX = { state: 'ok', lat: 31.2, lon: 29.92 };
let box: Map<string, string>;

/** a fresh app each time: the place and the state live in the modules */
async function open() {
  vi.resetModules();
  return { ...(await import('@/lib/locate')), ...(await import('@/lib/place')) };
}

beforeEach(() => {
  box = new Map();
  const localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', { dispatchEvent: vi.fn(), localStorage });
  Object.values(phone).forEach((f) => f.mockReset());
  phone.locate.mockResolvedValue(ALEX);
});

describe('the first open', () => {
  it('asks once, and takes the location when it is allowed', async () => {
    phone.askPermissions.mockResolvedValue({ notifications: true, location: true, locationAsked: true });
    const a = await open();
    await a.askOnFirstOpen();
    expect(a.getPlace()).toMatchObject({ label: 'الإسكندرية', source: 'geo' });
    await (await open()).askOnFirstOpen();
    expect(phone.askPermissions).toHaveBeenCalledTimes(1);
  });

  it('a refused location is not asked for again behind his back', async () => {
    phone.askPermissions.mockResolvedValue({ notifications: true, location: false, locationAsked: true });
    const a = await open();
    await a.askOnFirstOpen();
    expect(phone.locate).not.toHaveBeenCalled();
    expect(a.hasChosen()).toBe(false);
  });

  it('a city picked earlier stays when the permission was already there', async () => {
    phone.askPermissions.mockResolvedValue({ notifications: true, location: true, locationAsked: false });
    const a = await open();
    a.setPlace(a.CITIES.find((c) => c.id === 'aswan')!);
    await a.askOnFirstOpen();
    expect(a.getPlace().id).toBe('aswan');
  });
});

describe('use my location', () => {
  it.each(['denied', 'off', 'none'])('%s leaves the city alone', async (state) => {
    phone.locate.mockResolvedValue({ state });
    const a = await open();
    expect(await a.locate()).toBe(false);
    expect(a.getPlace().id).toBe('cairo');
  });

  it('keeps what the phone said, and a broken bridge says so too', async () => {
    phone.locate.mockRejectedValue(new Error('not implemented'));
    const a = await open();
    expect(await a.locate()).toBe(false);
    phone.locate.mockResolvedValue(ALEX);
    expect(await a.locate()).toBe(true);
  });

  it('a city picked while it is looking wins', async () => {
    let answer = (_: typeof ALEX) => {};
    phone.locate.mockReturnValue(new Promise((r) => { answer = r; }));
    const a = await open();
    const looking = a.locate();
    a.setPlace(a.CITIES.find((c) => c.id === 'aswan')!);
    answer(ALEX);
    expect(await looking).toBe(false);
    expect(a.getPlace().id).toBe('aswan');
  });
});
