export function corsHeaders(origin: string | null) {
  const allowed = (process.env.PUBLIC_ORDER_ORIGINS || '*').split(',').map((s) => s.trim());
  const ok = allowed.includes('*') || (origin && allowed.includes(origin));
  return {
    'Access-Control-Allow-Origin': ok ? (allowed.includes('*') ? '*' : origin!) : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}
