import { INSTALL_LABEL, METHOD_LABEL, PAY_LABEL } from '@/lib/format';

export function PayBadge({ s, m }: { s: string; m?: string }) {
  const c = s === 'PAID' ? 'b-green' : s === 'PENDING' ? 'b-gold' : 'b-red';
  const label = m === 'FREE' ? (s === 'PAID' ? 'Verifikuar' : s === 'PENDING' ? 'Pa verifikuar' : PAY_LABEL[s]) : PAY_LABEL[s];
  return <span className={'b ' + c}>{label || s}</span>;
}
export function InstallBadge({ s }: { s: string }) {
  const c = s === 'DONE' ? 'b-green' : s === 'IN_PROGRESS' ? 'b-blue' : 'b-gold';
  return <span className={'b ' + c}>{INSTALL_LABEL[s] || s}</span>;
}
export function MethodBadge({ m, n }: { m: string; n?: string | null }) {
  return <span className="b b-gray">{m === 'CRYPTO' && n ? 'USDT ' + n : METHOD_LABEL[m] || m}</span>;
}
export function Tg({ v, linked }: { v: string; linked?: boolean }) {
  const u = v.startsWith('@') ? v.slice(1) : null;
  return (
    <span className="row" style={{ gap: 6 }}>
      {u ? <a href={`https://t.me/${u}`} target="_blank" rel="noopener">{v}</a> : <span>{v}</span>}
      {linked && <span className="b b-blue" title="Klienti e ka hapur botin">BOT</span>}
    </span>
  );
}
