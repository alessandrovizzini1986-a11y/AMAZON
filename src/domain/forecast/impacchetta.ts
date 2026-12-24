/**
 * Somme per giorno in una forma corta, per tenerle in cache: la copia in memoria di Next non accetta più di 2 MB per voce, e
 * migliaia di righe scritte per esteso (chiavi e date ripetute) li passerebbero. Ogni gruppo è scritto una volta sola,
 * seguito dai suoi giorni (contati da `da`) e dai suoi numeri interi.
 */
export type RigaSomma = { chiave: string[]; data: string; valori: number[] };
export type Pacco = { da: string; /** quanti numeri per giorno */ n: number; gruppi: [string[], number[]][] };

const GIORNO = 864e5;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function impacchetta(righe: RigaSomma[], n: number): Pacco {
  const da = righe.reduce((m, r) => (r.data < m ? r.data : m), righe[0]?.data ?? "2000-01-01"), zero = ms(da);
  const gruppi = new Map<string, [string[], number[]]>();
  for (const r of righe) {
    const k = JSON.stringify(r.chiave);
    let g = gruppi.get(k);
    if (!g) gruppi.set(k, (g = [r.chiave, []]));
    g[1].push(Math.round((ms(r.data) - zero) / GIORNO), ...r.valori);
  }
  return { da, n, gruppi: [...gruppi.values()] };
}

/** Le righe di partenza, in fila per giorno (e, nello stesso giorno, nell'ordine dei gruppi). */
export function spacchetta(p: Pacco): RigaSomma[] {
  const zero = ms(p.da), date = new Map<number, string>();
  const giorno = (g: number) => { let d = date.get(g); if (!d) date.set(g, (d = new Date(zero + g * GIORNO).toISOString().slice(0, 10))); return d; };
  const out: RigaSomma[] = [];
  for (const [chiave, x] of p.gruppi) for (let i = 0; i < x.length; i += p.n + 1) out.push({ chiave, data: giorno(x[i]), valori: x.slice(i + 1, i + 1 + p.n) });
  return out.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}
