// Faz a TV abrir e continuar passando sem internet. Vale só para /tv, não para o painel.
const TELA = 'tela-v1', MIDIA = 'midia-v1';

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const css = await (await fetch('/assets/fonts.css')).text();
  const fontes = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => '/assets/' + m[1]);
  const tela = await caches.open(TELA);
  await tela.addAll(['/tv', '/assets/fonts.css', '/assets/qrcode.js', '/assets/horario.js', '/assets/fitas.js?2', '/assets/dicas.js',
    '/assets/arte.js', '/assets/arte.css', '/assets/comunicado.js?2', '/assets/comunicado.css?2', '/assets/comunicado-topo.jpg', '/assets/be-care.png',
    '/assets/logo-texto.png', '/assets/marcas.png', '/assets/simbolo.png', ...fontes]);
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== TELA && k !== MIDIA) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname === '/tv') e.respondWith(pagina());
  else if (url.pathname.startsWith('/assets/')) e.respondWith(arquivo(e));
  else if (url.pathname.startsWith('/uploads/')) e.respondWith(midia(e.request, url.pathname));
});

// a página vem sempre do servidor; a cópia só entra se ele não responder
async function pagina() {
  const tela = await caches.open(TELA);
  try {
    const r = await fetch('/tv', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (r.ok) { await tela.put('/tv', r.clone()); return r; }
  } catch {}
  return (await tela.match('/tv')) || Response.error();
}

// logos e fontes: responde com a cópia e atualiza por trás
async function arquivo(e) {
  const tela = await caches.open(TELA), copia = await tela.match(e.request.url);
  const nova = fetch(e.request.url).then(async (r) => { if (r.ok) await tela.put(e.request.url, r.clone()); return r; });
  if (!copia) return nova;
  e.waitUntil(nova.catch(() => {}));
  return copia;
}

// vídeos e fotos já guardados no aparelho (o navegador pede o vídeo em pedaços)
async function midia(req, path) {
  const copia = await (await caches.open(MIDIA)).match(path);
  if (!copia) return fetch(req);
  const m = (req.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return copia;
  const blob = await copia.blob(), size = blob.size;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(blob.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': copia.headers.get('Content-Type') || 'video/mp4', 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1),
  } });
}
