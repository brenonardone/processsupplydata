/* Liga esta página ao app: toda chamada a /api/... é respondida pelo próprio
   app (src/api.ts), a partir dos dados guardados neste navegador. */
(function () {
  if (window.__EXPORT__) return; // arquivo solto: os dados já vêm embutidos
  var app = null;
  try { for (var w = window; w !== w.parent && !app;) { w = w.parent; app = w.__API__ || null; } } catch (e) { /* fora do app */ }
  if (!app) { location.replace(new URL(document.currentScript.dataset.inicio || '../index.html', location.href)); return; }

  function tipo(a) { return { 'Content-Type': a.tipo, 'Content-Disposition': (a.baixar ? 'attachment' : 'inline') + '; filename="' + a.nome + '"' }; }
  var original = window.fetch.bind(window);
  window.fetch = async function (alvo, op) {
    var url = typeof alvo === 'string' ? alvo : alvo.url;
    if (url.indexOf('/api/') !== 0) return original(alvo, op);
    op = op || {};
    var pedido = { metodo: (op.method || 'GET').toUpperCase(), url: url }, corpo = op.body;
    if (corpo instanceof FormData) {
      var arq = null;
      corpo.forEach(function (v) { if (v instanceof Blob) arq = v; });
      if (arq) pedido.arquivo = { nome: arq.name, dados: await arq.arrayBuffer() };
    } else if (typeof corpo === 'string') pedido.corpo = JSON.parse(corpo);
    var r = await app(pedido);
    return r.arquivo ? new Response(r.arquivo.dados, { status: r.status, headers: tipo(r.arquivo) })
      : new Response(JSON.stringify(r.json === undefined ? null : r.json), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  };

  function avisar(msg) { (window.top.__AVISO__ || window.alert)(msg); }
  /* links que apontam para a API: baixam o arquivo ou abrem numa aba nova */
  document.addEventListener('click', async function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="/api/"]');
    if (!a || ev.defaultPrevented) return;
    ev.preventDefault();
    var nova = a.target === '_blank' ? window.open('', '_blank') : null; // antes do await: o navegador só libera no clique
    try {
      var res = await window.fetch(a.getAttribute('href'));
      if (!res.ok) throw new Error((await res.json()).error || 'Não consegui gerar o arquivo.');
      var url = URL.createObjectURL(await res.blob());
      if (nova) nova.location.href = url;
      else {
        var l = document.createElement('a');
        l.href = url; l.download = (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition')) || [])[1] || 'arquivo';
        document.body.appendChild(l); l.click(); l.remove();
      }
      setTimeout(function () { URL.revokeObjectURL(url); }, 600000);
    } catch (e) { if (nova) nova.close(); avisar(e.message); }
  });
})();
