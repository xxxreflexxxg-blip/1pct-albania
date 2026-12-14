// Grafikë SVG pa librari të jashtme (render në server, me etiketa të lexueshme për çdo vlerë).
export function BarChart({ data, fmt, height = 180, color = '#0B8BD9', empty }: { data: { label: string; value: number }[]; fmt: (v: number) => string; height?: number; color?: string; empty: string }) {
  if (!data.length || data.every((d) => d.value === 0)) return <div className="aff-empty">{empty}</div>;
  const max = Math.max(...data.map((d) => d.value), 1), w = 640, pad = 28, bw = Math.min(44, Math.max(4, (w - pad * 2) / data.length - 4));
  const off = Math.max(0, (w - pad * 2 - data.length * (bw + 4)) / 2);
  return (<svg viewBox={`0 0 ${w} ${height + 34}`} className="aff-chart" role="img" aria-label="chart">
    <line x1={pad} x2={w - pad} y1={height} y2={height} stroke="#DCE5F3" />
    {data.map((d, i) => { const h = Math.round((d.value / max) * (height - 16)); const x = pad + off + i * (bw + 4);
      return (<g key={i}><rect x={x} y={height - h} width={bw} height={h} rx={3} fill={color} opacity={0.9}><title>{`${d.label}: ${fmt(d.value)}`}</title></rect>
        {(data.length <= 14 || i % Math.ceil(data.length / 10) === 0) && <text x={x + bw / 2} y={height + 16} textAnchor="middle" fontSize="10" fill="#7887A0">{d.label.slice(5)}</text>}</g>); })}
    <text x={pad} y={12} fontSize="11" fill="#566684">{fmt(max)}</text>
  </svg>);
}
