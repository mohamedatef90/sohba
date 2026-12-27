// Runs after every build (npm's postbuild): the built app must point at the base
// path it was built for. usage: node scripts/check-base.mjs [out]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TEXT = /\.(html|js|css|txt|json|webmanifest|svg)$/;
// the old folder as a path: «/sohba/», "/sohba". not sohba.pxlmint.com or sohba-pages
const OLD = /\/sohba(?![\w.-])/;

/** what in this file is wrong for a build served from `base` ('' or '/sohba') */
export function wrong(name, text, base) {
  if (base === '') return OLD.test(text) ? ['a /sohba path'] : [];
  if (!name.endsWith('.html')) return [];
  // every address of our own in the markup starts with the base
  // a preconnect names an origin, not a file: the framework writes href="/"
  const markup = text.replace(/<link rel="preconnect"[^>]*>/g, '');
  const own = [...markup.matchAll(/(?:src|href)="(\/(?!\/)[^"]*)"/g)].map((m) => m[1]);
  return [...new Set(own.filter((u) => u !== base && !u.startsWith(`${base}/`)))];
}

export function check(out, base) {
  const bad = [];
  let read = 0;
  for (const e of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !TEXT.test(e.name)) continue;
    const file = path.join(e.parentPath, e.name);
    read += 1;
    for (const what of wrong(e.name, fs.readFileSync(file, 'utf8'), base)) bad.push(`${path.relative(out, file)}: ${what}`);
  }
  return { bad, read };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  const { bad, read } = check(process.argv[2] ?? 'out', base);
  if (bad.length || !read) {
    console.error(`check-base: ${bad.length} wrong for base '${base}' (${read} files)\n${bad.slice(0, 20).join('\n')}`);
    process.exit(1);
  }
  console.log(`check-base: ${read} files ok for base '${base}'`);
}
