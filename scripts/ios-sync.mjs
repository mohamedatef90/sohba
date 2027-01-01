// out/ -> the Xcode project, without the adhkar recordings (lib/dhikrAudio.ts)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = `${root}ios/App/App`;

if (process.env.NEXT_PUBLIC_BASE_PATH) throw new Error('the app is served from the root: build it without NEXT_PUBLIC_BASE_PATH');
if (!existsSync(`${root}out/index.html`)) throw new Error('no out/: run npm run build first');

execFileSync(process.execPath, [`${root}node_modules/@capacitor/cli/bin/capacitor`, 'sync', 'ios'], { cwd: root, stdio: 'inherit' });
rmSync(`${app}/public/audio/adhkar`, { recursive: true, force: true });

// every voice needs both: the whole adhan, and the clip its notification sounds
const { voices, fajr } = JSON.parse(readFileSync(`${root}data/adhan.json`, 'utf8'));
for (const { id } of [...voices, ...fajr]) {
  for (const file of [`${app}/public/audio/adhan/${id}.mp3`, `${app}/Clips/${id}.caf`]) {
    if (!existsSync(file)) throw new Error(`${file} is missing: the phone would ring with the wrong sound`);
  }
}
console.log('ios-sync: ok, adhkar recordings left out');
