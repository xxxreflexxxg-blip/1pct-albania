import type { Giveaway, Prize } from '@/lib/giveaways';
import { FileField } from '@/components/aff/client';
import { saveGiveaway } from './actions';
import { PrizesEditor } from './client';

const local = (v: string | null) => {
  if (!v) return '';
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(v));
  const g = (t: string) => p.find((x) => x.type === t)?.value || '00';
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}`;
};
export const DEFAULT_RULES = `1. Entry is free. No purchase is necessary.
2. One entry per person: one email address and one Telegram username per giveaway.
3. Each valid entry receives one ticket. All tickets have an equal chance.
4. The winner is selected at random by our server when the draw takes place.
5. Duplicate, fake or automated entries may be disqualified.
6. The winner is contacted via Telegram and must claim the prize within the claim period. Otherwise a new winner may be drawn.
7. The prize cannot be exchanged for cash.`;
export const DEFAULT_PRIVACY = `We use your name, email address and Telegram username only to run this giveaway and contact the winner. Your email is never shown publicly. The winner is announced with first name, a partly hidden Telegram username and the ticket number.`;
export const STATUS_UI: Record<string, [string, string]> = {
  DRAFT: ['Draft', 'b-gray'], ACTIVE: ['Aktiv', 'b-green'], PAUSED: ['Pauzë', 'b-gold'], CLOSED: ['Mbyllur', 'b-blue'], COMPLETED: ['Përfunduar', 'b-gold'], ARCHIVED: ['Arkivuar', 'b-gray'],
};
const ERR: Record<string, string> = { title: 'Titulli duhet të ketë të paktën 3 shkronja.', prize: 'Shto të paktën një dhuratë.', value: 'Vlera e një dhurate nuk është e saktë.', too_many: 'Maksimumi 50 dhurata dhe 1000 fitues.', date: 'Data nuk është e saktë.', dates: 'Data e mbarimit duhet të jetë pas fillimit.', banner_size: 'Fotoja kalon 5 MB.', banner_type: 'Fotoja duhet të jetë JPG, PNG, WEBP ose GIF.', slug: 'Ky link (slug) përdoret nga një giveaway tjetër.' };

export function GiveawayForm({ g, err, prizes = [], locked = false }: { g?: Giveaway | null; err?: string; prizes?: Prize[]; locked?: boolean }) {
  return (
    <form action={saveGiveaway} className="form" id="edit" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
      {err && ERR[err] && <div className="alert" style={{ gridColumn: '1 / -1', margin: 0 }}>{ERR[err]}</div>}
      {g && <input type="hidden" name="id" value={g.id} />}
      <div style={{ gridColumn: '1 / -1' }}><label htmlFor="gt">Titulli</label><input id="gt" name="title" required maxLength={140} defaultValue={g?.title ?? ''} placeholder="p.sh. Fito një GG BOT 10 falas" /></div>
      <div style={{ gridColumn: '1 / -1' }}><label>Dhuratat</label>
        <PrizesEditor locked={locked} initial={prizes.map((p) => ({ name: p.name, quantity: p.quantity, value: p.value_cents == null ? '' : (p.value_cents / 100).toString() }))} /></div>
      <details style={{ gridColumn: '1 / -1' }}>
        <summary className="small" style={{ cursor: 'pointer' }}>Më shumë opsione (foto, data e mbarimit, përshkrimi, rregullat…)</summary>
        <div className="form" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
          <div><label htmlFor="gea">Mbaron më (opsionale)</label><input id="gea" name="ends_at" type="datetime-local" defaultValue={local(g?.ends_at ?? null)} /></div>
          <div style={{ gridColumn: '1 / -1' }}><label htmlFor="gb">Foto / banner (opsionale)</label>
            <FileField id="gb" name="banner" accept="image/jpeg,image/png,image/webp,image/gif" />
            {g?.banner_mime && <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, fontWeight: 500 }}><input type="checkbox" name="remove_banner" style={{ width: 18, minHeight: 18 }} /> Hiq foton aktuale</label>}</div>
          <div style={{ gridColumn: '1 / -1' }}><label htmlFor="gd">Përshkrimi</label><textarea id="gd" name="prize_description" rows={3} maxLength={4000} defaultValue={g?.prize_description ?? ''} /></div>
          <div><label htmlFor="gs">Linku: /giveaways/…</label><input id="gs" name="slug" maxLength={60} defaultValue={g?.slug ?? ''} placeholder="krijohet vetë nga titulli" /></div>
          <div><label htmlFor="gsa">Fillon më</label><input id="gsa" name="starts_at" type="datetime-local" defaultValue={local(g?.starts_at ?? null)} /></div>
          <div><label htmlFor="gc">Ditë për marrjen e dhuratës</label><input id="gc" name="claim_days" type="number" min={1} max={365} defaultValue={g?.claim_days ?? 7} /></div>
          <div style={{ gridColumn: '1 / -1' }}><label htmlFor="gr">Rregullat</label><textarea id="gr" name="rules" rows={7} maxLength={12000} defaultValue={g?.rules ?? DEFAULT_RULES} /></div>
          <div style={{ gridColumn: '1 / -1' }}><label htmlFor="gpn">Njoftimi i privatësisë</label><textarea id="gpn" name="privacy_notice" rows={3} maxLength={6000} defaultValue={g?.privacy_notice ?? DEFAULT_PRIVACY} /></div>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" name="show_countdown" defaultChecked={g ? g.show_countdown : true} style={{ width: 18, minHeight: 18 }} /> Shfaq numërimin mbrapsht</label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" name="require_email_verification" defaultChecked={g?.require_email_verification ?? false} style={{ width: 18, minHeight: 18 }} /> Kërko konfirmimin e email-it</label>
        </div>
      </details>
      {!g && <label style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, alignItems: 'center', fontWeight: 600 }}><input type="checkbox" name="start_now" defaultChecked style={{ width: 18, minHeight: 18 }} /> Nise menjëherë (shfaqet në faqe dhe pranon pjesëmarrës)</label>}
      <div style={{ gridColumn: '1 / -1' }}><button className="btn btn-red" style={{ minHeight: 46, padding: '0 22px' }}>{g ? 'Ruaj ndryshimet' : 'Krijo giveaway'}</button></div>
    </form>
  );
}

/** Një etiketë e vetme, e kuptueshme, për gjendjen e giveaway-t. */
export function humanStatus(g: Pick<Giveaway, 'status' | 'published' | 'starts_at' | 'ends_at'>, phase: string): [string, string] {
  const hidden = !g.published && g.status !== 'DRAFT' ? ' · i fshehur' : '';
  if (g.status === 'DRAFT') return ['Draft · nuk shihet', 'b-gray'];
  if (g.status === 'COMPLETED') return ['🏆 Përfunduar' + hidden, 'b-gold'];
  if (g.status === 'ARCHIVED') return ['Arkivuar', 'b-gray'];
  if (g.status === 'PAUSED') return ['Në pauzë' + hidden, 'b-gold'];
  if (phase === 'UPCOMING') return ['Nis së shpejti' + hidden, 'b-blue'];
  if (phase === 'CLOSED') return ['Mbyllur · gati për short' + hidden, 'b-blue'];
  return ['● Live · pranon pjesëmarrës' + hidden, 'b-green'];
}
