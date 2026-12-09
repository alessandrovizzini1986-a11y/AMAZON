// Periodi: giorno -> mese di calendario, settimana ISO (lun-dom), settimana Amazon (dom-sab).
// Tutte le date sono stringhe 'YYYY-MM-DD' trattate in UTC (nessun fuso: sono date locali di consegna).

export type TipoPeriodo = 'giorno' | 'mese' | 'settimana_iso' | 'settimana_amazon';

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function parseData(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`Data non valida: ${s}`);
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) throw new Error(`Data inesistente: ${s}`);
  return dt;
}
export const formatData = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const addGiorni = (s: string, n: number) => formatData(new Date(parseData(s).getTime() + n * DAY));

/** Settimana ISO 8601 (lunedi-domenica). */
export function settimanaIso(s: string): { anno: number; settimana: number; etichetta: string } {
  const t = parseData(s);
  const dow = (t.getUTCDay() + 6) % 7; // 0 = lunedi
  t.setUTCDate(t.getUTCDate() - dow + 3); // giovedi della settimana
  const anno = t.getUTCFullYear();
  const primoGiovedi = new Date(Date.UTC(anno, 0, 4));
  const settimana = 1 + Math.round(((t.getTime() - primoGiovedi.getTime()) / DAY - 3 + ((primoGiovedi.getUTCDay() + 6) % 7)) / 7);
  return { anno, settimana, etichetta: `${anno}-W${pad(settimana)}` };
}

/** Settimana Amazon: domenica-sabato, numerata come la settimana ISO del lunedi successivo alla domenica.
 *  E' la stessa numerazione del campo WEEK delle fatture e delle settimane del portale. */
export const settimanaAmazon = (s: string) => settimanaIso(addGiorni(s, 1));

export const mese = (s: string) => s.slice(0, 7);

export function chiavePeriodo(s: string, tipo: TipoPeriodo): string {
  switch (tipo) {
    case 'giorno': return s;
    case 'mese': return mese(s);
    case 'settimana_iso': return settimanaIso(s).etichetta;
    case 'settimana_amazon': return settimanaAmazon(s).etichetta;
  }
}

/** Primo e ultimo giorno di un periodo (per mostrare l'intervallo in UI e per sapere se il periodo e' completo). */
export function intervalloPeriodo(chiave: string, tipo: TipoPeriodo): { da: string; a: string } {
  if (tipo === 'giorno') return { da: chiave, a: chiave };
  if (tipo === 'mese') {
    const [y, m] = chiave.split('-').map(Number);
    return { da: `${y}-${pad(m)}-01`, a: formatData(new Date(Date.UTC(y, m, 0))) };
  }
  const m = /^(\d{4})-W(\d{2})$/.exec(chiave); if (!m) throw new Error(`Chiave settimana non valida: ${chiave}`);
  const anno = +m[1], w = +m[2];
  const jan4 = new Date(Date.UTC(anno, 0, 4));
  const lunW1 = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY);
  const lun = new Date(lunW1.getTime() + (w - 1) * 7 * DAY);
  const da = tipo === 'settimana_iso' ? formatData(lun) : formatData(new Date(lun.getTime() - DAY));
  return { da, a: addGiorni(da, 6) };
}

export function giorniTra(da: string, a: string): string[] {
  const out: string[] = []; for (let d = da; d <= a; d = addGiorni(d, 1)) out.push(d); return out;
}
