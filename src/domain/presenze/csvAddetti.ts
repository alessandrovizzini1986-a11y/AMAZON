/**
 * CSV Amazon «Addetti alla consegna» rifatto dai dati che il giro del portale ha salvato (titolare 16/12/2026: i CSV non passano
 * più da lui, ma deve poter scaricare in ogni momento un mese intero o il parziale a cui si è arrivati).
 * Stesso formato del file di Amazon e del vecchio preferito (docs/presenze-kit/riferimento/bookmarklet_flex_src.js): stesse colonne,
 * la colonna Station davanti come nel file «TUTTI», le station figlie dentro la madre (DVN5 e DVN6 in DVN1, DLZ3 in DLZ2) con lo
 * stesso driver sommato. Il sito lo rilegge come un CSV Amazon qualsiasi (`parseFlexRows`). Puro: niente rete né database.
 */
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";

export const COLONNE_ADDETTI = ["Data", "Nome dell’addetto alla consegna", "ID addetto alle consegne", "Pacchi consegnati", "Pacchi spediti", "DCR",
  "Pacchi restituiti alla stazione (RTS)", "Pacchi consegnati non ricevuti (DNR)", "DPMO DNR", "Pacchi restituiti alla stazione (RTS) %", "DPMO per restituzione alla stazione"] as const;

export type RigaDriverGiorno = { data: string; stazione: string; transporterId: string; nome: string; spediti: number; consegnati: number; dnr: number; rts: number };

/** Una riga per station madre, giorno e driver: le figlie si sommano alla madre. Ordinate per station, giorno e nome. */
export function righeAddetti(righe: RigaDriverGiorno[]): RigaDriverGiorno[] {
  const per = new Map<string, RigaDriverGiorno>();
  for (const r of righe) {
    const stazione = dsAmazon(r.stazione), k = `${stazione}|${r.data}|${r.transporterId}`;
    const p = per.get(k);
    if (!p) { per.set(k, { ...r, stazione }); continue; }
    p.spediti += r.spediti; p.consegnati += r.consegnati; p.dnr += r.dnr; p.rts += r.rts; p.nome = p.nome || r.nome;
  }
  return [...per.values()].sort((a, b) => a.stazione.localeCompare(b.stazione) || a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome, "it") || a.transporterId.localeCompare(b.transporterId));
}

const cella = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const pct = (num: number, den: number) => `${(den ? (num / den) * 100 : 0).toFixed(2)}%`;
const dpmo = (num: number, den: number) => String(den ? Math.round((num / den) * 1e6) : 0);

/** Il testo del CSV (con il BOM, a capo \r\n come quello di Amazon). `conStation` = colonna Station davanti (file di più station). */
export function csvAddetti(righe: RigaDriverGiorno[], conStation: boolean): string {
  const linee = [[...(conStation ? ["Station"] : []), ...COLONNE_ADDETTI].join(",")];
  for (const r of righeAddetti(righe)) {
    linee.push([...(conStation ? [r.stazione] : []), r.data, cella(r.nome), r.transporterId, String(r.consegnati), String(r.spediti), pct(r.consegnati, r.spediti),
      String(r.rts), String(r.dnr), dpmo(r.dnr, r.consegnati), pct(r.rts, r.spediti), dpmo(r.rts, r.spediti)].join(","));
  }
  return `\uFEFF${linee.join("\r\n")}\r\n`;
}

export type CoperturaStation = { stazione: string; finoAl: string | null; coperti: number[]; mancanti: number[] };
export type CoperturaMese = { mese: string; ultimoAtteso: string | null; completo: boolean; finoAl: string | null; station: CoperturaStation[] };

/**
 * Fino a che giorno il mese è coperto, per ognuna delle 7 DS. `coperti` = station|giorno (AAAA-MM-GG) che il giro ha letto (con o
 * senza righe: una station chiusa quel giorno è letta, non mancante) o per cui ci sono righe; le figlie contano per la madre.
 * Giorni attesi: dal primo del mese a ieri (o all'ultimo del mese se è finito). Mancante = atteso e non letto.
 */
export function coperturaMese(mese: string, coperti: Iterable<string>, oggi: string, ds: readonly string[] = DS_FATTURATO): CoperturaMese {
  const [anno, m] = mese.split("-").map(Number);
  const nGiorni = new Date(Date.UTC(anno, m, 0)).getUTCDate();
  const g = (n: number) => `${mese}-${String(n).padStart(2, "0")}`;
  const ieri = new Date(`${oggi}T12:00:00Z`); ieri.setUTCDate(ieri.getUTCDate() - 1);
  const fine = [g(nGiorni), ieri.toISOString().slice(0, 10)].sort()[0];
  const attesi = fine < g(1) ? 0 : Number(fine.slice(8));
  const visti = new Set<string>();
  for (const k of coperti) { const [st, data] = k.split("|"); if (data?.startsWith(mese)) visti.add(`${dsAmazon(st)}|${data}`); }
  const station = ds.map((stazione): CoperturaStation => {
    const cop = Array.from({ length: nGiorni }, (_, i) => i + 1).filter((n) => visti.has(`${stazione}|${g(n)}`));
    return { stazione, finoAl: cop.length ? g(cop[cop.length - 1]) : null, coperti: cop, mancanti: Array.from({ length: attesi }, (_, i) => i + 1).filter((n) => !cop.includes(n)) };
  });
  const tutti = station.every((s) => s.finoAl);
  return {
    mese, ultimoAtteso: attesi ? g(attesi) : null,
    completo: attesi === nGiorni && station.every((s) => s.mancanti.length === 0),
    finoAl: tutti ? station.map((s) => s.finoAl!).sort()[0] : null,
    station,
  };
}

/** Nome del file: dice il mese, la station (se una sola) e se è completo o fino a che giorno arriva. */
export function nomeCsvAddetti(c: CoperturaMese, stazione: string | null): string {
  const s = stazione ? c.station.find((x) => x.stazione === stazione) : null;
  const finoAl = stazione ? s?.finoAl ?? null : c.finoAl;
  const completo = stazione ? !!s && s.mancanti.length === 0 && c.ultimoAtteso?.slice(8) === String(new Date(Date.UTC(Number(c.mese.slice(0, 4)), Number(c.mese.slice(5)), 0)).getUTCDate()) : c.completo;
  const coda = completo ? "completo" : finoAl ? `fino_al_${finoAl.slice(8)}-${finoAl.slice(5, 7)}` : "vuoto";
  return `${stazione ? `${stazione}_` : ""}Addetti_alla_consegna_${c.mese}_${coda}.csv`;
}
