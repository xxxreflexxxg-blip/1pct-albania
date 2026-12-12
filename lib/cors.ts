export function corsHeaders(origin: string | null) {
  // parazgjedhur: vetëm faqja jonë (same-origin). Për domain-e të tjera: PUBLIC_ORDER_ORIGINS=https://a.com,https://b.com
  const allowed = (process.env.PUBLIC_ORDER_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes('*') || (origin && allowed.includes(origin));
  return {
    'Access-Control-Allow-Origin': ok ? (allowed.includes('*') ? '*' : origin!) : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}
