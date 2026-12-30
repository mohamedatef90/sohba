import type { Metadata } from 'next';
import AdhanSetupClient from '@/components/AdhanSetupClient';

export const metadata: Metadata = { title: 'الأذان والتطبيق مقفول' };

export default function Page() {
  return <AdhanSetupClient />;
}
