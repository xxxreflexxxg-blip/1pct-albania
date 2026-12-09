/** @type {import('next').NextConfig} */
const pages = ['rezultatet', 'robot', 'pagesa', 'falas'];
const nextConfig = {
  experimental: { serverComponentsExternalPackages: ['@electric-sql/pglite', 'postgres'] },
  poweredByHeader: false,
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
