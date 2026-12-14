export const RANK_COLOR: Record<string, string> = { BRONZE: '#C08457', SILVER: '#2B3A57', GOLD: '#0B8BD9', PLATINUM: '#0EA5E9', DIAMOND: '#1E5EFF', LEGEND: '#1E5EFF' };

export function RankBadge({ rank, size = 'md' }: { rank: string; size?: 'md' | 'lg' }) {
  return <span className="aff-badge" style={{ color: RANK_COLOR[rank], fontSize: size === 'lg' ? 22 : 15 }}><i style={{ background: `linear-gradient(145deg, ${RANK_COLOR[rank]}, #EEF3FC)`, width: size === 'lg' ? 34 : 22, height: size === 'lg' ? 34 : 22 }} />{rank}</span>;
}
