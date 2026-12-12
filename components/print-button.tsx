'use client';
import { useEffect } from 'react';

export default function PrintButton({ auto = false }: { auto?: boolean }) {
  useEffect(() => { if (auto) { const t = setTimeout(() => window.print(), 600); return () => clearTimeout(t); } }, [auto]);
  return <button type="button" className="np" onClick={() => window.print()} style={{ padding: '10px 18px', borderRadius: 999, border: '1px solid #ccc', background: '#111', color: '#fff', font: '600 14px Inter, sans-serif', cursor: 'pointer' }}>Ruaj si PDF / Printo</button>;
}
