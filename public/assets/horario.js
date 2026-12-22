// Dias e horário em que um item pode passar. Usado pelo servidor (painel) e pela TV, com a mesma regra.
// days: [0 a 6] (0 = domingo; vazio = todos) · from/to: 'HH:MM' (vazio = o dia inteiro)
const Horario = {
  // o que o relógio marca no fuso configurado
  now(tz, ms = Date.now()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    const today = `${p.year}-${p.month}-${p.day}`;
    return { today, time: `${p.hour}:${p.minute}`, weekday: new Date(today).getUTCDay() };
  },
  fits(v, { time, weekday }) {
    const on = (d) => !v.days?.length || v.days.includes(d);
    const from = v.from || '00:00', to = v.to || '24:00';
    if (from < to) return on(weekday) && time >= from && time < to;
    return (on(weekday) && time >= from) || (on((weekday + 6) % 7) && time < to); // passa da meia-noite
  },
};
if (typeof module !== 'undefined') module.exports = Horario;
