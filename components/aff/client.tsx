'use client';
import { useEffect, useRef, useState } from 'react';

export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(text).catch(() => {}); setOk(true); setTimeout(() => setOk(false), 1600); }}>{ok ? '✓ ' + done : label}</button>;
}
export function ShareButton({ url, label, title }: { url: string; label: string; title: string }) {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(typeof navigator !== 'undefined' && !!navigator.share), []);
  if (!can) return <a className="btn btn-sm" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`} target="_blank" rel="noopener noreferrer">Telegram</a>;
  return <button type="button" className="btn btn-sm" onClick={() => navigator.share({ title, url }).catch(() => {})}>{label}</button>;
}
declare global { interface Window { qrcode?: (t: number, e: string) => { addData: (s: string) => void; make: () => void; createSvgTag: (o: object) => string } } }
export function QrCode({ text, size = 168 }: { text: string; size?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState('');
  useEffect(() => {
    const draw = () => { if (!window.qrcode) return; const q = window.qrcode(0, 'M'); q.addData(text); q.make(); setSvg(q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })); };
    if (window.qrcode) return draw();
    const s = document.createElement('script'); s.src = '/js/qrcode.js'; s.onload = draw; document.head.appendChild(s);
  }, [text]);
  const download = () => {
    const blob = new Blob([svg], { type: 'image/svg+xml' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'referral-qr.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (<div style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
    <div ref={ref} role="img" aria-label="QR code" style={{ width: size, height: size, background: '#fff', borderRadius: 14, padding: 8 }} dangerouslySetInnerHTML={{ __html: svg }} />
    {svg && <button type="button" className="btn btn-sm" onClick={download}>SVG ↓</button>}
  </div>);
}

type Node = { id: number; public_name: string; level: number; joined: string; status: string; sales: number; my_earned: number; qualified: boolean; children: number };
const eur = (c: number) => '€' + (c / 100).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Pema e rrjetit: ngarkon fëmijët vetëm kur hapet një nyje (e shpejtë edhe me mijëra anëtarë). */
export function NetworkTree({ rootName, labels }: { rootName: string; labels: Record<string, string> }) {
  return <ul className="aff-tree" role="tree"><li role="treeitem" aria-expanded="true"><div className="aff-node root"><b>{rootName}</b><span className="small">L0</span></div>
    <Children parent={null} labels={labels} /></li></ul>;
}
function Children({ parent, labels }: { parent: number | null; labels: Record<string, string> }) {
  const [rows, setRows] = useState<Node[] | null>(null); const [page, setPage] = useState(1); const [more, setMore] = useState(false); const [err, setErr] = useState(false);
  useEffect(() => {
    fetch(`/api/aff/tree?parent=${parent ?? ''}&page=${page}`, { cache: 'no-store' }).then((r) => r.ok ? r.json() : Promise.reject())
      .then((d) => { setRows((p) => (page === 1 ? d.rows : [...(p || []), ...d.rows])); setMore(d.more); }).catch(() => setErr(true));
  }, [parent, page]);
  if (err) return <div className="small" style={{ padding: 8 }}>—</div>;
  if (!rows) return <div className="aff-skel" aria-busy="true" />;
  if (!rows.length) return <div className="small" style={{ padding: '6px 0 6px 24px' }}>{labels.none}</div>;
  return (<ul role="group">{rows.map((n) => <TreeNode key={n.id} n={n} labels={labels} />)}
    {more && <li><button type="button" className="btn btn-sm" onClick={() => setPage(page + 1)}>{labels.more}</button></li>}</ul>);
}
function TreeNode({ n, labels }: { n: Node; labels: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const can = n.children > 0 && n.level < 3;
  return (<li role="treeitem" aria-expanded={can ? open : undefined}>
    <div className="aff-node">
      {can ? <button type="button" className="aff-tog" aria-label={labels.expand} onClick={() => setOpen(!open)}>{open ? '−' : '+'}</button> : <span className="aff-tog off" />}
      <b>{n.public_name}</b><span className={`b ${n.qualified ? 'b-green' : n.status === 'ACTIVE' ? 'b-blue' : 'b-gray'}`}>{n.qualified ? labels.qualified : n.status === 'ACTIVE' ? labels.active : labels.inactive}</span>
      <span className="small">L{n.level} · {n.joined} · {n.sales} {labels.sales}{n.my_earned ? ` · ${eur(n.my_earned)}` : ''}{can ? ` · ${n.children} ↓` : ''}</span>
    </div>
    {open && <Children parent={n.id} labels={labels} />}
  </li>);
}

/** Fushë skedari që e refuzon menjëherë në shfletues një skedar shumë të madh, me mesazh të qartë. */
export function FileField({ id, name, accept, maxMb = 5, required, label }: { id?: string; name: string; accept: string; maxMb?: number; required?: boolean; label?: string }) {
  const [err, setErr] = useState('');
  return (<div style={{ display: 'grid', gap: 6 }}>
    <input id={id} name={name} type="file" accept={accept} required={required} onChange={(e) => {
      const f = e.currentTarget.files?.[0];
      const bad = !!f && f.size > maxMb * 1024 * 1024;
      e.currentTarget.setCustomValidity(bad ? `Max ${maxMb} MB` : '');
      setErr(bad ? (label || `The file is too large (${(f!.size / 1048576).toFixed(1)} MB). Maximum ${maxMb} MB — take a smaller photo or compress it.`) : '');
      if (bad) e.currentTarget.value = '';
    }} />
    {err && <div className="alert" role="alert" style={{ margin: 0 }}>{err}</div>}
  </div>);
}
