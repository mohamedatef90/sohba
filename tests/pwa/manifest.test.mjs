import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../public/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
// width and height sit in the IHDR chunk
const size = (file) => {
  const b = readFileSync(new URL(file, root));
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe('install icons', () => {
  it('every PNG in the manifest exists at the size it claims', () => {
    const png = manifest.icons.filter((i) => i.type === 'image/png');
    expect(png.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    for (const i of png) expect(size(i.src)).toBe(i.sizes);
  });

  // relative to the manifest itself, so one file serves the root and /sohba/
  it.each(['https://x.test/', 'https://x.test/sohba/'])('resolves inside %s', (home) => {
    const at = new URL('manifest.webmanifest', home);
    expect(new URL(manifest.start_url, at).href).toBe(home);
    expect(new URL(manifest.scope, at).href).toBe(home);
    // no id: the browser takes start_url, which is what the old explicit id said
    expect(manifest.id).toBeUndefined();
    for (const i of manifest.icons) expect(new URL(i.src, at).href.startsWith(home)).toBe(true);
  });

  it('has the apple touch icon', () => {
    expect(size('icons/apple-touch-icon.png')).toBe('180x180');
  });
});
