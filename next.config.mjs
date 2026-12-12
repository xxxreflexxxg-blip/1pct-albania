/** @type {import('next').NextConfig} */
const pages = ['rezultatet', 'robot', 'pagesa', 'falas'];
const nextConfig = {
  experimental: { serverComponentsExternalPackages: ['@electric-sql/pglite', 'postgres'] },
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
      { source: '/admin/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/setup', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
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
