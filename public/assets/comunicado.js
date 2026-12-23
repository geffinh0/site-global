// Desenho do comunicado, igual na TV, nas miniaturas e na prévia do painel.
const Comunicado = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // {edição} no rodapé vira o mês e o ano em que o comunicado foi feito
  const edition = (day) => { const [y, m] = day.split('-'), n = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' }); return n[0].toUpperCase() + n.slice(1) + '/' + y; };
  function html({ title, text, made, side }, { note = '', today, qr = '' }) {
    const short = String(text || '').length <= 140 && !/\n/.test(String(text).trim()) && !qr;
    return `<div class="com"><div class="com-t"><span>${esc(title)}</span></div><div class="com-b${short ? ' curto' : ''}${qr && side ? ' q-' + side : ''}"><p>${esc(String(text || '').trim())}</p>${qr ? `<div class="com-q">${qr}Aponte a câmera do celular</div>` : ''}</div>` +
      `<div class="com-f"><img src="/assets/be-care.png" alt="be care"><div>${esc(note.replace(/\{edi[cç][aã]o\}/gi, edition(made || today)))}</div></div></div>`;
  }
  // maior letra que cabe: o título na tarja e o texto na parte branca
  const MIN = 36, MAX = 60; // abaixo de 36 não dá para ler de longe: o texto continua em outra página
  const shrink = (el, max, min, fits) => { let s = max; do el.style.fontSize = s + 'px'; while (!fits() && (s -= 2) >= min); return fits(); };
  const blocks = (list) => list.map((t) => `<span>${esc(t)}</span>`).join('');
  // divide em páginas entre parágrafos; se um parágrafo sozinho não cabe, entre linhas, frases ou palavras
  const CUTS = [[/\n/, '\n'], [/(?<=[.!?;:]) +/, ' '], [/ +/, ' '], [/(?=.)/u, '']];
  function paginate(list, fits) {
    const pages = [[]];
    const add = (t, glue, level) => {
      const page = pages.at(-1), joined = glue === null || !page.length ? [...page, t] : [...page.slice(0, -1), page.at(-1) + glue + t];
      if (fits(joined)) { pages[pages.length - 1] = joined; return; }
      if (fits([t])) { pages.push([t]); return; }
      if (level >= CUTS.length) { pages.push([t]); return; }
      const [cut, g] = CUTS[level];
      t.split(cut).forEach((x, i) => add(x, i ? g : glue, level + 1));
    };
    list.forEach((t) => add(t, null, 0));
    return pages;
  }
  // ajusta cada comunicado, mostra a página pedida e devolve quantas são
  function fit(root, page = 0) {
    let total = 1;
    for (const c of root.querySelectorAll('.com')) {
      if (!c.offsetWidth) continue; // aba escondida: não dá para medir ainda
      const t = c.querySelector('.com-t'), span = t.firstChild, b = c.querySelector('.com-b'), p = b.querySelector('p');
      shrink(span, 56, 26, () => span.offsetHeight <= t.clientHeight - 8);
      const list = (c.dataset.text ??= p.textContent).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean), q = b.querySelector('.com-q'), room = b.clientHeight - 72 - (q && b.classList.contains('q-baixo') ? q.offsetHeight + 24 : 0);
      const fits = (x) => { p.innerHTML = blocks(x); return p.scrollHeight <= room; };
      b.classList.remove('pgs'); b.querySelector('.com-n')?.remove(); total = 1;
      if (shrink(p, MAX, MIN, () => fits(list))) continue;
      b.classList.add('pgs');
      const at = (size) => { p.style.fontSize = size + 'px'; return paginate(list, fits); };
      let size = MIN, pages = at(size); // cresce a letra enquanto não precisar de mais páginas
      for (let s = MIN + 2, next; s <= MAX && (next = at(s)).length <= pages.length; s += 2) { pages = next; size = s; }
      total = pages.length; p.style.fontSize = size + 'px';
      const n = Math.min(page, total - 1);
      p.innerHTML = blocks(pages[n]);
      if (total > 1) b.insertAdjacentHTML('beforeend', `<div class="com-n">${n + 1}/${total}</div>`);
    }
    return total;
  }
  return { html, fit };
})();
