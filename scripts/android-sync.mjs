// out/ -> the Android project, without the adhkar recordings (lib/dhikrAudio.ts)
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const assets = `${root}android/app/src/main/assets/public`;

if (process.env.NEXT_PUBLIC_BASE_PATH) throw new Error('the app is served from the root: build it without NEXT_PUBLIC_BASE_PATH');
if (!existsSync(`${root}out/index.html`)) throw new Error('no out/: run npm run build first');

execFileSync(process.execPath, [`${root}node_modules/@capacitor/cli/bin/capacitor`, 'copy', 'android'], { cwd: root, stdio: 'inherit' });
rmSync(`${assets}/audio/adhkar`, { recursive: true, force: true });
if (!existsSync(`${assets}/audio/adhan/afasy.mp3`)) throw new Error('the adhan recordings are missing: the phone would ring silently');
console.log('android-sync: ok, adhkar recordings left out');
