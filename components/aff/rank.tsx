export const RANK_COLOR: Record<string, string> = { BRONZE: '#C08457', SILVER: '#C9CED6', GOLD: '#E9B949', PLATINUM: '#9FD8E0', DIAMOND: '#8EC2FF', LEGEND: '#FF6B72' };

export function RankBadge({ rank, size = 'md' }: { rank: string; size?: 'md' | 'lg' }) {
  return <span className="aff-badge" style={{ color: RANK_COLOR[rank], fontSize: size === 'lg' ? 22 : 15 }}><i style={{ background: `linear-gradient(145deg, ${RANK_COLOR[rank]}, #1a1a1a)`, width: size === 'lg' ? 34 : 22, height: size === 'lg' ? 34 : 22 }} />{rank}</span>;
}
