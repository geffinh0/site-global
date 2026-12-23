// QR code e contagem por cima de fotos e vídeos: onde ficam, como são e o modelo em branco para o marketing.
// O mesmo cálculo vale na TV, na prévia do painel e no modelo, sempre em 1080x1350.
const Arte = (() => {
  const W = 1080, H = 1350, SIDE = 40, TOP = 40, BOTTOM = 76, AIR = 16;
  const ROWS = { t: 'em cima', m: 'no meio', b: 'embaixo' }, COLS = { l: 'à esquerda', c: 'no centro', r: 'à direita' };
  const CELLS = Object.keys(ROWS).flatMap((r) => Object.keys(COLS).map((c) => r + c));
  const STYLES = { cartao: { name: 'Cartão', w: 300, h: 300 }, faixa: { name: 'Faixa', w: 1000, h: 150 }, numero: { name: 'Só o número', w: 420, h: 380 } };
  const COLORS = { branco: 'Branco', vermelho: 'Vermelho', escuro: 'Escuro' };
  const QR = { w: 264, h: 306 };
  const isDate = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x || '');

  const where = (p, wide) => (wide ? ROWS[p[0]] : p === 'mc' ? 'no centro' : `${ROWS[p[0]]}, ${COLS[p[1]]}`);
  const box = ({ w, h }, p) => ({ w, h, x: { l: SIDE, c: (W - w) / 2, r: W - SIDE - w }[p[1]], y: { t: TOP, m: (H - h) / 2, b: H - BOTTOM - h }[p[0]] });
  const qrBox = (a) => box(QR, a.qr);
  const countBox = (a) => box(STYLES[a.style], a.style === 'faixa' ? a.pos[0] + 'c' : a.pos);
  const hit = (a, b) => a.x < b.x + b.w + AIR && b.x < a.x + a.w + AIR && a.y < b.y + b.h + AIR && b.y < a.y + a.h + AIR;
  const clash = (a) => hit(qrBox(a), countBox(a));
  // só valores conhecidos; se os dois caírem no mesmo lugar, a contagem vai para o primeiro lugar livre
  function clean(a) {
    a = a && typeof a === 'object' ? a : {};
    const ok = (x, list, def) => (list.includes(x) ? x : def);
    const out = { qr: ok(a.qr, CELLS, 'br'), count: isDate(a.count) ? a.count : '', pos: ok(a.pos, CELLS, 'tl'), style: ok(a.style, Object.keys(STYLES), 'cartao'), color: ok(a.color, Object.keys(COLORS), 'branco') };
    if (clash(out)) out.pos = CELLS.find((p) => !clash({ ...out, pos: p }));
    return out;
  }

  const at = (b) => `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
  // qr: o desenho do código (svg) ou ''; days: quantos dias faltam, ou null para não mostrar
  function html(a, { qr = '', days = null }) {
    a = clean(a);
    const count = days === null || days < 0 ? '' : days < 2 ? `<small>É</small><b class="w">${days ? 'amanhã!' : 'hoje!'}</b>` : `<small>Faltam</small><b${days > 99 ? ' class="l"' : ''}>${days}</b><small>dias</small>`;
    return (count ? `<div class="arte-ct ${a.style} ${a.color}" style="${at(countBox(a))}">${count}</div>` : '') +
      (qr ? `<div class="arte-qr" style="${at(qrBox(a))}">${qr}<span>Aponte a câmera do celular</span></div>` : '');
  }

  // o modelo: em branco o que a TV vai cobrir, com uma folga em volta
  function model(canvas, a, { qr, count }) {
    a = clean(a); canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d'), font = (px, w = 600) => { g.font = `${w} ${px}px Montserrat, Arial, sans-serif`; };
    const text = (t, x, y, px, color, w) => { font(px, w); g.fillStyle = color; g.fillText(t, x, y); };
    g.fillStyle = '#D5DADD'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = '#8A949B'; g.lineWidth = 2; g.setLineDash([10, 10]); g.strokeRect(20, 20, W - 40, H - 72);
    const zones = [qr && { ...qrBox(a), t: 'QR code' }, count && { ...countBox(a), t: 'Contagem dos dias' }].filter(Boolean);
    const row = ['m', 't', 'b'].find((r) => !zones.some((z) => hit(z, box({ w: 420, h: 160 }, r + 'c'))));
    if (row) { const b = box({ w: 420, h: 160 }, row + 'c'), y = b.y + 80; text('Sua arte aqui', W / 2, y - 22, 46, '#5B636A', 700); text('1080 × 1350 px', W / 2, y + 28, 28, '#5B636A', 500); }
    for (const z of zones) {
      g.beginPath(); g.roundRect(z.x - AIR, z.y - AIR, z.w + AIR * 2, z.h + AIR * 2, 28); g.fillStyle = '#fff'; g.fill();
      g.strokeStyle = '#EF292A'; g.lineWidth = 4; g.setLineDash([14, 10]); g.stroke();
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
      if (z.w < 320 && z.t.length > 10) { text('Contagem', cx, cy - 44, 38, '#C81F21', 700); text('dos dias', cx, cy, 38, '#C81F21', 700); } else text(z.t, cx, cy - 20, 38, '#C81F21', 700);
      text('deixe livre', cx, cy + (z.h < 200 ? 28 : 44), 26, '#5B636A', 500);
    }
    text(zones.length ? 'Nada importante no branco nem fora do tracejado' : 'Nada importante fora do tracejado', W / 2, H - 26, 24, '#5B636A', 500);
    return canvas;
  }
  const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fileName = (a, { qr, count }) => { a = clean(a); return slug(['modelo', qr && 'qr ' + where(a.qr), count && `contagem ${STYLES[a.style].name} ${where(a.pos, a.style === 'faixa')}`].filter(Boolean).join(' ')) + '.png'; };
  return { CELLS, STYLES, COLORS, clean, clash, where, html, model, fileName };
})();
if (typeof module !== 'undefined') module.exports = Arte;
