import type { Metadata, Viewport } from 'next';
import { AdminPwa } from './pwa';

// Paneli si aplikacion (PWA): vetëm /admin. Faqja publike nuk preket.
export const metadata: Metadata = {
  manifest: '/admin.webmanifest',
  applicationName: '1% Paneli',
  appleWebApp: { capable: true, title: '1% Paneli', statusBarStyle: 'black-translucent' },
  icons: { icon: '/favicon.svg', apple: '/admin-apple-touch-icon.png' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: '#080B10', viewportFit: 'cover', width: 'device-width', initialScale: 1 };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <>{children}<AdminPwa /></>;
}
