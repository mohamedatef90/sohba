/** @type {import('next').NextConfig} */
// where the app is served from: '' is the root (sohba.pxlmint.com on Vercel),
// '/sohba' is the old GitHub Pages address. lib/config.ts reads the same variable
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
// a shell that rewrites paths (git-bash) turns /sohba into C:/...: stop there
if (!/^(\/[\w-]+)*$/.test(basePath)) throw new Error(`NEXT_PUBLIC_BASE_PATH must be empty or like /sohba, got ${basePath}`);

const nextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
