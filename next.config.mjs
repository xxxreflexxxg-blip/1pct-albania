/** @type {import('next').NextConfig} */
const pages = ['rezultatet', 'robot', 'pagesa', 'falas', 'terms-of-service', 'affiliate'];
const nextConfig = {
  // ngarkimet (dokumenti i identitetit, konfirmimi i pagesës) deri në 5 MB + rezervë për të dhënat e formularit
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  serverExternalPackages: ['@electric-sql/pglite', 'postgres'],
  poweredByHeader: false,
  async headers() {
    const common = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    ];
    return [
      { source: '/:path*', headers: common },
      // paneli: pa iframe, pa indeksim në Google, pa cache
      { source: '/account/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/account', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/admin/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }] },
      // PWA e panelit: service worker-i lejohet për /admin dhe nuk ruhet në cache (përditësimet arrijnë menjëherë)
      { source: '/admin-sw.js', headers: [{ key: 'Service-Worker-Allowed', value: '/admin' }, { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Content-Type', value: 'application/javascript; charset=utf-8' }] },
      { source: '/admin.webmanifest', headers: [{ key: 'Content-Type', value: 'application/manifest+json' }, { key: 'Cache-Control', value: 'no-cache' }] },
      { source: '/admin-offline.html', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      { source: '/setup', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/affiliate/:path+', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
    ];
  },
  // adresat e vjetra me .html → adresa të pastra (301/308, Google e transferon renditjen)
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/index', destination: '/', permanent: true },
      ...pages.map((p) => ({ source: `/${p}.html`, destination: `/${p}`, permanent: true })),
    ];
  },
  async rewrites() {
    return {
      // Faqja publike (HTML statike në /public) + adresa të pastra: /rezultatet në vend të /rezultatet.html
      beforeFiles: [
        { source: '/', destination: '/index.html' },
        ...pages.map((p) => ({ source: `/${p}`, destination: `/${p}.html` })),
      ],
    };
  },
};
export default nextConfig;
