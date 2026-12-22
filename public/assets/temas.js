// Temas de época: cores, desenho, enfeites, mensagem e datas sugeridas. Usado pelo servidor, pela TV e pelo painel.
const Temas = (() => {
  const iso = (d) => d.toISOString().slice(0, 10);
  const day = (y, m, d) => iso(new Date(Date.UTC(y, m - 1, d)));
  const plus = (date, n) => iso(new Date(Date.parse(date) + n * 86400000));
  const month = (m) => (y) => [day(y, m, 1), day(y, m + 1, 0)];
  const fixed = (m1, d1, m2, d2) => (y) => [day(y, m1, d1), day(y + (m2 < m1 ? 1 : 0), m2, d2)];
  const secondSunday = (y, m) => { const w = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return day(y, m, 8 + ((7 - w) % 7)); };
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return day(y, Math.floor(n / 31), (n % 31) + 1);
  }

  // cores: [destaque, destaque escuro, fundo claro→escuro (3), fundo suave, texto sobre o fundo, enfeites (3)]
  const pal = (red, dark, g1, g2, g3, soft, on, p1, p2, p3) => ({ red, dark, g1, g2, g3, soft, on, p1, p2, p3 });
  const W = '#fff';
  const AMARELO = pal('#8A5A00', '#6B4500', '#FFDC52', '#FBC61B', '#EFA900', '#FFF4CC', '#3A2700', '#fff', '#B87900', '#FFF1B0');
  const ROSA = pal('#C92A6B', '#A31F55', '#E8578F', '#D23A78', '#9E1F53', '#FCE7F0', W, '#FFC4DA', '#8A1746', '#FFE3A3');
  const AZUL = pal('#1B62B5', '#134A8B', '#3C8BE0', '#1F6CC4', '#12467F', '#E5F0FC', W, '#BBDCFF', '#0E3A6B', '#FFE08A');
  const ROXO = pal('#7038A8', '#552A82', '#9A5BD6', '#7A3FB5', '#4C2378', '#F1E8FA', W, '#DDC2F5', '#3E1B63', '#FFD66B');
  const VERMELHO = pal('#D01F27', '#A8161D', '#EE3B40', '#D8232A', '#94121A', '#FDE9EA', W, '#FFC5C6', '#7C0D14', '#FFE0A0');

  // ---- desenhos (100 x 100)
  const ribbon = (c, c2) => `<path d="M50 8c-15 0-23 11-19 25 4 13 26 35 41 57l13-9C70 60 46 38 43 28c-2-6 2-10 7-10s9 4 7 10C54 38 30 60 15 81l13 9c15-22 37-44 41-57C73 19 65 8 50 8z" fill="${c}"/><path d="M50 47c-9 10-23 23-35 34l13 9c9-13 20-26 29-36z" fill="${c2}"/>`;
  const heart = (c, x = 50, y = 50, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 34C-34 12-38-8-32-20-24-34-6-32 0-18 6-32 24-34 32-20 38-8 34 12 0 34z" fill="${c}"/>`;
  const star = (c, x = 50, y = 50, r = 40) => `<path d="M${[...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }).join('L')}z" fill="${c}"/>`;
  const flower = (c, m, x = 50, y = 40, r = 15) => [...Array(6)].map((_, i) => `<circle cx="${(x + r * 1.25 * Math.cos(i * Math.PI / 3)).toFixed(1)}" cy="${(y + r * 1.25 * Math.sin(i * Math.PI / 3)).toFixed(1)}" r="${r * 0.78}" fill="${c}"/>`).join('') + `<circle cx="${x}" cy="${y}" r="${r * 0.7}" fill="${m}"/>`;
  const drop = (c) => `<path d="M50 8C38 30 22 44 22 62a28 28 0 0 0 56 0C78 44 62 30 50 8z" fill="${c}"/><path d="M34 62a16 16 0 0 0 13 16" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  const cross = (c) => `<path d="M39 22h22v17h17v22H61v17H39V61H22V39h17z" fill="${c}"/>`;
  const ICON = {
    natal: `<path d="M50 14 72 42H61l17 22H63l16 20H21l16-20H22l17-22H28z" fill="#1E8449"/><rect x="44" y="84" width="12" height="11" fill="#7A4A21"/>${star('#F6B70E', 50, 13, 11)}<circle cx="45" cy="38" r="4" fill="#E02B2B"/><circle cx="58" cy="54" r="4" fill="#F6B70E"/><circle cx="38" cy="60" r="4" fill="#4DA3FF"/><circle cx="50" cy="74" r="4" fill="#E02B2B"/><circle cx="66" cy="77" r="4" fill="#fff"/>`,
    anonovo: `<g stroke-width="5" stroke-linecap="round">${[...Array(12)].map((_, i) => { const a = i * Math.PI / 6, k = i % 2 ? 26 : 34; return `<line x1="${(50 + 13 * Math.cos(a)).toFixed(1)}" y1="${(50 + 13 * Math.sin(a)).toFixed(1)}" x2="${(50 + k * Math.cos(a)).toFixed(1)}" y2="${(50 + k * Math.sin(a)).toFixed(1)}" stroke="${i % 2 ? '#22397A' : '#E0A100'}"/>`; }).join('')}</g>${star('#E0A100', 50, 50, 9)}${star('#22397A', 84, 18, 8)}${star('#E0A100', 17, 82, 8)}`,
    carnaval: `<path d="M8 36c14-10 30-6 42 4 12-10 28-14 42-4 2 22-10 36-24 36-9 0-14-6-18-12-4 6-9 12-18 12C18 72 6 58 8 36z" fill="#7038A8"/><ellipse cx="31" cy="50" rx="10" ry="6.5" fill="#fff"/><ellipse cx="69" cy="50" rx="10" ry="6.5" fill="#fff"/><path d="M50 38C44 24 46 12 50 6c4 6 6 18 0 32z" fill="#F6B70E"/><path d="M42 36C32 26 28 16 30 8c8 4 14 14 12 28z" fill="#18A999"/><path d="M58 36c10-10 14-20 12-28-8 4-14 14-12 28z" fill="#E8418C"/>`,
    mulher: `<path d="M50 52v40M50 78c-10 0-17-5-20-13 11-1 18 4 20 13zM50 84c10 0 17-5 20-13-11-1-18 4-20 13z" stroke="#2E8B57" stroke-width="4" fill="#2E8B57" stroke-linejoin="round"/>${flower('#A8449F', '#F6B70E', 50, 34, 17)}`,
    pascoa: `<path d="M50 8c17 0 30 27 30 48S67 92 50 92 20 77 20 56 33 8 50 8z" fill="#7038A8"/><path d="M21 48l10-9 10 9 9-9 10 9 9-9 10 9 1 10-10-8-10 9-10-9-9 9-10-9-10 8z" fill="#FFD66B"/><circle cx="36" cy="72" r="5" fill="#FFC4DA"/><circle cx="50" cy="77" r="5" fill="#FFC4DA"/><circle cx="64" cy="72" r="5" fill="#FFC4DA"/><circle cx="42" cy="27" r="4" fill="#fff"/><circle cx="58" cy="27" r="4" fill="#fff"/>`,
    maes: `${heart('#D23A78', 50, 50, 1.15)}${heart('#FFC4DA', 50, 52, 0.55)}`,
    namorados: `${heart('#D8232A', 38, 46, 0.85)}${heart('#FF8F94', 66, 62, 0.62)}`,
    junina: `<path d="M50 6 80 34 64 72H36L20 34z" fill="#E4572E"/><path d="M50 6 62 34 56 72H44L38 34z" fill="#FFD23F"/><path d="M36 72h28l-5 9H41z" fill="#2E86AB"/><path d="M50 82c5 5 4 10 0 14-4-4-5-9 0-14z" fill="#F18F01"/><path d="M20 34h60" stroke="#2E86AB" stroke-width="4"/>`,
    pais: `<path d="M38 8h24l-6 16H44z" fill="#134A8B"/><path d="M44 24h12l11 50-17 20-17-20z" fill="#1F6CC4"/><path d="M41 38l18 9M38 53l25 13M35 68l22 11" stroke="#BBDCFF" stroke-width="5"/>`,
    independencia: `<rect x="6" y="20" width="88" height="60" rx="6" fill="#1B8A3E"/><path d="M50 27 86 50 50 73 14 50z" fill="#FFD21F"/><circle cx="50" cy="50" r="14" fill="#1C3F94"/><path d="M37 47c9-3 19-1 26 7" stroke="#fff" stroke-width="3.5" fill="none"/>`,
    criancas: `<path d="M56 6 86 36 50 70 26 34z" fill="#F6B70E"/><path d="M56 6 50 70 26 34z" fill="#E8418C"/><path d="M56 6 86 36 53 40z" fill="#18A9D6"/><path d="M50 70c-10 6 2 12-8 17s-14 0-20 7" stroke="#5B636A" stroke-width="3" fill="none"/><path d="M38 80l12 2-8 7zM24 86l10 5-9 5z" fill="#1E9E5A"/>`,
    halloween: `<path d="M46 22c0-8 4-13 11-14l3 7c-4 1-5 4-5 8z" fill="#3E7C34"/><ellipse cx="28" cy="57" rx="20" ry="29" fill="#E8720C"/><ellipse cx="72" cy="57" rx="20" ry="29" fill="#E8720C"/><ellipse cx="50" cy="57" rx="22" ry="33" fill="#F98B1E"/><path d="M28 46l14 8H26zM72 46l-14 8h16zM26 66c14 9 34 9 48 0-3 12-13 17-24 17s-21-5-24-17z" fill="#3A1B52"/>`,
    consciencia: `<circle cx="50" cy="50" r="42" fill="#3B2314"/><circle cx="50" cy="50" r="33" fill="#F2A900"/><path d="M50 17l7 16 16-6-6 16 16 7-16 7 6 16-16-6-7 16-7-16-16 6 6-16-16-7 16-7-6-16 16 6z" fill="#C0281E"/><circle cx="50" cy="50" r="13" fill="#1B7A3D"/><circle cx="50" cy="50" r="5" fill="#F2A900"/>`,
    saude: `${heart('#0E8C7F', 50, 50, 1.2)}<path d="M16 50h18l7-14 11 26 8-12h24" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    trabalho: `<circle cx="50" cy="50" r="22" fill="none" stroke="#134A8B" stroke-width="14"/>${[...Array(8)].map((_, i) => `<rect x="44" y="8" width="12" height="16" rx="3" fill="#134A8B" transform="rotate(${i * 45} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="10" fill="#F6B70E"/>`,
    enfermagem: `<path d="M12 40C20 18 80 18 88 40l-8 40H20z" fill="#0E8C7F"/><path d="M20 80h60l2-10H18z" fill="#0A665D"/><path d="M45 34h10v9h9v10h-9v9H45v-9h-9V43h9z" fill="#fff"/>`,
    medico: `<path d="M26 12v22a20 20 0 0 0 40 0V12" stroke="#134A8B" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M46 54v12a18 18 0 0 0 36 0v-6" stroke="#134A8B" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="82" cy="50" r="10" fill="#1F6CC4"/><circle cx="82" cy="50" r="4" fill="#fff"/>`,
    sangue: drop('#D8232A'),
  };

  const ano = (start) => Number(start.slice(0, 4)) + (start.slice(5, 7) === '12' ? 1 : 0);
  const T = (id, group, name, when, colors, icon, fall, top, title, text) => ({ id, group, name, when, colors, icon, fall, top, title, text });
  const campanha = (id, name, m, colors, icon, text) => T(id, 'saude', name, month(m), colors, icon, 'coracao', 'faixa', name, text);
  const list = [
    T('ano-novo', 'datas', 'Ano Novo', fixed(12, 26, 1, 6), pal('#22397A', '#172858', '#3B57A8', '#263F86', '#121F47', '#E8ECF8', W, '#FFD66B', '#0C1530', '#fff'), ICON.anonovo, 'estrela', 'luzes', (s) => `Feliz ${ano(s)}!`, 'Que o novo ano traga saúde, paz e boas conquistas para todos nós.'),
    T('carnaval', 'datas', 'Carnaval', (y) => [plus(easter(y), -54), plus(easter(y), -47)], ROXO, ICON.carnaval, 'confete', 'bandeiras', 'Bom Carnaval!', 'Divirta-se com responsabilidade: beba água, use protetor solar e, se beber, não dirija.'),
    T('mulher', 'datas', 'Dia da Mulher', fixed(3, 1, 3, 8), pal('#8C3585', '#6B2766', '#B85CB0', '#97408F', '#5E2159', '#F7E8F6', W, '#F3C6EF', '#4A1846', '#FFD66B'), ICON.mulher, 'petala', 'faixa', 'Dia Internacional da Mulher', 'Nosso respeito e nossa admiração a todas as mulheres que fazem a diferença, todos os dias.'),
    T('dia-da-saude', 'datas', 'Dia Mundial da Saúde', fixed(4, 1, 4, 7), pal('#0B776C', '#085A52', '#179384', '#0C7D71', '#075048', '#E0F5F2', W, '#B5EDE5', '#053D37', '#FFE08A'), ICON.saude, 'coracao', 'faixa', 'Dia Mundial da Saúde', 'Cuidar de você é o que nos move. Reserve um tempo para a sua saúde.'),
    T('pascoa', 'datas', 'Páscoa', (y) => [plus(easter(y), -9), easter(y)], ROXO, ICON.pascoa, 'petala', 'bandeiras', 'Feliz Páscoa!', 'Que seja um tempo de renovação, esperança e união.'),
    T('trabalho', 'datas', 'Dia do Trabalho', fixed(4, 27, 5, 1), AZUL, ICON.trabalho, 'confete', 'faixa', 'Feliz Dia do Trabalho!', 'Obrigado a cada pessoa que constrói a Global Care com dedicação.'),
    T('maes', 'datas', 'Dia das Mães', (y) => [plus(secondSunday(y, 5), -7), secondSunday(y, 5)], ROSA, ICON.maes, 'coracao', 'bandeiras', 'Feliz Dia das Mães!', 'Todo o nosso carinho a quem cuida, acolhe e inspira.'),
    T('enfermagem', 'datas', 'Semana da Enfermagem', fixed(5, 12, 5, 20), pal('#0B776C', '#085A52', '#179384', '#0C7D71', '#075048', '#E0F5F2', W, '#B5EDE5', '#053D37', '#FFE08A'), ICON.enfermagem, 'coracao', 'faixa', 'Semana da Enfermagem', 'Obrigado aos profissionais que cuidam com técnica, atenção e humanidade.'),
    T('namorados', 'datas', 'Dia dos Namorados', fixed(6, 8, 6, 12), VERMELHO, ICON.namorados, 'coracao', 'bandeiras', 'Feliz Dia dos Namorados!', 'Que nunca falte amor, respeito e parceria.'),
    T('junina', 'datas', 'Festa Junina', fixed(6, 13, 6, 30), pal('#B8400E', '#8F310A', '#DB6420', '#C24C16', '#8C300A', '#FDEBDF', W, '#FFD23F', '#6B2307', '#7CC6E8'), ICON.junina, 'confete', 'bandeiras', 'Viva São João!', 'Tempo de alegria, música boa e comida gostosa. Aproveite o arraiá!'),
    T('pais', 'datas', 'Dia dos Pais', (y) => [plus(secondSunday(y, 8), -7), secondSunday(y, 8)], AZUL, ICON.pais, 'estrela', 'bandeiras', 'Feliz Dia dos Pais!', 'Nosso carinho a todos que são exemplo, apoio e presença.'),
    T('independencia', 'datas', 'Independência do Brasil', fixed(9, 1, 9, 7), pal('#157536', '#0F5828', '#2BA653', '#1B8A3E', '#0D4F24', '#E3F5E8', W, '#FFD21F', '#0A3D1B', '#9CC2FF'), ICON.independencia, 'confete', 'bandeiras', '7 de Setembro', 'Dia da Independência do Brasil.'),
    T('criancas', 'datas', 'Dia das Crianças', fixed(10, 5, 10, 12), pal('#0B74A0', '#08587A', '#1590BE', '#0C7AA6', '#07506F', '#E0F4FC', W, '#FFD23F', '#063B53', '#FF9CC4'), ICON.criancas, 'confete', 'bandeiras', 'Feliz Dia das Crianças!', 'Que nunca falte tempo para brincar, sorrir e sonhar.'),
    T('medico', 'datas', 'Dia do Médico', fixed(10, 13, 10, 18), AZUL, ICON.medico, 'coracao', 'faixa', 'Feliz Dia do Médico!', 'Obrigado a quem dedica a vida a cuidar de outras vidas.'),
    T('halloween', 'datas', 'Halloween', fixed(10, 26, 10, 31), pal('#B4510A', '#8C3E07', '#5B2C80', '#46206A', '#271040', '#FDEBDC', W, '#F98B1E', '#1B0A2E', '#C9A2EC'), ICON.halloween, 'estrela', 'bandeiras', 'Feliz Halloween!', 'Doces ou travessuras? Por aqui, só boas energias.'),
    T('consciencia-negra', 'datas', 'Consciência Negra', fixed(11, 14, 11, 20), pal('#8A3B12', '#5E270B', '#6B3A1E', '#4A2714', '#241109', '#FBEBDD', W, '#F2A900', '#C0281E', '#2FA45A'), ICON.consciencia, 'confete', 'bandeiras', 'Dia da Consciência Negra', 'Respeito, igualdade e valorização da cultura negra. Todos os dias.'),
    T('natal', 'datas', 'Natal', fixed(12, 1, 12, 25), pal('#B3161D', '#8A1016', '#D9272E', '#B8181F', '#6E0B10', '#FCE9EA', W, '#fff', '#1E8449', '#FFD66B'), ICON.natal, 'neve', 'luzes', 'Feliz Natal!', 'Que a sua casa se encha de saúde, paz e boas companhias.'),

    campanha('janeiro-branco', 'Janeiro Branco', 1, pal('#456078', '#33485B', '#7D97AE', '#59758D', '#33495C', '#EAF0F5', W, '#fff', '#26394A', '#CFE3F3'), ribbon('#B4C6D4', '#8CA3B5'), 'Mês da saúde mental. Cuidar da mente também é cuidar da saúde: converse, descanse e peça ajuda quando precisar.'),
    campanha('fevereiro-roxo', 'Fevereiro Roxo', 2, ROXO, ribbon('#7A3FB5', '#552A82'), 'Mês de conscientização sobre lúpus, fibromialgia e Alzheimer. O diagnóstico cedo ajuda no tratamento.'),
    campanha('marco-azul', 'Março Azul-Marinho', 3, pal('#1F3B73', '#152A54', '#3C5FA8', '#264787', '#122347', '#E7EDF8', W, '#B7CBF0', '#0B1730', '#FFE08A'), ribbon('#264787', '#152A54'), 'Mês de prevenção do câncer colorretal. Converse com seu médico sobre os exames indicados para você.'),
    campanha('abril-azul', 'Abril Azul', 4, AZUL, ribbon('#1F6CC4', '#134A8B'), 'Mês de conscientização sobre o autismo. Informação e respeito incluem.'),
    campanha('maio-amarelo', 'Maio Amarelo', 5, AMARELO, ribbon('#FBC61B', '#E09E00'), 'Mês de atenção à vida no trânsito. Respeite os limites, use o cinto e não use o celular ao dirigir.'),
    campanha('junho-vermelho', 'Junho Vermelho', 6, VERMELHO, ICON.sangue, 'Mês de incentivo à doação de sangue. Um gesto simples que pode salvar vidas. Procure o hemocentro mais próximo.'),
    campanha('julho-amarelo', 'Julho Amarelo', 7, AMARELO, ribbon('#FBC61B', '#E09E00'), 'Mês de luta contra as hepatites virais. Faça o teste e mantenha a vacinação em dia.'),
    campanha('agosto-dourado', 'Agosto Dourado', 8, pal('#85600F', '#66490A', '#B98C28', '#946A14', '#66480A', '#FBF2DC', W, '#FFE9AE', '#523905', '#fff'), ribbon('#D9A520', '#A87B1C'), 'Mês de incentivo ao aleitamento materno. Apoiar quem amamenta é papel de todos.'),
    campanha('setembro-amarelo', 'Setembro Amarelo', 9, AMARELO, ribbon('#FBC61B', '#E09E00'), 'Falar é a melhor solução. Se precisar conversar, ligue 188 (CVV): é gratuito e funciona 24 horas.'),
    campanha('outubro-rosa', 'Outubro Rosa', 10, ROSA, ribbon('#E8578F', '#C92A6B'), 'Mês de prevenção do câncer de mama. Conheça seu corpo e mantenha seus exames em dia.'),
    campanha('novembro-azul', 'Novembro Azul', 11, AZUL, ribbon('#1F6CC4', '#134A8B'), 'Mês da saúde do homem e da prevenção do câncer de próstata. Cuide-se: marque uma consulta.'),
    campanha('dezembro-laranja', 'Dezembro Laranja', 12, pal('#B84A05', '#913A03', '#E0701C', '#C5550B', '#933B03', '#FEECDD', W, '#FFD3AC', '#702C01', '#FFF0B8'), ribbon('#F07A1A', '#C65A08'), 'Mês de prevenção do câncer de pele. Use protetor solar todos os dias e fique de olho em manchas e pintas.'),
    campanha('dezembro-vermelho', 'Dezembro Vermelho', 12, VERMELHO, ribbon('#D8232A', '#94121A'), 'Mês de luta contra o HIV e a aids. Previna-se, faça o teste e combata o preconceito.'),
  ];
  const byId = Object.fromEntries(list.map((t) => [t.id, t]));

  // próxima vez que a data acontece (ou a que está acontecendo)
  function next(t, today) {
    const y = Number(today.slice(0, 4));
    return [y - 1, y, y + 1].map(t.when).find(([, end]) => end >= today);
  }
  const titleOf = (t, start) => (typeof t.title === 'function' ? t.title(start) : t.title);
  // dois ao mesmo tempo: vale o que começou por último (a data dentro do mês da campanha)
  const active = (scheduled, today) => (scheduled || []).filter((s) => byId[s.theme] && s.start <= today && s.end >= today)
    .sort((a, b) => b.start.localeCompare(a.start) || a.end.localeCompare(b.end))[0] || null;
  const svg = (t, size) => `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${t.icon}</svg>`;

  // enfeite no topo da tela
  function garland(t) {
    const { red, p1, p2, p3 } = t.colors, cols = t.id === 'natal' ? ['#E02B2B', '#F6B70E', '#1E8449', '#4DA3FF'] : [red, p3 === '#fff' ? '#F6B70E' : p3, p2, p1 === '#fff' ? red : p1];
    if (t.top === 'luzes') return `<svg width="1080" height="26">${[...Array(9)].map((_, i) => `<path d="M${i * 120} 2q60 16 120 0" stroke="#5B636A" stroke-width="2" fill="none"/>${[20, 60, 100].map((x, k) => `<ellipse class="lz" cx="${i * 120 + x}" cy="${k === 1 ? 18 : 14}" rx="5" ry="7.5" fill="${cols[(i * 3 + k) % 4]}" style="animation-delay:-${((i * 3 + k) % 4) * 0.6}s"/>`).join('')}`).join('')}</svg>`;
    if (t.top === 'bandeiras') return `<svg width="1080" height="26">${[...Array(27)].map((_, i) => (t.id === 'junina' ? `<path d="M${i * 40 + 5} 0h30v22l-15-8-15 8z"` : `<path d="M${i * 40 + 3} 0h34l-17 22z"`) + ` fill="${cols[i % 4]}"/>`).join('')}</svg>`;
    return `<svg width="1080" height="26"><rect width="1080" height="12" fill="${t.colors.g2}"/></svg>`;
  }
  const SHAPE = {
    neve: () => '<g stroke="#fff" stroke-width="9" stroke-linecap="round"><path d="M50 8v84M14 29l72 42M14 71l72-42"/></g>',
    coracao: (c) => heart(c, 50, 50, 1.25), estrela: (c) => star(c, 50, 52, 46),
    petala: (c) => `<path d="M50 6c30 24 30 64 0 88C20 70 20 30 50 6z" fill="${c}"/>`,
  };
  const falling = (type, c, size) => `<svg viewBox="0 0 100 100" width="${size}" height="${size}">${SHAPE[type](c)}</svg>`;
  return { list, byId, next, titleOf, active, svg, garland, falling, hasShape: (type) => !!SHAPE[type] };
})();
if (typeof module !== 'undefined') module.exports = Temas;
