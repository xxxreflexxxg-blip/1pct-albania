'use client';
import { useEffect, useState } from 'react';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const g = globalThis as unknown as { __ggBip?: BIP | null };

/** Regjistron service worker-in e panelit (scope /admin). */
export function AdminPwa() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' }).catch(() => {});
    const keep = (e: Event) => { e.preventDefault(); g.__ggBip = e as BIP; window.dispatchEvent(new Event('gg-install-ready')); };
    window.addEventListener('beforeinstallprompt', keep);
    return () => window.removeEventListener('beforeinstallprompt', keep);
  }, []);
  return null;
}

/** Butoni "Instalo aplikacionin": Android/Chrome/Edge me një klik; në iPhone tregon hapat. Fshihet kur je brenda aplikacionit. */
export function InstallButton() {
  const [mode, setMode] = useState<'none' | 'prompt' | 'ios'>('none');
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (standalone) return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (g.__ggBip) setMode('prompt'); else if (ios) setMode('ios');
    const ready = () => setMode('prompt');
    const done = () => { setMode('none'); g.__ggBip = null; };
    window.addEventListener('gg-install-ready', ready);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('gg-install-ready', ready); window.removeEventListener('appinstalled', done); };
  }, []);
  if (mode === 'none') return null;
  const click = async () => {
    if (mode === 'ios') { setHelp(true); return; }
    const e = g.__ggBip; if (!e) return;
    await e.prompt(); const r = await e.userChoice.catch(() => ({ outcome: '' }));
    if (r.outcome === 'accepted') { g.__ggBip = null; setMode('none'); }
  };
  return (<>
    <button type="button" className="gw-install" onClick={click} data-install>
      <img src="/admin-icon-192.png" alt="" width={22} height={22} /> Instalo aplikacionin
    </button>
    {help && (
      <div role="dialog" aria-modal="true" aria-labelledby="ios-h" style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'grid', placeItems: 'end center', background: '#000A', padding: 12 }} onClick={() => setHelp(false)}>
        <div className="card" style={{ width: '100%', maxWidth: 420, marginBottom: 'env(safe-area-inset-bottom)', display: 'grid', gap: 12 }} onClick={(e) => e.stopPropagation()}>
          <div className="row" style={{ gap: 12 }}><img src="/admin-icon-192.png" alt="" width={48} height={48} style={{ borderRadius: 12 }} /><h2 id="ios-h" style={{ fontSize: 18 }}>Shto panelin në iPhone</h2></div>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }}>
            <li>Hape këtë faqe në <b>Safari</b>.</li>
            <li>Shtyp butonin <b>Share</b> <span aria-hidden="true">(katrori me shigjetë ↑)</span> poshtë ekranit.</li>
            <li>Zgjidh <b>“Add to Home Screen”</b>, pastaj <b>Add</b>.</li>
          </ol>
          <p className="small" style={{ margin: 0 }}>Ikona “1% ADMIN” del në ekranin kryesor dhe paneli hapet si aplikacion, pa shiritin e shfletuesit.</p>
          <button type="button" className="btn" onClick={() => setHelp(false)} style={{ minHeight: 44 }}>Në rregull</button>
        </div>
      </div>
    )}
  </>);
}
