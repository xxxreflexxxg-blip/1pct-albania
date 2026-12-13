/* 1% Albania — linket e partnerëve: ?ref=KODI (&c=fushata &p=produkti). Regjistrohet vetëm në dritaren kryesore
   (jo në iframe) dhe parametri hiqet nga adresa pa ridrejtim. Asnjë cookie nuk vendoset pa klikimin e vizitorit në link. */
(function () {
  try {
    var u = new URL(location.href), code = u.searchParams.get('ref');
    if (!code || window.top !== window.self || !/^[A-Za-z0-9]{3,20}$/.test(code)) return;
    var body = { code: code, top: true, landing: location.pathname };
    if (u.searchParams.get('c')) body.c = u.searchParams.get('c');
    if (u.searchParams.get('p')) body.p = u.searchParams.get('p');
    if (document.referrer) body.ref = document.referrer.slice(0, 300);
    fetch('/api/aff/click', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(function () {});
    ['ref', 'c', 'p'].forEach(function (k) { u.searchParams.delete(k); });
    history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
  } catch (e) {}
})();
