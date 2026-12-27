import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'الصفحة مش موجودة' };

// outside the shell: the chosen background and a glass card, so the words are
// read through the same material as everywhere else. the framework's own page
// wrote black straight onto <body>, photo or not
export default function NotFound() {
  return (
    <main className="nf">
      <div className="app-atmo" aria-hidden="true" />
      <section className="stub">
        <h1>الصفحة دي مش موجودة</h1>
        <p>الرابط فيه غلطة، أو الصفحة اتنقلت.</p>
        <Link className="rd-btn is-primary" href="/">ارجع للرئيسية</Link>
      </section>
    </main>
  );
}
