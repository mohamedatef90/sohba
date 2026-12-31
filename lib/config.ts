// The product name lives here only. Renaming the app is a one-line change.
export const APP = {
  name: 'صُحبة',
  nameLatin: 'Sohba',
  tagline: 'رفيقك في الدنيا',
  userName: 'محمد',
  city: 'القاهرة',
  country: 'Egypt',
  prayerMethod: 5, // Egyptian General Authority of Survey
} as const;

// '' at the root, '/sohba' on the old address: set at build time (next.config.mjs)
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
