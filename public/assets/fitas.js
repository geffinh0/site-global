// Fitas da campanha: os modelos da galeria e quais aparecem hoje. Usado pelo servidor, pela TV e pelo painel.
const Fitas = (() => {
  const mix = (hex, to, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
  const light = (hex) => [1, 3, 5].reduce((s, i, n) => s + parseInt(hex.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][n], 0) > 215;
  // fita feita de um traço só; cor muito clara ganha um contorno para não sumir no branco
  const line = (d, w, c, pale) => (pale ? `<path d="${d}" stroke="${pale}" stroke-width="${w + 4}"/>` : '') + `<path d="${d}" stroke="${c}" stroke-width="${w}"/>`;
  const lines = (html) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${html}</g>`;
  const solid = (html, pale) => (pale ? `<g stroke="${pale}" stroke-width="2.5" stroke-linejoin="round">${html}</g>` : html);
  const LACO = 'M20 88 58 38C67 24 61 11 50 11S33 24 42 38L80 88';
  const CORACAO = 'M28 90 71 47C88 29 65 5 50 27 35 5 12 29 29 47L72 90';

  // c = cor escolhida, d = tom mais escuro (as dobras), p = cor do contorno, só quando a escolhida é muito clara
  const MODELS = {
    laco: ['Laço', (c, d, p) => solid(`<path d="M50 8c-15 0-23 11-19 25 4 13 26 35 41 57l13-9C70 60 46 38 43 28c-2-6 2-10 7-10s9 4 7 10C54 38 30 60 15 81l13 9c15-22 37-44 41-57C73 19 65 8 50 8z" fill="${c}"/><path d="M50 47c-9 10-23 23-35 34l13 9c9-13 20-26 29-36z" fill="${d}"/>`, p)],
    fino: ['Laço fino', (c, d, p) => lines(line(LACO, 7, c, p))],
    friso: ['Laço com friso', (c, d, p) => lines(line(LACO, 15, c, p) + `<path d="${LACO}" stroke="${p || '#fff'}" stroke-width="2.5"/>`)],
    coracao: ['Laço coração', (c, d, p) => lines(line(CORACAO, 10, c, p))],
    presente: ['Laço de presente', (c, d, p) => solid(`<path d="M46 50 28 88l12-3 7 9 7-40zM54 50l18 38-12-3-7 9-7-40z" fill="${d}"/><path d="M50 44C38 22 14 16 9 26c-4 8-4 26 1 33 7 8 30 1 40-15zM50 44c12-22 36-28 41-18 4 8 4 26-1 33-7 8-30 1-40-15z" fill="${c}"/><rect x="41" y="34" width="18" height="21" rx="6" fill="${d}"/>`, p)],
    roseta: ['Roseta', (c, d, p) => solid(`<path d="M36 56 26 94l13-6 8 8 6-34zM64 56l10 38-13-6-8 8-6-34z" fill="${d}"/><path d="${[...Array(24)].map((_, i) => { const a = i * Math.PI / 12, r = i % 2 ? 29 : 34; return `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(38 + r * Math.sin(a)).toFixed(1)}`; }).join('')}z" fill="${c}" stroke="${p || c}" stroke-width="2" stroke-linejoin="round"/>`, p) + `<circle cx="50" cy="38" r="19" fill="none" stroke="${p || '#fff'}" stroke-width="2.5"/>`],
    marcador: ['Marcador', (c, d, p) => solid(`<path d="M30 8h40v84L50 75 30 92z" fill="${c}"/><path d="M30 8h40v9H30z" fill="${d}"/>`, p)],
    faixa: ['Faixa', (c, d, p) => solid(`<path d="M4 42h22v30H4l9-15zM96 42H74v30h22l-9-15z" fill="${d}"/><path d="M16 31h68v31H16z" fill="${c}"/>`, p)],
  };
  // pinheirinho com neve nos galhos. Na TV, traz também a neve caindo no topo
  MODELS.natal = ['Natal, com neve', (c, d, p) => solid(`<path d="M44 80h12v14H44z" fill="#8A5A3C"/><path d="M50 40 82 82H18z" fill="${d}"/><path d="M50 26 76 62H24z" fill="${c}"/><path d="M50 14 69 42H31z" fill="${d}"/>`, p)
    + '<path d="M31 42c4 3.5 7-1.5 11 1.5s6 1 9-.5 6 2.5 9-1 5 1 9 0l-4-6H35zM24 62c5 4 8-1.5 13 1.5s9 1 13-.5 9 3 13-1 7 1.5 13 .5l-4.5-6h-43zM18 82c6 4.5 10-1.5 16 1.5s10 1 15-.5 11 3 16-1 9 2 17 0l-4.5-6h-55z" fill="#fff" stroke="#C3D2DE" stroke-width="1.5" stroke-linejoin="round"/><path d="M50 3l3.2 6.7 7.3 1-5.3 5.1 1.3 7.3-6.5-3.5-6.5 3.5 1.3-7.3-5.3-5.1 7.3-1z" fill="#F6B70E"/>'];
  const snows = (list) => list.some((f) => f.model === 'natal');
  const isColor = (c) => /^#[0-9a-f]{6}$/i.test(c);
  // ícone enviado pelo painel: o modelo guarda o nome do arquivo ("icone:icone-1a2b.png")
  const file = (model) => /^icone:(icone-[0-9a-f]+\.png)$/.exec(model)?.[1] || '';
  function svg(model, color, size) {
    if (file(model)) return `<img src="/uploads/${file(model)}" alt="" style="height:${size}px;max-width:${size * 1.5}px">`;
    const c = isColor(color) ? color : '#D8232A', pale = light(c);
    return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${(MODELS[model] || MODELS.laco)[1](c, mix(c, 0, pale ? 0.12 : 0.28), pale && mix(c, 0, 0.38))}</svg>`;
  }
  // cabem duas ao lado do logo: ficam as que começaram por último
  const active = (list, today) => (list || []).filter((f) => f.start <= today && f.end >= today).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 2);
  return { models: Object.entries(MODELS).map(([id, [name]]) => ({ id, name })), has: (id) => Object.hasOwn(MODELS, id), isColor, file, svg, active, snows };
})();
if (typeof module !== 'undefined') module.exports = Fitas;
