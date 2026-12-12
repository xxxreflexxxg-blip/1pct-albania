import Link from 'next/link';

export const metadata = { title: 'Page not found — 1% Albania', robots: { index: false } };

export default function NotFound() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#04060A', color: '#F4F3F0', textAlign: 'center' }}>
      <div style={{ maxWidth: 520 }}>
        <p style={{ margin: '0 0 14px', font: "600 12px 'JetBrains Mono', monospace", letterSpacing: 3, color: '#FF6B72' }}>404 · 1% ALBANIA</p>
        <h1 style={{ margin: '0 0 12px', font: '800 clamp(34px, 6vw, 56px)/1.05 Sora, sans-serif', letterSpacing: '-0.03em' }}>Page not found.</h1>
        <p style={{ margin: '0 0 28px', color: '#9AA3AE', fontSize: 17 }}>The page you are looking for does not exist or has moved.</p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 50, padding: '0 24px', borderRadius: 999, background: '#D9262F', color: '#fff', font: '600 15px Inter, sans-serif', textDecoration: 'none' }}>Go to the homepage</Link>
          <Link href="/rezultatet" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 50, padding: '0 24px', borderRadius: 999, border: '1px solid #232B37', color: '#F4F3F0', font: '600 15px Inter, sans-serif', textDecoration: 'none' }}>See the results</Link>
        </div>
      </div>
    </main>
  );
}
