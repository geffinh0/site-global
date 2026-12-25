// Painel de TV - Grupo Global Care
// Servidor único: entrega a tela da TV (/tv), o painel do marketing (/admin)
// e a API que guarda vídeos, avisos e configurações.

const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Horario = require('./public/assets/horario.js');
const Arte = require('./public/assets/arte.js');
const Fitas = require('./public/assets/fitas.js');
const Dicas = require('./public/assets/dicas.js');
const os = require('os');
const { spawn, spawnSync, execFile } = require('child_process');

// Mensagens com data e hora
for (const k of ['log', 'warn', 'error']) {
  const orig = console[k].bind(console);
  console[k] = (...a) => {
    const t = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    return a.length && a[0] !== '' ? orig(`[${t}]`, ...a) : orig(...a);
  };
}

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');     // vídeos prontos (convertidos)
const INCOMING_DIR = path.join(DATA_DIR, 'incoming');  // envios esperando conversão
const ORIGINALS_DIR = path.join(DATA_DIR, 'originais'); // arquivo original de cada vídeo, até ele ser apagado
const BACKUP_DIR = path.join(DATA_DIR, 'backups');     // cópias diárias do db.json
const DB_FILE = path.join(DATA_DIR, 'db.json');
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 2560); // 2,5 GB
const GB = 1024 ** 3;

for (const d of [UPLOAD_DIR, INCOMING_DIR, ORIGINALS_DIR, BACKUP_DIR]) fs.mkdirSync(d, { recursive: true });

// Conversor de vídeo: usa o ffmpeg que vem junto (pacote ffmpeg-static) ou um instalado no sistema
const FFMPEG = (() => {
  const candidates = [];
  try { candidates.push(require('ffmpeg-static')); } catch {}
  candidates.push('ffmpeg');
  for (const c of candidates) {
    try { if (c && spawnSync(c, ['-version'], { stdio: 'ignore' }).status === 0) return c; } catch {}
  }
  console.warn('[aviso] ffmpeg não encontrado: os vídeos vão para a TV sem conversão.');
  return null;
})();

if (!ADMIN_PASSWORD) {
  console.error('Defina a senha do painel na variável ADMIN_PASSWORD.');
  process.exit(1);
}

// ---------------------------------------------------------------- banco (JSON)
const DEFAULT_DB = {
  version: 1,
  config: {
    cityName: 'São Paulo',
    cityRegion: 'SP',
    latitude: -23.5475,
    longitude: -46.6361,
    timezone: 'America/Sao_Paulo',
    slideSeconds: 12,       // tempo de cada página (aniversários, boas-vindas, contagem, dicas)
    comNote: 'BeCare é o boletim informativo mensal destinado aos colaboradores da Global Care, Global Kids e Global DN. | Textos, projeto gráfico, diagramação e revisão produzidos pela equipe interna de Marketing do Grupo Global Care. | Edição: {edição} | Todos os direitos reservados.', // rodapé dos comunicados
    retentionDays: 30,      // apaga vídeos vencidos há mais de X dias (0 = nunca apaga)
    showRates: true,
    newsSources: ['g1'],    // ids de NEWS_SOURCES
    newsCustom: [],         // outras fontes: { label, url }
    agendaOn: true,         // página "Agenda cultural" no meio dos vídeos e fotos
    birthdaysOn: true,
    welcomeOn: true,        // boas-vindas a quem entrou
    welcomeDays: 7,         // por quantos dias dar as boas-vindas
    tipsOn: true,           // dicas conforme o clima
    tips: {},               // textos trocados no painel: { id: { on, title, text } }
    tickerSpeed: 'normal',  // rodapé: lenta, normal ou rapida
    agendaEvery: 3,         // a cada X itens entra uma página: agenda, aniversários ou contagem
    agendaSeconds: 18,      // tempo de cada página (3 eventos por página)
    agendaNote: 'Programação sujeita a alteração. Confira em sescsp.org.br',
  },
  events: [],
  birthdays: [],            // { id, name, day: 'MM-DD', sector } (nunca o ano)
  team: [],                 // { id, name, start: 'YYYY-MM-DD', sector, photo }: boas-vindas a quem entrou
  certificates: [],         // certificados e documentos: { id, name, files: [jpg], expires: 'YYYY-MM-DD' ou '', show }
  countdowns: [],           // { id, title, date, from, link }
  ticker: [],               // recados no rodapé: { id, text, start, end } (datas opcionais)
  ribbons: [],              // fitas ao lado do logo: { id, model, color, title, start, end }
  icons: [],                // ícones próprios para as fitas: { file, name }
  pin: null,                // fixado: a TV mostra só isto. { what, id, start, until }
  videos: [],               // vídeos, fotos e comunicados, na ordem em que passam
};

// Fontes prontas de notícias
const NEWS_SOURCES = [
  { id: 'saude-sp', name: 'Governo de SP · Saúde', label: 'Governo de SP', urls: ['https://www.agenciasp.sp.gov.br/tag/saude/feed/'] },
  { id: 'ministerio', name: 'Ministério da Saúde', label: 'Ministério da Saúde', urls: ['https://www.gov.br/saude/pt-br/assuntos/noticias/noticias/RSS'] },
  { id: 'usp', name: 'Jornal da USP', label: 'Jornal da USP', urls: ['https://jornal.usp.br/feed/'] },
  { id: 'usp-saude', name: 'Jornal da USP · só Saúde', label: 'Jornal da USP', urls: ['https://jornal.usp.br/editorias/ciencias/ciencias-da-saude/feed/'] },
  { id: 'g1-saude', name: 'g1 · Ciência e Saúde', label: 'g1 Saúde', urls: ['https://g1.globo.com/rss/g1/saude/', 'https://g1.globo.com/rss/g1/ciencia/'] },
  { id: 'g1', name: 'g1 · Brasil', label: 'g1', urls: ['https://g1.globo.com/rss/g1/'] },
  { id: 'agencia-brasil', name: 'Agência Brasil', label: 'Agência Brasil', urls: ['https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml'] },
];

// versões antigas guardavam uma fonte só (newsUrl + newsLabel)
function migrateNews(c) {
  if (!c || c.newsUrl === undefined || c.newsSources) return c;
  const { newsUrl, newsLabel, ...rest } = c;
  const known = /ciencia-e-saude/.test(newsUrl) ? 'g1-saude' : NEWS_SOURCES.find((n) => n.urls[0] === newsUrl)?.id;
  return { ...rest, newsSources: known ? [known] : [], newsCustom: newsUrl && !known ? [{ label: newsLabel || 'RSS', url: newsUrl }] : [] };
}

const TEXT_SECONDS = 15;
const TEXT_MAX = 1500;
function loadDb() {
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const { birthdaysPin, ...config } = migrateNews(db.config) || {};
    // os temas de época e o tempo de casa saíram
    delete db.themes; delete config.yearsOn; if (db.pin?.what === 'theme') db.pin = null;
    // a festa do mês era uma opção à parte
    if (birthdaysPin && !db.pin) db.pin = { what: 'birthdays', id: '', start: '2000-01-01', until: birthdaysPin };
    // os avisos viraram comunicados, na mesma sequência dos vídeos. Entram pausados se já houver programação
    if (db.notices) {
      const active = !db.videos?.length;
      db.videos = [...(db.videos || []), ...db.notices.map((n) => ({ id: n.id, type: 'text', title: n.title || 'Comunicado', text: n.text || '', seconds: TEXT_SECONDS, status: 'ready', start: '', end: '', permanent: true, active, createdAt: new Date().toISOString() }))];
      if (db.pin?.what === 'card') db.pin.what = 'video';
      delete db.notices;
    }
    return { ...DEFAULT_DB, ...db, config: { ...DEFAULT_DB.config, ...config } };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}
let db = loadDb();
function saveDb() {
  db.version = (db.version || 0) + 1;
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
if (!fs.existsSync(DB_FILE)) saveDb();

const newId = () => crypto.randomBytes(8).toString('hex');

function todayIn(tz) {
  // YYYY-MM-DD no fuso configurado
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
// fotos entram na mesma sequência dos vídeos, cada uma com o seu tempo na tela
const isPhoto = (v) => v.type === 'image';
const isText = (v) => v.type === 'text'; // comunicado: só título e texto, sem arquivo
const PHOTO_SECONDS = 10;
const PHOTO_MAX_MB = 50;
const photoSeconds = (x) => (Number(x) > 0 ? Math.round(Math.min(120, Math.max(3, Number(x)))) : PHOTO_SECONDS);
// dia em que o comunicado foi feito, no fuso configurado (é o que aparece em Edição)
const madeOn = (v) => new Intl.DateTimeFormat('en-CA', { timeZone: db.config.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(v.createdAt || Date.now()));
// último dia no ar: a data final ou, com contagem na arte, o dia do evento (o que vier antes)
const lastDay = (v) => [v.permanent ? '' : v.end, v.arte?.count].filter(Boolean).sort()[0] || '';
const cleanSide = (x) => (['direita', 'esquerda', 'baixo'].includes(x) ? x : ''); // lugar do QR code no comunicado e na contagem
const forTv = (v) => ({
  id: v.id, title: v.title, url: isText(v) ? `text:${v.id}` : `/uploads/${v.file}`,
  type: isText(v) ? 'text' : isPhoto(v) ? 'image' : 'video',
  ...(isText(v) ? { text: v.text, made: madeOn(v) } : {}),
  ...(isPhoto(v) || isText(v) ? { seconds: photoSeconds(v.seconds) } : {}),
  ...(v.link ? { link: v.link } : {}),
  ...(isText(v) ? { side: v.side } : v.arte ? { arte: v.arte } : {}),
  size: v.size, start: v.permanent ? '' : v.start || '', end: lastDay(v),
  days: v.days || [], from: v.from || '', to: v.to || '',
});
const isReady = (v) => (v.status || 'ready') === 'ready';
const isDate = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const dateOr = (x, old = '') => (x === '' || isDate(x) ? x : old);
// dias e horário (opcionais): lista de 0 a 6 e 'HH:MM'. Todos os dias marcados = sem restrição
function cleanDays(x) {
  const d = [...new Set((Array.isArray(x) ? x : String(x ?? '').split(',').filter(Boolean)).map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).sort();
  return d.length === 7 ? [] : d;
}
const isTime = (x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const parseJson = (x) => { try { return JSON.parse(x); } catch { return null; } };
// link do QR code: '' = sem link, null = inválido
function cleanLink(x) {
  let t = String(x ?? '').trim();
  if (!t) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  try { const u = new URL(t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && u.href.length <= 300 ? u.href : null; } catch { return null; }
}
const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
function isLive(v, today) {
  if (!v.active || !isReady(v)) return false;
  if (lastDay(v) && today > lastDay(v)) return false;
  if (v.permanent) return true; // campanha permanente: passa todo dia, sem olhar as datas
  if (v.start && today < v.start) return false;
  return true;
}

// ---------------------------------------------------------------- agenda cultural
const AGENDA_COLS = [ // [campo, coluna na planilha, outros nomes aceitos, tamanho máximo]
  ['title', 'titulo', ['nome', 'evento'], 90],
  ['category', 'categoria', ['tipo'], 24],
  ['place', 'local', ['unidade'], 60],
  ['start', 'inicio', ['data', 'data inicio', 'data inicial', 'comeca em'], 0],
  ['end', 'fim', ['data fim', 'data final', 'termino', 'termina em'], 0],
  ['when', 'horario', ['dias e horario', 'hora', 'quando'], 80],
  ['price', 'preco', ['valor', 'ingresso'], 40],
  ['age', 'classificacao', ['idade', 'faixa etaria'], 24],
  ['text', 'descricao', ['sinopse', 'texto'], 240],
  ['link', 'link', ['site', 'url', 'qr code'], 400],
];
const AGENDA_EXAMPLES = [
  { title: 'EXEMPLO: show de um dia só', category: 'Música', place: 'Sesc Pompeia', start: '2026-12-26', end: '', when: 'Sábado, 17h', price: 'Grátis', age: 'Livre', text: 'Uma frase curta sobre o evento. Linhas que começam com EXEMPLO são ignoradas.' },
  { title: 'EXEMPLO: exposição que já começou', category: 'Exposição', place: 'Sesc Vila Mariana', start: '', end: '2027-04-25', when: 'Terça a sábado, 10h às 20h', price: 'Grátis', age: 'Livre', text: 'Sem início, vale desde já até a data do fim.' },
];
const plain = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const brDate = (x) => (x ? x.split('-').reverse().join('/') : '');

function sendCsv(res, name, events, cols = AGENDA_COLS) {
  const cell = (x) => {
    let t = String(x ?? '');
    if (/^[=+\-@]/.test(t)) t = "'" + t; // o Excel não deve tratar texto como fórmula
    return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const rows = events.map((e) => cols.map(([k]) => cell(k === 'start' || k === 'end' ? brDate(e[k]) : e[k])).join(';'));
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
  res.send('\ufeff' + [cols.map((c) => c[1]).join(';'), ...rows].join('\r\n') + '\r\n');
}

// aceita 26/12/2026, 26/12/26, 26/12, 26/dez (o Excel troca sozinho) e 2026-12-26; null = inválida
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function parseDate(raw, today) {
  const t = plain(raw).replace(/ de /g, ' ');
  let m = t.match(/^(\d{4}) (\d{1,2}) (\d{1,2})( 0?0 00( 00)?)?$/), y, mo, d;
  if (m) [y, mo, d] = [m[1], m[2], m[3]];
  else {
    m = t.match(/^(\d{1,2}) (\d{1,2}|[a-z]{3,9})(?: (\d{4}|\d{2}))?( 0?0 00( 00)?)?$/);
    if (!m) return null;
    d = m[1]; y = m[3];
    mo = /^\d/.test(m[2]) ? m[2] : MONTHS.indexOf(m[2].slice(0, 3)) + 1;
    if (y && y.length === 2) y = '20' + y;
  }
  const make = (yy) => { const x = `${yy}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return isDate(x) ? x : null; };
  if (y) return make(y);
  // sem ano: o mais próximo de hoje (em dezembro, 3/1 é do ano que vem)
  const now = Number(today.slice(0, 4));
  return [now - 1, now, now + 1].map(make).filter(Boolean)
    .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)))[0] || null;
}

function parseCsv(text) { // [{ line, cells }], com aspas e quebra de linha dentro da célula
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let cells = [], cell = '', quoted = false, line = 1, start = 1;
  const endRow = () => { cells.push(cell); rows.push({ line: start, cells: cells.map((c) => c.trim()) }); cells = []; cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') line++;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (ch === sep) { cells.push(cell); cell = ''; }
    else if (ch === '\n') { endRow(); start = line; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || cells.length) endRow();
  return rows.filter((r) => r.cells.some(Boolean));
}

// lê uma planilha CSV e devolve as linhas já com os campos pelo nome
function readSheet(buf, cols, need) {
  if (buf.subarray(0, 2).toString('latin1') === 'PK') throw new Error('Este arquivo é do Excel (.xlsx). No Excel, use Salvar como → CSV e envie de novo.');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { text = new TextDecoder('windows-1252').decode(buf); } // CSV comum do Excel em português
  if (text.includes('\0')) throw new Error('Não consegui ler o arquivo. Salve a planilha como CSV e envie de novo.');
  const [head, ...rows] = parseCsv(text.replace(/^\ufeff/, ''));
  const names = (head?.cells || []).map(plain);
  const at = Object.fromEntries(cols.map(([k, name, alt]) => [k, names.findIndex((n) => n === name || alt.includes(n))]));
  if (!need(at)) throw new Error(`A primeira linha precisa ter os nomes das colunas do modelo (${cols.slice(0, 5).map((c) => c[1]).join(', ')}…).`);
  return rows.map(({ line, cells }) => ({
    line,
    get: (k) => (at[k] < 0 ? '' : cells[at[k]] || '').replace(/\s+/g, ' ').replace(/^'(?=[=+\-@])/, ''),
  }));
}

function parseAgenda(buf, today) {
  const events = [], problems = [];
  for (const { line, get } of readSheet(buf, AGENDA_COLS, (at) => at.title >= 0 && (at.start >= 0 || at.end >= 0))) {
    if (/^exemplo\b/.test(plain(get('title')))) continue;
    const bad = (why) => problems.push({ line, title: get('title').slice(0, 60), why });
    if (!get('title')) { bad('sem título'); continue; }
    const start = get('start') ? parseDate(get('start'), today) : '';
    let end = get('end') ? parseDate(get('end'), today) : start;
    if (start === null) { bad(`data de início não entendida: "${get('start').slice(0, 20)}"`); continue; }
    if (end === null) { bad(`data de fim não entendida: "${get('end').slice(0, 20)}"`); continue; }
    if (!end) { bad('sem data'); continue; }
    if (start && start > end) { bad('o fim é antes do início'); continue; }
    if (end < today) { bad('já terminou'); continue; }
    const link = cleanLink(get('link'));
    if (link === null) { bad('link inválido'); continue; }
    const e = { id: newId() };
    for (const [k, , , max] of AGENDA_COLS) e[k] = max ? get(k).slice(0, max) : '';
    events.push({ ...e, start, end, link });
  }
  return { events, problems };
}

// primeiro o que acontece (ou termina) antes; exposições longas ficam no fim
const sortEvents = (list, today) => {
  const next = (e) => (e.start && e.start >= today ? e.start : e.end);
  return [...list].sort((a, b) => next(a).localeCompare(next(b)) || a.title.localeCompare(b.title));
};
const currentEvents = (today) => sortEvents(db.events.filter((e) => e.end >= today), today);

// ---------------------------------------------------------------- aniversários e contagem regressiva
const BIRTHDAY_COLS = [
  ['name', 'nome', ['colaborador', 'funcionario'], 60],
  ['day', 'dia', ['data', 'aniversario', 'nascimento', 'data de nascimento'], 0],
  ['sector', 'setor', ['area', 'departamento', 'unidade'], 50],
];
// dia e mês; se a planilha trouxer o ano, ele é descartado
function parseDay(raw) {
  const t = plain(raw).replace(/ de /g, ' ').replace(/ 0?0 00( 00)?$/, '');
  const d = /^\d{4} /.test(t) ? parseDate(t, '2000-01-01') : parseDate(t.split(' ').slice(0, 2).join(' ') + ' 2000', '2000-01-01');
  return d && d.slice(5);
}
function parseBirthdays(buf) {
  const people = [], problems = [], seen = new Set();
  for (const { line, get } of readSheet(buf, BIRTHDAY_COLS, (at) => at.name >= 0 && at.day >= 0)) {
    const name = get('name').slice(0, 60);
    if (/^exemplo\b/.test(plain(name))) continue;
    const bad = (why) => problems.push({ line, title: name, why });
    if (!name) { bad('sem nome'); continue; }
    const day = get('day') && parseDay(get('day'));
    if (!day) { bad(get('day') ? `dia não entendido: "${get('day').slice(0, 20)}"` : 'sem o dia'); continue; }
    const key = plain(name) + day + plain(get('sector'));
    if (seen.has(key)) { bad('repetido na planilha'); continue; }
    seen.add(key);
    people.push({ id: newId(), name, day, sector: get('sector').slice(0, 50) });
  }
  return { people, problems };
}
// só saem para a TV os aniversariantes do mês atual
function birthdaysNow(today) {
  const inMonth = (at) => {
    const [year, month] = at.split('-');
    return db.birthdays.filter((p) => p.day.startsWith(month)).map(({ name, sector, day }) => {
      const date = `${year}-${day}`;
      return { name, sector, date: isDate(date) ? date : `${year}-02-28` }; // 29/2 aparece em 28/2
    }).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  };
  const list = inMonth(today), on = (at) => inMonth(at).filter((p) => p.date === at);
  // na segunda, a TV lembra também quem fez aniversário no sábado e no domingo
  const weekend = new Date(today).getUTCDay() === 1 ? [...on(addDays(today, -2)), ...on(addDays(today, -1))] : [];
  return { today: list.filter((p) => p.date === today), weekend, month: list };
}
// boas-vindas: quem entrou há pouco tempo
const TEAM_COLS = [
  ['name', 'nome', ['colaborador', 'funcionario'], 60],
  ['start', 'entrada', ['data de entrada', 'admissao', 'data de admissao', 'inicio', 'data'], 0],
  ['sector', 'setor', ['area', 'departamento', 'unidade'], 50],
];
function teamPerson(name, rawStart, sector, today) { // devolve a pessoa ou { why }
  name = String(name || '').trim().slice(0, 60); rawStart = String(rawStart || '').trim();
  if (!name) return { why: 'sem nome' };
  if (!rawStart) return { why: 'sem a data de entrada' };
  // o ano é obrigatório: sem ele não dá para saber se a pessoa acabou de entrar
  const start = /\d.*\D(\d{4}|\d{2})\b.*$|^\d{4}\D/.test(rawStart) && plain(rawStart).split(' ').length >= 3 ? parseDate(rawStart, today) : null;
  if (!start) return { why: `data não entendida: "${rawStart.slice(0, 20)}" (use dia/mês/ano)` };
  if (start < '1950-01-01' || start > addDays(today, 366)) return { why: 'confira o ano da entrada' };
  return { person: { id: newId(), name, start, sector: String(sector || '').trim().slice(0, 50) } };
}
function parseTeam(buf, today) {
  const people = [], problems = [], seen = new Set();
  for (const { line, get } of readSheet(buf, TEAM_COLS, (at) => at.name >= 0 && at.start >= 0)) {
    if (/^exemplo\b/.test(plain(get('name')))) continue;
    const { person, why } = teamPerson(get('name'), get('start'), get('sector'), today);
    const key = person && plain(person.name) + person.start + plain(person.sector);
    if (why || seen.has(key)) { problems.push({ line, title: get('name').slice(0, 60), why: why || 'repetido na planilha' }); continue; }
    seen.add(key); people.push(person);
  }
  return { people, problems };
}
// só saem para a TV os recém-chegados
function teamNow(today) {
  const { welcomeOn, welcomeDays } = db.config;
  const hello = !welcomeOn ? [] : db.team.filter((p) => p.start <= addDays(today, 3) && addDays(p.start, welcomeDays) > today)
    .map((p) => ({ name: p.name, sector: p.sector, photo: p.photo, date: p.start, until: addDays(p.start, welcomeDays - 1) }));
  // years: vazio, só para a TV que ainda estiver aberta na versão anterior
  return { hello: hello.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)), years: [] };
}
const daysTo = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
const countdownsNow = (today) => db.countdowns
  .map(({ title, date, from, link, side, model, art, arte }) => ({ title, date, link, side, model, art, arte, from, days: daysTo(date, today) }))
  .filter((c) => c.days >= 0 && c.days <= c.from).sort((a, b) => a.days - b.days);

// certificados que podem aparecer: vencido sai da TV sozinho
const certsNow = (today) => db.certificates.filter((c) => c.show && (!c.expires || c.expires >= today)).map(({ name, files, expires }) => ({ name, files, expires }));

// fixado: o que a TV mostra sozinho entre as datas escolhidas
function pinNow(today) {
  const p = db.pin;
  if (!p || p.until < today || p.start > addDays(today, 3)) return null;
  const find = (list) => list.find((x) => x.id === p.id);
  let item = null;
  if (p.what === 'video') { const v = find(db.videos.filter(isReady)); item = v && forTv(v); }
  if (p.what === 'countdown') { const c = find(db.countdowns); item = c && c.date >= today && { title: c.title, date: c.date, link: c.link, side: c.side, model: c.model, art: c.art, arte: c.arte, days: daysTo(c.date, today) }; }
  if (['video', 'countdown'].includes(p.what) && !item) return null; // foi excluído
  return { ...p, item };
}
// recados e fitas que valem agora ou começam nos próximos 3 dias
const upcoming = (list, today) => list.filter((x) => (!x.end || x.end >= today) && (!x.start || x.start <= addDays(today, 3)));

// ---------------------------------------------------------------- sessões
const sessions = new Map(); // token -> expira em (ms)
const SESSION_MS = 12 * 60 * 60 * 1000;

function getCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}
function requireAdmin(req, res, next) {
  const token = getCookie(req, 'gc_admin');
  const exp = token && sessions.get(token);
  if (!exp || exp < Date.now()) {
    if (token) sessions.delete(token);
    return res.status(401).json({ error: 'Não autorizado' });
  }
  sessions.set(token, Date.now() + SESSION_MS);
  next();
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// ---------------------------------------------------------------- dados externos (com cache)
const cache = {};
const RETRY_MS = 5 * 60 * 1000; // depois de uma falha, espera antes de tentar de novo (não gasta cota à toa)
async function cached(key, ttlMs, fn) {
  const c = cache[key];
  if (c && Date.now() - c.at < ttlMs) return c.value;
  if (c?.failedAt && Date.now() - c.failedAt < Math.min(ttlMs, RETRY_MS)) return c.value ?? null;
  try {
    const value = await fn();
    cache[key] = { at: Date.now(), value };
    return value;
  } catch (err) {
    console.warn(`[${key}] falhou:`, err.message);
    cache[key] = { at: c?.at ?? 0, value: c?.value ?? null, failedAt: Date.now() };
    return cache[key].value; // mantém o último valor bom se a internet cair
  }
}
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'global-care-tv/1.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function fetchWeather() {
  const { latitude, longitude, timezone } = db.config;
  const key = `weather:${latitude},${longitude}`;
  return cached(key, 15 * 60 * 1000, async () => {
    const u = new URL('https://api.open-meteo.com/v1/forecast');
    u.searchParams.set('latitude', latitude);
    u.searchParams.set('longitude', longitude);
    u.searchParams.set('timezone', timezone);
    u.searchParams.set('current', 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day,uv_index');
    u.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max');
    u.searchParams.set('forecast_days', '6');
    const j = await getJson(u);
    return {
      at: Date.now(),
      uv: j.current.uv_index,
      temp: j.current.temperature_2m,
      feels: j.current.apparent_temperature,
      humidity: j.current.relative_humidity_2m,
      wind: j.current.wind_speed_10m,
      code: j.current.weather_code,
      isDay: j.current.is_day === 1,
      daily: j.daily.time.map((d, i) => ({
        date: d,
        code: j.daily.weather_code[i],
        max: j.daily.temperature_2m_max[i],
        min: j.daily.temperature_2m_min[i],
        rain: j.daily.precipitation_probability_max[i],
      })),
    };
  });
}

// Cotações: AwesomeAPI (tempo real) e, se ela falhar ou estourar a cota gratuita,
// Frankfurter (taxas de referência do Banco Central Europeu, atualizadas uma vez por dia útil).
let awesomeBlockedUntil = 0;
async function ratesAwesome() {
  if (Date.now() < awesomeBlockedUntil) throw new Error('cota esgotada, usando a reserva');
  try {
    const j = await getJson('https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL');
    const pick = (k) => ({ bid: Number(j[k].bid), pct: Number(j[k].pctChange) });
    return { USD: pick('USDBRL'), EUR: pick('EURBRL'), source: 'AwesomeAPI' };
  } catch (err) {
    if (/HTTP 429/.test(err.message)) awesomeBlockedUntil = Date.now() + 60 * 60 * 1000; // cota: espera 1 hora
    throw err;
  }
}
async function ratesFrankfurter() {
  const from = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
  const j = await getJson(`https://api.frankfurter.dev/v1/${from}..?base=USD&symbols=BRL,EUR`);
  const days = Object.keys(j.rates || {}).sort();
  if (!days.length) throw new Error('Frankfurter sem dados');
  const at = (d) => ({ USD: j.rates[d].BRL, EUR: j.rates[d].BRL / j.rates[d].EUR });
  const last = at(days[days.length - 1]);
  const prev = days.length > 1 ? at(days[days.length - 2]) : null;
  const pick = (k) => ({ bid: last[k], pct: prev ? (last[k] / prev[k] - 1) * 100 : null });
  return { USD: pick('USD'), EUR: pick('EUR'), source: 'Frankfurter' };
}
function fetchRates() {
  return cached('rates', 10 * 60 * 1000, async () => {
    try { return await ratesAwesome(); } catch (err) {
      console.warn('[rates] AwesomeAPI:', err.message, '-> usando Frankfurter');
      return ratesFrankfurter();
    }
  });
}

function decodeEntities(s) {
  const code = (n) => { try { return String.fromCodePoint(n); } catch { return ''; } };
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => code(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => code(Number(n)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}
// lê um feed RSS ou Atom: [{ title, at }], do mais novo para o mais antigo, sem notícia com mais de 30 dias
async function readFeed(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'global-care-tv/1.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const enc = (buf.subarray(0, 200).toString('latin1').match(/encoding=["']([\w-]+)/) || [])[1] || 'utf-8';
  let xml; try { xml = new TextDecoder(enc).decode(buf); } catch { xml = buf.toString('utf8'); }
  const min = Date.now() - 30 * 86400000;
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].slice(0, 100).map(([x]) => ({
    title: decodeEntities((x.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || ''),
    at: Date.parse((x.match(/<(?:pubDate|published|dc:date|updated)[^>]*>\s*(?:<!\[CDATA\[)?([^<\]]+)/) || [])[1] || '') || null,
  })).filter((n) => n.title && (n.at === null || n.at > min)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 15);
}
const feed = (url) => cached(`news:${url}`, 15 * 60 * 1000, () => readFeed(url));

// junta as fontes escolhidas, alternando uma notícia de cada
async function fetchNews() {
  const c = db.config;
  const picked = [
    ...NEWS_SOURCES.filter((n) => c.newsSources.includes(n.id)),
    ...c.newsCustom.map((n) => ({ label: n.label, urls: [n.url] })),
  ];
  const lists = await Promise.all(picked.map(async (n) => (await Promise.all(n.urls.map(feed)))
    .flatMap((l) => l || []).sort((a, b) => (b.at || 0) - (a.at || 0)).map((x) => ({ title: x.title, from: n.label }))));
  const perSource = Math.max(4, Math.ceil(20 / Math.max(1, picked.length)));
  const seen = new Set(), taken = lists.map(() => 0), out = [];
  for (let i = 0; i < 40; i++) {
    lists.forEach((l, k) => {
      const n = l[i]; if (!n || taken[k] >= perSource || seen.has(plain(n.title))) return;
      seen.add(plain(n.title)); taken[k]++; out.push(n);
    });
  }
  return out;
}

// ---------------------------------------------------------------- app
const app = express();
// Atrás de um proxy (nginx na VPS, por exemplo), TRUST_PROXY=1 faz o servidor ver o IP real de quem acessa,
// para o limite de tentativas de senha valer por pessoa e não para o proxy inteiro.
if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/', (req, res) => res.redirect('/tv'));
app.get('/tv', (req, res) => res.sendFile(path.join(__dirname, 'public', 'tv.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/sw.js', (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, 'public', 'sw.js')));
// código e estilo são conferidos a cada abertura, para uma atualização valer na hora; imagens e fontes ficam guardadas
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '7d', setHeaders: (res, f) => { if (/\.(js|css)$/.test(f)) res.set('Cache-Control', 'no-cache'); } }));
// nomes de arquivo são únicos, então a TV pode guardar o vídeo em cache por muito tempo
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '365d', immutable: true }));

// --- público (TV)
app.get('/api/state', (req, res) => {
  const today = todayIn(db.config.timezone);
  res.set('Cache-Control', 'no-store');
  res.json({
    version: db.version,
    today,
    config: db.config,
    now: Date.now(),
    // a TV escolhe pelo horário o que passa agora, para funcionar também sem internet
    videos: db.videos.filter((v) => isLive(v, today)).map(forTv),
    // o que começa nos próximos 3 dias: a TV já baixa
    soon: db.videos.filter((v) => !isLive(v, today) && v.start > today && isLive(v, v.start) && v.start <= addDays(today, 3)).map(forTv),
    events: db.config.agendaOn ? currentEvents(today) : [],
    birthdays: db.config.birthdaysOn ? birthdaysNow(today) : { today: [], weekend: [], month: [] },
    team: teamNow(today),
    certificates: certsNow(today),
    countdowns: countdownsNow(today),
    ticker: upcoming(db.ticker, today),
    ribbons: upcoming(db.ribbons, today),
    pin: pinNow(today),
    playNow: (() => {
      if (!db.playNow) return null;
      const v = db.playNow.id && db.videos.find((x) => x.id === db.playNow.id && isReady(x));
      return { at: db.playNow.at, page: db.playNow.page || null, video: v ? forTv(v) : null };
    })(),
  });
});

app.get('/api/info', async (req, res) => {
  const [weather, rates, news] = await Promise.all([
    fetchWeather(),
    db.config.showRates ? fetchRates() : null,
    fetchNews(),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ weather, rates, news: news.map((n) => n.title), newsFrom: news.map((n) => n.from) });
});

// --- login
const loginAttempts = new Map(); // ip -> { n, until }
app.post('/api/login', (req, res) => {
  const ip = req.ip;
  const a = loginAttempts.get(ip) || { n: 0, until: 0 };
  if (a.until > Date.now()) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  if (!safeEqual(req.body?.password || '', ADMIN_PASSWORD)) {
    a.n += 1;
    if (a.n >= 5) { a.until = Date.now() + 5 * 60 * 1000; a.n = 0; }
    loginAttempts.set(ip, a);
    return res.status(401).json({ error: 'Senha incorreta' });
  }
  loginAttempts.delete(ip);
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, Date.now() + SESSION_MS);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.set('Set-Cookie', `gc_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => {
  const token = getCookie(req, 'gc_admin');
  if (token) sessions.delete(token);
  res.set('Set-Cookie', 'gc_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

// --- admin
const VIDEO_EXT = /\.(mp4|m4v|webm|mov)$/i;
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;
const upload = multer({
  storage: multer.diskStorage({
    destination: INCOMING_DIR,
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.mp4').toLowerCase().replace(/[^.a-z0-9]/g, '');
      cb(null, `${Date.now()}-${newId()}${ext}`);
    },
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, PHOTO_EXT.test(file.originalname) || VIDEO_EXT.test(file.originalname) || /^video\//.test(file.mimetype)),
});

function diskInfo() {
  let free = null, total = null;
  try { const s = fs.statfsSync(DATA_DIR); free = s.bavail * s.bsize; total = s.blocks * s.bsize; } catch {}
  const sizeOf = (dir) => fs.readdirSync(dir).reduce((n, f) => { try { return n + fs.statSync(path.join(dir, f)).size; } catch { return n; } }, 0);
  const originals = sizeOf(ORIGINALS_DIR);
  return { free, total, used: sizeOf(UPLOAD_DIR) + sizeOf(INCOMING_DIR) + originals, originals };
}

app.get('/api/admin/data', requireAdmin, (req, res) => {
  const clock = Horario.now(db.config.timezone), { today } = clock;
  res.json({
    today,
    config: db.config,
    events: sortEvents(db.events, today),
    birthdays: [...db.birthdays].sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name)),
    team: [...db.team].sort((a, b) => b.start.localeCompare(a.start) || a.name.localeCompare(b.name)),
    certificates: db.certificates,
    countdowns: db.countdowns,
    ticker: db.ticker,
    ribbons: db.ribbons,
    icons: db.icons,
    pin: db.pin && db.pin.until >= today ? db.pin : null,
    newsCatalog: NEWS_SOURCES.map(({ id, name }) => ({ id, name })),
    maxUploadMb: MAX_UPLOAD_MB,
    converter: !!FFMPEG,
    disk: diskInfo(),
    videos: db.videos.map((v) => ({
      ...v,
      ...(isText(v) ? { made: madeOn(v) } : {}),
      url: v.file ? `/uploads/${v.file}` : null,
      live: isLive(v, today),
      last: lastDay(v),
      onNow: isLive(v, today) && Horario.fits(v, clock),
      progress: v.status === 'processing' ? progress.get(v.id) || {} : undefined,
    })),
  });
});

app.post('/api/admin/videos', requireAdmin, (req, res) => {
  // recusa logo de cara se não houver espaço (o original + margem de 1 GB)
  const incoming = Number(req.headers['content-length'] || 0);
  const { free } = diskInfo();
  if (free !== null && incoming && free < incoming + GB) {
    return res.status(507).json({ error: 'Sem espaço no servidor para este arquivo. Exclua itens antigos e tente de novo.' });
  }
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (req.file) fs.rm(req.file.path, { force: true }, () => {});
      return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `Arquivo maior que ${(MAX_UPLOAD_MB / 1024).toFixed(1).replace('.', ',')} GB` : err.message });
    }
    if (!req.file) return res.status(400).json({ error: 'Envie um vídeo (MP4 ou MOV) ou uma foto (JPG, PNG ou WebP).' });
    const photo = PHOTO_EXT.test(req.file.originalname);
    if (photo && req.file.size > PHOTO_MAX_MB * 1024 * 1024) {
      fs.rm(req.file.path, { force: true }, () => {});
      return res.status(400).json({ error: `Foto maior que ${PHOTO_MAX_MB} MB` });
    }
    const v = {
      id: newId(),
      type: photo ? 'image' : 'video',
      ...(photo ? { seconds: photoSeconds(req.body.seconds) } : {}),
      title: String(req.body.title || req.file.originalname).slice(0, 120),
      file: null,
      source: req.file.filename,      // original em data/incoming
      originalSize: req.file.size,
      size: 0,
      status: 'processing',
      start: dateOr(req.body.start),
      end: dateOr(req.body.end),
      permanent: req.body.permanent === '1',
      days: cleanDays(req.body.days),
      from: isTime(req.body.from) ? req.body.from : '',
      to: isTime(req.body.to) && req.body.to !== req.body.from ? req.body.to : '',
      link: cleanLink(req.body.link) || '',
      arte: Arte.clean(parseJson(req.body.arte)),
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.videos.push(v);
    saveDb();
    prepare(v);
    res.json(v);
  });
});

app.get('/api/admin/videos/:id/original', requireAdmin, (req, res) => {
  const v = db.videos.find((x) => x.id === req.params.id);
  if (!v || !v.original) return res.status(404).json({ error: 'Original não disponível' });
  const ext = path.extname(v.original);
  let name = (v.title || (isPhoto(v) ? 'foto' : 'video')).replace(/[\\/:*?"<>|]+/g, ' ').trim();
  if (!name.toLowerCase().endsWith(ext)) name += ext;
  res.download(path.join(ORIGINALS_DIR, v.original), name);
});

// aplica no item o que veio do painel; devolve o erro, se houver, sem mudar nada
function editItem(v, b) {
  for (const k of ['start', 'end']) if (typeof b[k] === 'string' && b[k] && !isDate(b[k])) return 'Data inválida';
  const from = b.from ?? v.from ?? '', to = b.to ?? v.to ?? '';
  if ((from && !isTime(from)) || (to && !isTime(to))) return 'Horário inválido';
  if (from && from === to) return 'O horário de início e de fim são iguais';
  const link = b.link === undefined ? v.link || '' : cleanLink(b.link);
  if (link === null) return 'Link inválido';
  const start = b.start ?? v.start, end = b.end ?? v.end;
  if (start && end && start > end) return 'A data final é antes da inicial';
  const title = typeof b.title === 'string' ? b.title.trim().slice(0, isText(v) ? 80 : 120) : v.title;
  const text = typeof b.text === 'string' ? b.text.replace(/\r/g, '').trim() : v.text;
  if (isText(v) && !title) return 'Escreva o título do comunicado';
  if (isText(v) && !text) return 'Escreva o texto do comunicado';
  if (isText(v) && text.length > TEXT_MAX) return `O texto passou de ${TEXT_MAX} letras`;
  Object.assign(v, { title, start, end, link, from, to });
  if (isText(v)) { v.text = text; if (b.side !== undefined) v.side = cleanSide(b.side); }
  else if (b.arte) v.arte = Arte.clean(b.arte);
  if (Array.isArray(b.days)) v.days = cleanDays(b.days);
  if (typeof b.permanent === 'boolean') v.permanent = b.permanent;
  if (typeof b.active === 'boolean') v.active = b.active;
  if ((isPhoto(v) || isText(v)) && b.seconds !== undefined) v.seconds = photoSeconds(b.seconds);
  return '';
}

app.patch('/api/admin/videos/:id', requireAdmin, (req, res) => {
  const v = db.videos.find((x) => x.id === req.params.id);
  if (!v) return res.status(404).json({ error: 'Item não encontrado' });
  const error = editItem(v, req.body || {});
  if (error) return res.status(400).json({ error });
  saveDb();
  res.json(v);
});

app.post('/api/admin/comunicados', requireAdmin, (req, res) => {
  const v = { id: newId(), type: 'text', title: '', text: '', seconds: TEXT_SECONDS, status: 'ready', start: '', end: '', permanent: false, days: [], active: true, createdAt: new Date().toISOString() };
  const error = editItem(v, req.body || {});
  if (error) return res.status(400).json({ error });
  db.videos.push(v);
  saveDb();
  res.json(v);
});

app.post('/api/admin/videos/reorder', requireAdmin, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const byId = new Map(db.videos.map((v) => [v.id, v]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
  const rest = db.videos.filter((v) => !ids.includes(v.id));
  db.videos = [...ordered, ...rest];
  saveDb();
  res.json({ ok: true });
});

app.delete('/api/admin/videos/:id', requireAdmin, (req, res) => {
  const i = db.videos.findIndex((x) => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Item não encontrado' });
  const [v] = db.videos.splice(i, 1);
  if (current && current.id === v.id) current.proc?.kill();
  removeFiles(v);
  saveDb();
  res.json({ ok: true });
});

// "Passar agora": a TV percebe na próxima consulta (até ~15 s) e coloca o vídeo no destaque
app.post('/api/admin/play-now', requireAdmin, (req, res) => {
  const page = req.body?.page;
  if (page) { // agenda, aniversários ou contagem
    const today = todayIn(db.config.timezone), b = birthdaysNow(today);
    const why = {
      agenda: !db.config.agendaOn ? 'A agenda está desligada. Ligue e salve primeiro.' : !currentEvents(today).length && 'Nenhum evento em cartaz',
      birthdays: !db.config.birthdaysOn ? 'Os aniversários estão desligados.' : !b.month.length && !b.weekend.length && 'Ninguém da lista faz aniversário este mês',
      team: !teamNow(today).hello.some((p) => p.date <= today) && 'Ninguém entrou há pouco tempo',
      certificates: !certsNow(today).length && 'Nenhum certificado válido para mostrar',
      countdown: !countdownsNow(today).length && 'Nenhuma contagem para mostrar hoje',
    }[page];
    if (why !== false) return res.status(400).json({ error: why || 'Página desconhecida' });
    db.playNow = { id: null, page, at: Date.now() };
    saveDb();
    return res.json({ ok: true });
  }
  const id = req.body?.id || null;
  if (id && !db.videos.some((v) => v.id === id && isReady(v))) return res.status(404).json({ error: 'Este item ainda não está pronto' });
  db.playNow = { id, at: Date.now() };
  saveDb();
  res.json({ ok: true });
});

app.put('/api/admin/config', requireAdmin, (req, res) => {
  const b = req.body || {};
  const c = db.config;
  const num = (x, min, max, def) => (Number.isFinite(Number(x)) ? Math.min(max, Math.max(min, Number(x))) : def);
  if (b.cityName) c.cityName = String(b.cityName).slice(0, 80);
  if (typeof b.cityRegion === 'string') c.cityRegion = b.cityRegion.slice(0, 40);
  if (b.latitude !== undefined) c.latitude = num(b.latitude, -90, 90, c.latitude);
  if (b.longitude !== undefined) c.longitude = num(b.longitude, -180, 180, c.longitude);
  if (b.timezone) c.timezone = String(b.timezone);
  if (b.slideSeconds !== undefined) c.slideSeconds = num(b.slideSeconds, 4, 120, c.slideSeconds);
  if (b.retentionDays !== undefined) c.retentionDays = Math.round(num(b.retentionDays, 0, 3650, c.retentionDays));
  if (typeof b.showRates === 'boolean') c.showRates = b.showRates;
  if (Array.isArray(b.newsSources)) c.newsSources = NEWS_SOURCES.map((n) => n.id).filter((id) => b.newsSources.includes(id));
  if (Array.isArray(b.newsCustom)) {
    c.newsCustom = b.newsCustom.slice(0, 10).map((n) => ({ url: cleanLink(n?.url), label: String(n?.label || '').trim().slice(0, 30) }))
      .filter((n) => n.url).map((n) => ({ ...n, label: n.label || new URL(n.url).hostname.replace(/^www\./, '') }));
  }
  for (const k of ['birthdaysOn', 'welcomeOn', 'tipsOn']) if (typeof b[k] === 'boolean') c[k] = b[k];
  if (b.welcomeDays !== undefined) c.welcomeDays = Math.round(num(b.welcomeDays, 1, 60, c.welcomeDays));
  if (['lenta', 'normal', 'rapida'].includes(b.tickerSpeed)) c.tickerSpeed = b.tickerSpeed;
  if (b.tips && typeof b.tips === 'object') {
    c.tips = Object.fromEntries(Dicas.list.filter((t) => b.tips[t.id]).map((t) => {
      const x = b.tips[t.id], text = (v, max, def) => String(v ?? '').trim().slice(0, max) || def; // em branco volta ao texto padrão
      return [t.id, { on: x.on !== false, title: text(x.title, 60, t.title), text: text(x.text, 220, t.text) }];
    }));
  }
  if (typeof b.agendaOn === 'boolean') c.agendaOn = b.agendaOn;
  if (b.agendaEvery !== undefined) c.agendaEvery = Math.round(num(b.agendaEvery, 1, 50, c.agendaEvery));
  if (b.agendaSeconds !== undefined) c.agendaSeconds = Math.round(num(b.agendaSeconds, 5, 120, c.agendaSeconds));
  if (b.arte) c.arte = { ...Arte.clean(b.arte), count: '' };
  if (typeof b.comNote === 'string') c.comNote = b.comNote.replace(/\s+/g, ' ').trim().slice(0, 500) || DEFAULT_DB.config.comNote;
  if (typeof b.agendaNote === 'string') c.agendaNote = b.agendaNote.trim().slice(0, 90);
  saveDb();
  res.json(c);
});

// confere um link RSS antes de a pessoa adicionar
app.post('/api/admin/noticias/testar', requireAdmin, async (req, res) => {
  const url = cleanLink(req.body?.url);
  if (!url) return res.status(400).json({ error: 'Link inválido' });
  try {
    const list = await readFeed(url);
    if (!list.length) return res.status(400).json({ error: 'Esse link não tem notícias dos últimos 30 dias, ou não é um RSS' });
    res.json({ url, count: list.length, first: list[0].title });
  } catch { res.status(400).json({ error: 'Esse link não respondeu. Confira o endereço.' }); }
});

// --- agenda cultural (planilha CSV preenchida pela equipe)
app.get('/api/admin/agenda/modelo', requireAdmin, (req, res) => sendCsv(res, 'modelo-agenda-cultural.csv', AGENDA_EXAMPLES));
app.get('/api/admin/agenda/planilha', requireAdmin, (req, res) =>
  sendCsv(res, 'agenda-cultural.csv', sortEvents(db.events, todayIn(db.config.timezone))));
app.post('/api/admin/agenda', requireAdmin, express.raw({ type: () => true, limit: '2mb' }), (req, res) => {
  let out;
  try { out = parseAgenda(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), todayIn(db.config.timezone)); }
  catch (err) { return res.status(400).json({ error: err.message }); }
  if (!out.events.length) return res.status(400).json({ error: 'Nenhum evento válido na planilha. A agenda atual não mudou.', problems: out.problems });
  const key = (e) => [e.title, e.place, e.start, e.end, e.when].join('|').toLowerCase();
  const base = req.query.somar === '1' ? db.events : [];
  const seen = new Set(base.map(key));
  const fresh = out.events.filter((e) => !seen.has(key(e)) && seen.add(key(e)));
  if (base.length + fresh.length > 300) return res.status(400).json({ error: 'A agenda aceita até 300 eventos.' });
  db.events = [...base, ...fresh];
  saveDb();
  res.json({ added: fresh.length, repeated: out.events.length - fresh.length, problems: out.problems });
});
app.delete('/api/admin/agenda/:id', requireAdmin, (req, res) => {
  const n = db.events.length;
  db.events = db.events.filter((e) => e.id !== req.params.id);
  if (db.events.length === n) return res.status(404).json({ error: 'Evento não encontrado' });
  saveDb();
  res.json({ ok: true });
});

// --- aniversários (planilha) e contagem regressiva
const BIRTHDAY_EXAMPLES = [
  { name: 'EXEMPLO: Maria Silva', day: '26/12', sector: 'Recepção' },
  { name: 'EXEMPLO: linhas que começam com EXEMPLO são ignoradas', day: '05/01', sector: 'Só dia e mês, sem o ano' },
];
app.get('/api/admin/aniversarios/modelo', requireAdmin, (req, res) => sendCsv(res, 'modelo-aniversarios.csv', BIRTHDAY_EXAMPLES, BIRTHDAY_COLS));
app.get('/api/admin/aniversarios/planilha', requireAdmin, (req, res) =>
  sendCsv(res, 'aniversarios.csv', db.birthdays.map((p) => ({ ...p, day: p.day.split('-').reverse().join('/') })), BIRTHDAY_COLS));
app.post('/api/admin/aniversarios', requireAdmin, express.raw({ type: () => true, limit: '2mb' }), (req, res) => {
  let out;
  try { out = parseBirthdays(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)); }
  catch (err) { return res.status(400).json({ error: err.message }); }
  if (!out.people.length) return res.status(400).json({ error: 'Nenhuma pessoa válida na planilha. A lista atual não mudou.', problems: out.problems });
  if (out.people.length > 3000) return res.status(400).json({ error: 'A lista aceita até 3000 pessoas.' });
  db.birthdays = out.people;
  saveDb();
  res.json({ added: out.people.length, problems: out.problems });
});
app.delete('/api/admin/aniversarios/:id', requireAdmin, (req, res) => {
  const all = req.params.id === 'todos', n = db.birthdays.length;
  db.birthdays = all ? [] : db.birthdays.filter((p) => p.id !== req.params.id);
  if (!all && db.birthdays.length === n) return res.status(404).json({ error: 'Pessoa não encontrada' });
  saveDb();
  res.json({ ok: true });
});

// boas-vindas
const TEAM_EXAMPLES = [
  { name: 'Exemplo: Ana Souza', start: '14/12/2026', sector: 'Marketing' },
  { name: 'Exemplo: Bruno Lima', start: '05/01/2027', sector: 'Recursos Humanos' },
];
app.get('/api/admin/equipe/modelo', requireAdmin, (req, res) => sendCsv(res, 'modelo-boas-vindas.csv', TEAM_EXAMPLES, TEAM_COLS));
app.get('/api/admin/equipe/planilha', requireAdmin, (req, res) =>
  sendCsv(res, 'boas-vindas.csv', db.team.map((p) => ({ ...p, start: p.start.split('-').reverse().join('/') })), TEAM_COLS));
app.post('/api/admin/equipe', requireAdmin, express.raw({ type: () => true, limit: '2mb' }), (req, res) => {
  let out;
  try { out = parseTeam(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), todayIn(db.config.timezone)); }
  catch (err) { return res.status(400).json({ error: err.message }); }
  if (!out.people.length) return res.status(400).json({ error: 'Nenhuma pessoa válida na planilha. A lista atual não mudou.', problems: out.problems });
  if (out.people.length > 3000) return res.status(400).json({ error: 'A lista aceita até 3000 pessoas.' });
  const old = db.team, who = (p) => plain(p.name) + p.start;
  for (const p of out.people) { const same = old.find((o) => o.photo && who(o) === who(p)); if (same) p.photo = same.photo; } // quem continua na lista mantém a foto
  db.team = out.people;
  saveDb();
  dropPhotos(old);
  res.json({ added: out.people.length, problems: out.problems });
});
// apaga as fotos que ninguém mais usa
function dropPhotos(people) {
  for (const { photo } of people) if (photo && !db.team.some((p) => p.photo === photo)) fs.rm(path.join(UPLOAD_DIR, photo), { force: true }, () => {});
}
// foto opcional: o painel já manda o JPG quadrado, enquadrado no rosto. Sem corpo, tira a foto
app.post('/api/admin/equipe/:id/foto', requireAdmin, express.raw({ type: () => true, limit: '2mb' }), (req, res) => {
  const i = db.team.findIndex((p) => p.id === req.params.id), jpg = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (i < 0) return res.status(404).json({ error: 'Pessoa não encontrada' });
  if (jpg.length && jpg.subarray(0, 3).toString('hex') !== 'ffd8ff') return res.status(400).json({ error: 'Este arquivo não é uma foto' });
  const old = db.team[i], photo = jpg.length ? `foto-${newId()}.jpg` : undefined;
  if (photo) fs.writeFileSync(path.join(UPLOAD_DIR, photo), jpg);
  db.team[i] = { ...old, photo };
  saveDb();
  dropPhotos([old]);
  res.json(db.team[i]);
});
app.post('/api/admin/equipe/pessoa', requireAdmin, (req, res) => {
  const { person, why } = teamPerson(req.body?.name, req.body?.start, req.body?.sector, todayIn(db.config.timezone));
  if (why) return res.status(400).json({ error: why[0].toUpperCase() + why.slice(1) });
  if (db.team.length >= 3000) return res.status(400).json({ error: 'A lista aceita até 3000 pessoas.' });
  db.team.push(person);
  saveDb();
  res.json(person);
});
app.delete('/api/admin/equipe/:id', requireAdmin, (req, res) => {
  const all = req.params.id === 'todos', old = db.team, n = old.length;
  db.team = all ? [] : db.team.filter((p) => p.id !== req.params.id);
  if (!all && db.team.length === n) return res.status(404).json({ error: 'Pessoa não encontrada' });
  saveDb();
  dropPhotos(old);
  res.json({ ok: true });
});

// certificados: o painel transforma cada página do PDF em JPG e envia uma por uma. Só valem depois de salvar
app.post('/api/admin/certificados/pagina', requireAdmin, express.raw({ type: () => true, limit: '12mb' }), (req, res) => {
  const jpg = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (jpg.subarray(0, 3).toString('hex') !== 'ffd8ff') return res.status(400).json({ error: 'Este arquivo não é uma imagem' });
  const file = `certificado-${newId()}.jpg`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), jpg);
  res.json({ file });
});
app.post('/api/admin/certificados', requireAdmin, (req, res) => {
  const b = req.body || {}, old = db.certificates.find((c) => c.id === b.id);
  const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 70), files = (Array.isArray(b.files) ? b.files : []).slice(0, 10);
  if (b.id && !old) return res.status(404).json({ error: 'Este documento foi excluído' });
  if (!old && db.certificates.length >= 100) return res.status(400).json({ error: 'A lista aceita até 100 documentos' });
  if (!name) return res.status(400).json({ error: 'Escreva o nome do documento' });
  if (!files.length || !files.every((f) => /^certificado-[0-9a-f]+\.jpg$/.test(f) && fs.existsSync(path.join(UPLOAD_DIR, f)))) return res.status(400).json({ error: 'Envie o arquivo do documento' });
  if (b.expires && !isDate(b.expires)) return res.status(400).json({ error: 'Confira a data de validade' });
  const item = { id: old?.id || newId(), name, files, expires: b.expires || '', show: b.show !== false };
  db.certificates = old ? db.certificates.map((c) => (c === old ? item : c)) : [...db.certificates, item];
  saveDb();
  dropPages(old);
  res.json(item);
});
app.delete('/api/admin/certificados/:id', requireAdmin, (req, res) => {
  const old = db.certificates.find((c) => c.id === req.params.id);
  if (!old) return res.status(404).json({ error: 'Documento não encontrado' });
  db.certificates = db.certificates.filter((c) => c !== old);
  saveDb();
  dropPages(old);
  res.json({ ok: true });
});
app.get('/api/admin/certificados', requireAdmin, (req, res) => res.json(db.certificates));
function dropPages(old) {
  for (const f of old?.files || []) if (!db.certificates.some((c) => c.files.includes(f))) fs.rm(path.join(UPLOAD_DIR, f), { force: true }, () => {});
}

app.put('/api/admin/contagens', requireAdmin, (req, res) => {
  const out = [];
  for (const c of (Array.isArray(req.body) ? req.body : []).slice(0, 20)) {
    const title = String(c.title || '').trim().slice(0, 80), link = cleanLink(c.link);
    if (!title) return res.status(400).json({ error: 'Falta o nome de uma das contagens' });
    if (!isDate(c.date)) return res.status(400).json({ error: `Confira a data de "${title}"` });
    if (link === null) return res.status(400).json({ error: `Link inválido em "${title}"` });
    const art = /^[\w-]+\.(jpe?g|png|webp)$/i.test(c.art || '') ? c.art : ''; // fundo próprio, já enviado
    if (art && !fs.existsSync(path.join(UPLOAD_DIR, art))) return res.status(400).json({ error: `Envie de novo a arte de "${title}"` });
    out.push({ id: c.id || newId(), title, date: c.date, from: Math.round(Math.min(365, Math.max(0, Number(c.from) || 0))), link, side: cleanSide(c.side), model: c.model === 'titulo' ? 'titulo' : '', art, arte: { ...Arte.clean(c.arte), count: '' } });
  }
  const gone = db.countdowns.map((c) => c.art).filter((a) => a && !out.some((c) => c.art === a));
  db.countdowns = out;
  saveDb();
  for (const a of gone) fs.rm(path.join(UPLOAD_DIR, a), { force: true }, () => {});
  res.json(out);
});
// arte de fundo de uma contagem: fica guardada, e só vale depois de salvar
app.post('/api/admin/contagens/arte', requireAdmin, (req, res) => upload.single('file')(req, res, (err) => {
  const f = req.file, drop = () => f && fs.rm(f.path, { force: true }, () => {});
  if (err || !f || !PHOTO_EXT.test(f.originalname)) { drop(); return res.status(400).json({ error: 'Envie uma foto JPG, PNG ou WebP' }); }
  if (f.size > PHOTO_MAX_MB * 1024 * 1024) { drop(); return res.status(400).json({ error: `Foto maior que ${PHOTO_MAX_MB} MB` }); }
  makePhoto(f.filename, newId(), (name, ok, error) => { drop(); if (ok) res.json({ art: name }); else res.status(400).json({ error }); });
}));

// período com datas opcionais; devolve o texto do erro, se houver
function badPeriod(x, name) {
  if ((x.start && !isDate(x.start)) || (x.end && !isDate(x.end))) return `Confira as datas de "${name}"`;
  return x.start && x.end && x.end < x.start ? `Em "${name}", o fim vem antes do começo` : '';
}

app.put('/api/admin/rodape', requireAdmin, (req, res) => {
  const out = [];
  for (const r of (Array.isArray(req.body) ? req.body : []).slice(0, 30)) {
    const item = { id: String(r.id || newId()), text: String(r.text || '').replace(/\s+/g, ' ').trim().slice(0, 160), start: r.start || '', end: r.end || '' };
    if (!item.text) return res.status(400).json({ error: 'Falta o texto de um dos recados' });
    const bad = badPeriod(item, item.text.slice(0, 40));
    if (bad) return res.status(400).json({ error: bad });
    out.push(item);
  }
  db.ticker = out;
  saveDb();
  res.json(out);
});

app.put('/api/admin/fitas', requireAdmin, (req, res) => {
  const out = [];
  for (const f of (Array.isArray(req.body) ? req.body : []).slice(0, 60)) {
    const title = String(f.title || '').replace(/\s+/g, ' ').trim().slice(0, 36);
    if (!title) return res.status(400).json({ error: 'Escreva o título da fita' });
    const icon = Fitas.file(f.model);
    if (icon ? !db.icons.some((i) => i.file === icon) : !Fitas.has(f.model)) return res.status(400).json({ error: `Escolha o modelo de "${title}"` });
    if (!Fitas.isColor(f.color)) return res.status(400).json({ error: `Escolha a cor de "${title}"` });
    const bad = !f.start || !f.end ? `Escolha as datas de "${title}"` : badPeriod(f, title);
    if (bad) return res.status(400).json({ error: bad });
    out.push({ id: String(f.id || newId()), model: f.model, color: f.color, title, start: f.start, end: f.end });
  }
  db.ribbons = out.sort((a, b) => a.start.localeCompare(b.start));
  saveDb();
  res.json(db.ribbons);
});

// ícones próprios: o painel já manda o PNG recortado e no tamanho certo
app.post('/api/admin/fitas/icone', requireAdmin, express.raw({ type: () => true, limit: '2mb' }), (req, res) => {
  const png = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return res.status(400).json({ error: 'Este arquivo não é uma imagem' });
  if (db.icons.length >= 40) return res.status(400).json({ error: 'A galeria aceita até 40 ícones próprios. Exclua algum que não usa mais.' });
  const icon = { file: `icone-${newId()}.png`, name: String(req.query.nome || '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Ícone' };
  fs.writeFileSync(path.join(UPLOAD_DIR, icon.file), png);
  db.icons.push(icon);
  saveDb();
  res.json(icon);
});
app.delete('/api/admin/fitas/icone/:file', requireAdmin, (req, res) => {
  const icon = db.icons.find((i) => i.file === req.params.file);
  if (!icon) return res.status(404).json({ error: 'Ícone não encontrado' });
  const used = db.ribbons.find((f) => Fitas.file(f.model) === icon.file);
  if (used) return res.status(400).json({ error: `Este ícone está na fita "${used.title}". Troque ou exclua a fita primeiro.` });
  db.icons = db.icons.filter((i) => i !== icon);
  saveDb();
  fs.rm(path.join(UPLOAD_DIR, icon.file), { force: true }, () => {});
  res.json({ ok: true });
});

app.put('/api/admin/fixar', requireAdmin, (req, res) => {
  const { what, id = '', start, until } = req.body || {};
  if (!what) { db.pin = null; saveDb(); return res.json(null); } // voltar ao normal
  const today = todayIn(db.config.timezone);
  if (!isDate(start) || !isDate(until)) return res.status(400).json({ error: 'Confira as datas' });
  if (until < today) return res.status(400).json({ error: 'O último dia precisa ser de hoje em diante' });
  if (until < start) return res.status(400).json({ error: 'O fim vem antes do começo' });
  const has = (list) => list.some((x) => x.id === id);
  const first = start > today ? start : today;
  const why = {
    video: !has(db.videos.filter(isReady)) && 'Este item ainda não está pronto ou foi excluído',
    countdown: !db.countdowns.some((c) => c.id === id && c.date >= first) && 'Esta contagem já terá acabado',
    agenda: !db.config.agendaOn ? 'A agenda está desligada' : !db.events.some((e) => e.end >= first) && 'Nenhum evento em cartaz nesses dias',
    birthdays: !db.config.birthdaysOn ? 'Os aniversários estão desligados' : !db.birthdays.some((p) => p.day.startsWith(first.slice(5, 7))) && 'Ninguém da lista faz aniversário nesse mês',
    certificates: !certsNow(first).length && 'Nenhum certificado válido nesses dias',
    team: !teamNow(first).hello.length && 'Ninguém para mostrar nesses dias',
  }[what];
  if (why !== false) return res.status(400).json({ error: why || 'Escolha o que fixar' });
  db.pin = { what, id: String(id), start, until };
  saveDb();
  res.json(db.pin);
});

// Local do clima: bairro, CEP, endereço ou cidade, pelo OpenStreetMap.
// Sem resposta dele, a busca de cidades do Open-Meteo fica de reserva.
const UF_ZONES = { AC: 'Rio_Branco', AM: 'Manaus', MS: 'Campo_Grande', MT: 'Cuiaba', RO: 'Porto_Velho', RR: 'Boa_Vista' };
const ufZone = (uf) => `America/${UF_ZONES[uf] || 'Sao_Paulo'}`;
async function searchPlaces(q, isCep) {
  const u = new URL('https://nominatim.openstreetmap.org/search');
  for (const [k, v] of Object.entries({ q, format: 'jsonv2', addressdetails: 1, limit: 8, layer: 'address', countrycodes: 'br', 'accept-language': 'pt-BR' })) u.searchParams.set(k, v);
  const seen = new Set();
  return (await getJson(u)).filter((r) => !isCep || (r.addresstype === 'postcode' && r.name === q)).map((r) => {
    const a = r.address || {}, type = r.addresstype;
    const uf = String(a['ISO3166-2-lvl4'] || '').slice(3);
    const city = a.city || a.town || a.village || a.municipality;
    if (!uf || !city) return null; // estado, região, país
    const own = ['suburb', 'neighbourhood', 'quarter', 'district', 'city_district', 'hamlet'].includes(type);
    const isCity = ['city', 'town', 'village', 'municipality'].includes(type);
    const area = own ? r.name : isCity ? '' : a.suburb || a.neighbourhood || a.quarter || '';
    const pos = { latitude: Number(r.lat), longitude: Number(r.lon), timezone: ufZone(uf) };
    return area && area !== city ? { name: area, region: city, detail: `${city}, ${uf}`, ...pos } : { name: isCity ? r.name : city, region: uf, detail: uf, ...pos };
  }).filter((p) => p && !seen.has(p.name + p.detail) && seen.add(p.name + p.detail));
}
// CEP que o mapa não conhece, ou conhece sem o bairro: descobre o bairro pelo CEP e procura o bairro
async function placeByCep(cep) {
  const c = await getJson(`https://brasilapi.com.br/api/cep/v2/${cep}`);
  const area = String(c.neighborhood || '').split('/').map((x) => x.replace(/\.+$/, '').trim()).filter(Boolean).sort((a, b) => a.length - b.length)[0]; // "Nome comprido/Nome curto."
  await new Promise((r) => setTimeout(r, 1000)); // o mapa pede no máximo uma busca por segundo
  const found = await searchPlaces([area, c.city, c.state].filter(Boolean).join(', ')).catch(() => []);
  if (found.length) return found.slice(0, 1);
  const { latitude, longitude } = c.location?.coordinates || {};
  if (!latitude || !longitude) return [];
  const pos = { latitude: Number(latitude), longitude: Number(longitude), timezone: ufZone(c.state) };
  return [area ? { name: area, region: c.city, detail: `${c.city}, ${c.state}`, ...pos } : { name: c.city, region: c.state, detail: c.state, ...pos }];
}
async function searchCities(q) {
  const u = new URL('https://geocoding-api.open-meteo.com/v1/search');
  u.searchParams.set('name', q.split(',')[0].trim());
  u.searchParams.set('count', '6');
  u.searchParams.set('language', 'pt');
  return ((await getJson(u)).results || []).map((r) => {
    const area = r.feature_code === 'PPLX' && r.admin2; // bairro
    return { name: r.name, region: area || r.admin1 || '', detail: [area, r.admin1, r.country].filter(Boolean).join(', '), latitude: r.latitude, longitude: r.longitude, timezone: r.timezone };
  });
}
app.get('/api/admin/geocode', requireAdmin, async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q) return res.json([]);
  const cep = /^\d{5}-?\d{3}$/.test(q) && q.replace('-', '');
  const byMap = () => searchPlaces(`${cep.slice(0, 5)}-${cep.slice(5)}`, true);
  const ways = cep ? [async () => (await byMap()).filter((p) => p.detail !== p.region), () => placeByCep(cep)] : [() => searchPlaces(q), () => searchCities(q)];
  let answered = false;
  for (const way of ways) {
    try {
      const list = await way();
      answered = true;
      if (list.length) return res.json(list);
    } catch (err) { /* tenta o próximo */ }
  }
  if (answered) return res.json([]);
  res.status(502).json({ error: 'Não foi possível buscar o local agora.' });
});

// ---------------------------------------------------------------- conversão de vídeos
// Converte cada vídeo enviado para um MP4 leve que qualquer TV roda:
// cabe em 1080x1350 (Full HD) sem nunca aumentar vídeo menor, H.264, até 30 quadros/s,
// som AAC, pronto para começar a tocar rápido. O original fica guardado em data/originais.
const progress = new Map(); // id -> { pct, secs } (só em memória; sem pct quando o arquivo não diz a duração)
const STUCK_MS = Number(process.env.CONVERT_STUCK_MIN || 10) * 60000; // conversor sem dar sinal por esse tempo: desiste e avisa
const queue = [];
let current = null;         // { id, proc }

function removeFiles(v) {
  if (v.file) fs.rm(path.join(UPLOAD_DIR, v.file), { force: true }, () => {});
  if (v.source) fs.rm(path.join(INCOMING_DIR, v.source), { force: true }, () => {});
  if (v.original) fs.rm(path.join(ORIGINALS_DIR, v.original), { force: true }, () => {});
}
// vídeo vai para a fila (um por vez); foto é rápida e não espera os vídeos
function prepare(v) { if (isPhoto(v)) convertPhoto(v); else enqueue(v.id); }

// fim da conversão, com ou sem erro: atualiza o item e arruma os arquivos
function settle(v, outName, ok, error) {
  const input = path.join(INCOMING_DIR, v.source);
  const output = path.join(UPLOAD_DIR, outName);
  progress.delete(v.id);
  if (!db.videos.includes(v)) { fs.rm(output, { force: true }, () => {}); return; } // excluído no meio
  let outSize = 0;
  if (ok) { try { outSize = fs.statSync(output).size; } catch { ok = false; error = 'O arquivo convertido sumiu. Envie de novo.'; } }
  if (ok) {
    v.file = outName;
    v.size = outSize;
    v.status = 'ready';
    if (FFMPEG) { // guarda o original (o arquivo enviado) até o item ser apagado
      const origName = `${v.id}${path.extname(v.source).toLowerCase() || '.mp4'}`;
      try { fs.renameSync(input, path.join(ORIGINALS_DIR, origName)); v.original = origName; }
      catch { fs.rm(input, { force: true }, () => {}); }
    }
    delete v.error;
  } else {
    v.status = 'error';
    v.error = error || 'Não foi possível converter este arquivo.';
    fs.rm(output, { force: true }, () => {});
    fs.rm(input, { force: true }, () => {});
  }
  delete v.source;
  saveDb();
}

// Foto: JPG que cabe em 1080x1350, sem aumentar foto menor; fundo transparente vira branco.
const photosInProgress = new Set(); // arquivos sendo gerados agora
function convertPhoto(v) { makePhoto(v.source, v.id, (outName, ok, error) => settle(v, outName, ok, error)); }
// foto recebida -> JPG do tamanho da TV
function makePhoto(source, id, done) {
  const input = path.join(INCOMING_DIR, source);
  const outName = `${Date.now()}-${id}${FFMPEG ? '.jpg' : path.extname(source)}`;
  const output = path.join(UPLOAD_DIR, outName);
  if (!FFMPEG) {
    try { fs.renameSync(input, output); } catch (e) { return done(outName, false, e.message); }
    return done(outName, true);
  }
  photosInProgress.add(outName);
  execFile(FFMPEG, [
    '-hide_banner', '-nostdin', '-y', '-i', input,
    '-vf', "scale='min(1080,iw)':'min(1350,ih)':force_original_aspect_ratio=decrease:flags=lanczos,"
      + 'format=rgba,split[a][b];[a]lutrgb=r=255:g=255:b=255:a=255[w];[w][b]overlay=format=rgb,format=yuvj444p',
    '-frames:v', '1', '-q:v', '2', output,
  ], { timeout: 60000, maxBuffer: 4 * 1024 * 1024 }, (err, out, stderr) => {
    photosInProgress.delete(outName);
    if (err) console.warn(`[foto] falhou (${id}):`, String(stderr || err.message).split('\n').slice(-4).join(' | '));
    done(outName, !err, 'Arquivo de foto inválido ou corrompido.');
  });
}

function enqueue(id) { if (!queue.includes(id)) queue.push(id); runQueue(); }
const toSec = (t) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };

function runQueue() {
  if (current) return;
  const id = queue.shift();
  if (!id) return;
  const v = db.videos.find((x) => x.id === id);
  if (!v || v.status !== 'processing') return runQueue();
  const input = path.join(INCOMING_DIR, v.source);
  const outName = `${Date.now()}-${v.id}.mp4`;
  const output = path.join(UPLOAD_DIR, outName);

  const finish = (ok, error) => { current = null; settle(v, outName, ok, error); runQueue(); };

  if (!FFMPEG) { // sem conversor: usa o arquivo como veio
    try { fs.renameSync(input, output); } catch (e) { return finish(false, e.message); }
    return finish(true);
  }

  const convert = () => run([
    // reduz para caber em 1080x1350, mas nunca aumenta um vídeo menor que isso
    '-vf', "scale='min(1080,iw)':'min(1350,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
    '-fpsmax', '30',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-maxrate', '8M', '-bufsize', '16M',
    '-profile:v', 'high', '-level', '4.1', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
  ], finish);
  current = { id: v.id };
  // já está no formato da TV: só copia, sem perder qualidade nem tempo
  execFile(FFMPEG, ['-hide_banner', '-nostdin', '-i', input], { timeout: 30000 }, (err, out, info) => {
    if (fitsTv(String(info))) run(['-c', 'copy'], (ok) => (ok || !db.videos.includes(v) ? finish(ok) : convert()));
    else convert();
  });

  function run(how, done) {
    if (!db.videos.includes(v)) return done(false); // excluído enquanto esperava
    const proc = spawn(FFMPEG, ['-hide_banner', '-nostdin', '-y', '-i', input, '-map', '0:v:0', '-map', '0:a:0?', ...how, '-movflags', '+faststart', output], { stdio: ['ignore', 'ignore', 'pipe'] });
    current = { id: v.id, proc, out: outName };
    // prioridade baixa para o servidor não ficar lento durante a conversão
    try { os.setPriority(proc.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    let duration = 0, tail = '', stuck = false, failed = '';
    const giveUp = () => { stuck = true; proc.kill('SIGKILL'); };
    let watch = setTimeout(giveUp, STUCK_MS);
    proc.stderr.on('data', (buf) => {
      tail = (tail + buf).slice(-4000);
      clearTimeout(watch); watch = setTimeout(giveUp, STUCK_MS);
      if (!duration) { const d = tail.match(/Duration: (\d+:\d+:\d+\.\d+)/); if (d) duration = toSec(d[1]); }
      const step = [...tail.matchAll(/(?:frame=\s*\d+|size=\s*\d+).*?time=(\S+)/g)].pop();
      if (!step) return;
      const secs = /^\d+:\d+:\d+/.test(step[1]) ? toSec(step[1]) : 0;
      progress.set(v.id, { secs: Math.round(secs), ...(duration ? { pct: Math.min(99, Math.round(secs / duration * 100)) } : {}) });
    });
    proc.on('error', (e) => { failed = e.message; });
    proc.on('close', (code) => {
      clearTimeout(watch);
      if (code === 0) return done(true);
      console.warn(`[conversão] ${stuck ? 'parou de avançar' : 'falhou'} (${v.title}):`, failed || tail.split('\n').slice(-4).join(' | '));
      done(false, stuck ? 'A conversão parou no meio. Envie de novo ou use outro arquivo.'
        : /Invalid data|could not find codec|does not contain any stream/i.test(tail) ? 'Arquivo de vídeo inválido ou corrompido.'
          : 'Não foi possível converter este vídeo.');
    });
  }
}

// o vídeo já roda em qualquer TV? (H.264 comum, até 1080x1350, 30 quadros/s e 10 Mb/s, som AAC ou sem som)
function fitsTv(info) {
  const video = info.match(/Stream #.*Video: .*/)?.[0] || '', audio = info.match(/Stream #.*Audio: .*/)?.[0];
  const size = video.match(/, (\d{2,5})x(\d{2,5})/), fps = video.match(/([\d.]+) fps/), rate = info.match(/bitrate: (\d+) kb\/s/);
  return /Video: h264 \((Constrained Baseline|Baseline|Main|High)\)/.test(video) && /yuv420p\b/.test(video) && !/bt2020|top first|bottom first/.test(video)
    && !/rotation of/.test(info) && !!size && size[1] <= 1080 && size[2] <= 1350 && !!fps && fps[1] <= 30 && !!rate && rate[1] <= 10000
    && (!audio || /Audio: aac/.test(audio));
}

// se o servidor for desligado, encerra a conversão junto (ela recomeça quando ligar de novo)
const stopConversion = () => { try { current?.proc?.kill('SIGKILL'); } catch {} };
process.on('exit', stopConversion);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  try { process.on(sig, () => { stopConversion(); process.exit(0); }); } catch {}
}

// ao ligar: retoma conversões que foram interrompidas
cleanOrphans(0); // sobras de antes de ligar (ainda não há envio nem conversão rodando)
for (const v of db.videos) {
  if (v.status !== 'processing') continue;
  if (v.source && fs.existsSync(path.join(INCOMING_DIR, v.source))) prepare(v);
  else { v.status = 'error'; v.error = 'Envio interrompido. Envie de novo.'; saveDb(); }
}

// ---------------------------------------------------------------- manutenção diária
// backup do db.json, limpeza de vídeos vencidos e de arquivos soltos
let lastMaintenance = '';
function maintenance() {
  const today = todayIn(db.config.timezone);
  if (today === lastMaintenance) return;
  lastMaintenance = today;

  try {
    fs.copyFileSync(DB_FILE, path.join(BACKUP_DIR, `db-${today}.json`));
    const backups = fs.readdirSync(BACKUP_DIR).filter((f) => /^db-.*\.json$/.test(f)).sort();
    for (const f of backups.slice(0, -30)) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
  } catch (e) { console.warn('[backup] falhou:', e.message); }

  const days = db.config.retentionDays;
  if (days > 0) {
    const limit = new Date(`${today}T12:00:00Z`);
    limit.setUTCDate(limit.getUTCDate() - days);
    const cut = limit.toISOString().slice(0, 10);
    const old = db.videos.filter((v) => !v.permanent && v.end && v.end < cut && v.status !== 'processing' && !(db.pin?.what === 'video' && db.pin.id === v.id && db.pin.until >= today));
    if (old.length) {
      old.forEach(removeFiles);
      db.videos = db.videos.filter((v) => !old.includes(v));
      saveDb();
      console.log(`[limpeza] ${old.length} item(ns) vencido(s) apagado(s).`);
    }
    if (db.countdowns.some((c) => c.date < cut)) { db.countdowns = db.countdowns.filter((c) => c.date >= cut); saveDb(); }
    if (db.ticker.some((r) => r.end && r.end < cut)) { db.ticker = db.ticker.filter((r) => !r.end || r.end >= cut); saveDb(); }
    if (db.ribbons.some((f) => f.end < cut)) { db.ribbons = db.ribbons.filter((f) => f.end >= cut); saveDb(); }
    const past = db.team.filter((p) => p.photo && addDays(p.start, db.config.welcomeDays) < cut); // boas-vindas encerradas: a foto não fica guardada
    if (past.length) { db.team = db.team.map((p) => (past.includes(p) ? { ...p, photo: undefined } : p)); saveDb(); dropPhotos(past); }
    if (db.events.some((e) => e.end < cut)) { db.events = db.events.filter((e) => e.end >= cut); saveDb(); }
  }

  cleanOrphans(24 * 3600 * 1000);
}

// apaga arquivos que não pertencem a nenhum vídeo (envio ou conversão interrompidos)
function cleanOrphans(minAgeMs) {
  const keep = new Set([...db.videos.flatMap((v) => [v.file, v.source, v.original]), ...db.countdowns.map((c) => c.art), ...db.icons.map((i) => i.file), ...db.team.map((p) => p.photo), ...db.certificates.flatMap((c) => c.files)].filter(Boolean));
  photosInProgress.forEach((f) => keep.add(f));
  if (current) keep.add(current.out); // arquivo sendo convertido agora
  for (const dir of [UPLOAD_DIR, INCOMING_DIR, ORIGINALS_DIR]) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      try { if (!keep.has(f) && Date.now() - fs.statSync(p).mtimeMs >= minAgeMs) fs.rmSync(p, { force: true }); } catch {}
    }
  }
}
maintenance();
setInterval(maintenance, 60 * 60 * 1000);

const server = app.listen(PORT, () => {
  console.log(`Painel da TV no ar: http://localhost:${PORT}/tv e http://localhost:${PORT}/admin`);
});
// envios grandes (até 2,5 GB) podem levar bastante tempo: dá até 3 horas por envio
server.requestTimeout = 3 * 60 * 60 * 1000;
