/** Il nome della vista per mese dell'Archivio buste (?vista=recap), uguale nel pulsante, nel titolo e nelle pagine che ci portano. */
export const PERSONE_PER_MESE = "Persone in busta, mese per mese";

/**
 * Recap dalle buste in archivio (BustaCedolino): quante persone hanno una busta ogni mese, per station e gruppo,
 * quante sono entrate e uscite e quanto è il totale delle competenze. Lo usano l'Archivio buste e il Cruscotto.
 */
export type RigaRecap = { mese: string; gruppo: string; station: string; teste: number; competenze: number; netto: number; entrati: number; usciti: number };
export type CellaRecap = { teste: number; competenze: number; netto: number; entrati: number; usciti: number };
export type RecapGruppo = {
  gruppo: string;
  mesi: string[];
  stations: string[];
  /** [station][mese] */
  celle: Record<string, Record<string, CellaRecap>>;
  totali: Record<string, CellaRecap>;
  /** media delle teste sui mesi presenti, per station e in totale */
  media: Record<string, number>;
  mediaTotale: number;
};

const vuota = (): CellaRecap => ({ teste: 0, competenze: 0, netto: 0, entrati: 0, usciti: 0 });
const r2 = (x: number) => Math.round(x * 100) / 100;

export function recapBuste(righe: RigaRecap[], gruppo: string, ordine: string[] = []): RecapGruppo {
  const rs = righe.filter((r) => r.gruppo === gruppo);
  const mesi = [...new Set(rs.map((r) => r.mese))].sort();
  const stations = [...ordine.filter((s) => rs.some((r) => r.station === s)), ...[...new Set(rs.map((r) => r.station))].filter((s) => !ordine.includes(s)).sort()];
  const celle: RecapGruppo["celle"] = {}, totali: RecapGruppo["totali"] = {};
  for (const m of mesi) totali[m] = vuota();
  for (const s of stations) { celle[s] = {}; for (const m of mesi) celle[s][m] = vuota(); }
  for (const r of rs) for (const c of [celle[r.station][r.mese], totali[r.mese]]) {
    c.teste += r.teste; c.competenze = r2(c.competenze + r.competenze); c.netto = r2(c.netto + r.netto); c.entrati += r.entrati; c.usciti += r.usciti;
  }
  const media: Record<string, number> = {};
  for (const s of stations) media[s] = mesi.length ? Math.round((mesi.reduce((a, m) => a + celle[s][m].teste, 0) / mesi.length) * 10) / 10 : 0;
  return { gruppo, mesi, stations, celle, totali, media, mediaTotale: mesi.length ? Math.round((mesi.reduce((a, m) => a + totali[m].teste, 0) / mesi.length) * 10) / 10 : 0 };
}
