import http from 'http';
let txs = []; let n = 0; const log = []; const mail = [];
http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => b += c); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/_settx')) { txs = JSON.parse(b); return res.end('{"ok":true}'); }
    if (req.url.startsWith('/_mail')) { return res.end(JSON.stringify(mail.splice(0))); }
    if (req.url.startsWith('/resend/emails')) { mail.push({ kind: 'email', ...JSON.parse(b) }); return res.end(JSON.stringify({ id: 'em_' + (++n) })); }
    if (req.url.startsWith('/tg/bot')) {
      const method = req.url.split('/').pop(); let body = {}; try { body = JSON.parse(b); } catch (e) {}
      if (method === 'sendMessage') mail.push({ kind: 'tg', chat_id: String(body.chat_id), text: body.text });
      return res.end(JSON.stringify({ ok: true, result: { message_id: ++n, message_thread_id: 77, username: 'ggtestbot' } }));
    }
    if (req.url.startsWith('/_log')) { return res.end(JSON.stringify(log.splice(0))); }
    if (req.url.startsWith('/whop/products')) { log.push({ product: JSON.parse(b) }); return res.end(JSON.stringify({ id: 'prod_mock' + (++n) })); }
    if (req.url.startsWith('/whop/checkout_configurations')) {
      const body = JSON.parse(b); log.push({ whop: body, auth: req.headers.authorization });
      if (!body.variant_id && !body.variant) { res.statusCode = 400; return res.end(JSON.stringify({ error: { message: 'variant_id is required for payment mode' } })); }
      n++; return res.end(JSON.stringify({ id: 'ch_test' + n, purchase_url: 'https://whop.com/checkout/ch_test' + n + '/' }));
    }
    if (req.url.startsWith('/tron/v1/accounts/')) {
      log.push({ tron: req.url });
      const addr = req.url.split('/')[4];
      return res.end(JSON.stringify({ data: txs.filter((t) => t.to === addr), success: true }));
    }
    res.statusCode = 404; res.end('{}');
  });
}).listen(3998, () => console.log('mock pay on 3998'));
