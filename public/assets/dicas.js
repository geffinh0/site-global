// Dicas conforme o clima: quando cada uma aparece e o texto padrão. Usado pelo servidor, pela TV e pelo painel.
const Dicas = (() => {
  const umbrella = '<path d="M50 14v-6M50 50v32a9 9 0 0 1-18 0" stroke="#33485B" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M8 54a42 42 0 0 1 84 0c-7-8-21-8-28 0-7-8-21-8-28 0-7-8-21-8-28 0z" fill="#1F6CC4"/>';
  const sun = (c, face = '') => `<circle cx="50" cy="50" r="21" fill="${c}"/><g stroke="${c}" stroke-width="7" stroke-linecap="round">${[...Array(8)].map((_, i) => { const a = i * Math.PI / 4; return `<path d="M${(50 + 31 * Math.cos(a)).toFixed(1)} ${(50 + 31 * Math.sin(a)).toFixed(1)}L${(50 + 41 * Math.cos(a)).toFixed(1)} ${(50 + 41 * Math.sin(a)).toFixed(1)}"/>`; }).join('')}</g>${face}`;
  const raining = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82);
  // da mais urgente para a menos; w = clima de agora
  const list = [
    { id: 'tempestade', name: 'Tempestade', when: 'Quando há tempestade agora', test: (w) => w.code >= 95,
      title: 'Tempestade na região', text: 'Se puder, espere a chuva passar para sair. Fique longe de árvores e de ruas alagadas.',
      icon: '<path d="M26 56a17 17 0 0 1 2-34 24 24 0 0 1 45 5 15 15 0 0 1 1 29z" fill="#5B6B7A"/><path d="M54 46 36 70h12l-6 22 24-30H53l8-16z" fill="#F6B70E"/>' },
    { id: 'chuva', name: 'Chuva', when: 'Chovendo agora, ou 60% de chance ou mais no dia', test: (w) => w.code < 95 && (raining(w.code) || w.daily?.[0]?.rain >= 60),
      title: 'Leve o guarda-chuva', text: 'Tem chuva na previsão de hoje. Saia com calma e cuidado com o piso molhado.', icon: umbrella },
    { id: 'seco', name: 'Ar seco', when: 'Umidade abaixo de 30%', test: (w) => w.humidity < 30,
      title: 'Ar seco: beba água', text: 'Tome água várias vezes ao dia, mesmo sem sede, e evite exercício ao ar livre nas horas mais quentes.',
      icon: '<path d="M26 14h48l-7 74a5 5 0 0 1-5 4H38a5 5 0 0 1-5-4z" fill="#DCEBFA"/><path d="M30 40c10-7 16 6 26 1 6-3 10-3 15-1l-5 48a5 5 0 0 1-5 4H39a5 5 0 0 1-5-4z" fill="#2F8BE0"/><path d="M26 14h48l-7 74a5 5 0 0 1-5 4H38a5 5 0 0 1-5-4z" fill="none" stroke="#1B62B5" stroke-width="5" stroke-linejoin="round"/>' },
    { id: 'calor', name: 'Calor', when: 'Sensação de 32 °C ou mais', test: (w) => w.feels >= 32,
      title: 'Dia de calor forte', text: 'Beba bastante água, prefira roupas leves e procure a sombra.', icon: sun('#E8720C') },
    { id: 'sol', name: 'Sol forte', when: 'Índice UV 6 ou mais', test: (w) => w.isDay && w.uv >= 6,
      title: 'Sol forte: use protetor', text: 'Vai sair? Passe protetor solar e use chapéu ou boné.',
      icon: sun('#F6B70E', '<path d="M28 43h44v5c0 8-5 12-11 12s-9-5-11-10c-2 5-5 10-11 10s-11-4-11-12z" fill="#33485B"/>') },
    { id: 'frio', name: 'Frio', when: 'Sensação de 12 °C ou menos', test: (w) => w.feels <= 12,
      title: 'Friozinho lá fora', text: 'Agasalhe-se bem, beba algo quente e continue tomando água.',
      icon: '<g stroke="#2F8BE0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M50 8v84M14 29l72 42M14 71l72-42M39 13l11 10 11-10M39 87l11-10 11 10M13 43l14-5-3-14M87 57l-14 5 3 14M13 57l14 5-3 14M87 43l-14-5 3-14"/></g>' },
  ];
  // junta o texto padrão com o que o marketing mudou
  const merged = (mine) => list.map((t) => ({ ...t, on: true, ...mine?.[t.id] }));
  // só com medição recente: sem internet, a dica some em vez de falar do clima de ontem
  const active = (w, mine, now) => (w?.at && now - w.at < 2 * 3600e3 ? merged(mine).filter((t) => t.on && t.test(w)) : []);
  const svg = (id, size) => `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${list.find((t) => t.id === id)?.icon || ''}</svg>`;
  return { list, merged, active, svg };
})();
if (typeof module !== 'undefined') module.exports = Dicas;
