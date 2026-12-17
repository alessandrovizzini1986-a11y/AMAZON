import "server-only";
import { db } from "@/lib/db";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { esitoTredicesima, mesiAttesi, type EsitoTredicesima } from "@/domain/personale/tredicesima";

// Tredicesime dell'anno (tabella TredicesimaCedolino, a parte dall'archivio buste) messe accanto all'organico HR di dicembre.
// Dati personali e retributivi: chi chiama deve aver già controllato che sia il super admin.

export type RigaTredicesima = {
  id: string; station: string; codice: string; nome: string; qualifica: string; livello: string; dataAssunzione: string | null; dataCessazione: string | null;
  mesi: number | null; lordo: number | null; netto: number | null; daControllare: boolean;
  /** percentuale di orario dall'organico HR (0 = tempo pieno); null = persona non trovata nell'organico */
  pctPt: number | null; attesi: number | null; esito: EsitoTredicesima;
};
export type StationTredicesime = { station: string; persone: number; lordo: number; netto: number; inLinea: number; meno: number; piu: number; nonConfrontabili: number; daControllare: number; organico: number | null; senza: number | null };
export type SenzaTredicesima = { station: string; matricola: string; nome: string; dataAssunzione: string | null; dataCessazione: string | null };
export type DatiTredicesime = { anno: number; anni: number[]; versioneOrganico: string | null; righe: RigaTredicesima[]; station: StationTredicesime[]; senza: SenzaTredicesima[]; caricatoIl: Date | null };

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const pulisci = (s: string) => s.replace(/^0+/, "");

export async function datiTredicesime(annoChiesto?: number): Promise<DatiTredicesime | null> {
  const anni = (await db.tredicesimaCedolino.groupBy({ by: ["anno"], orderBy: { anno: "desc" } })).map((a) => a.anno);
  if (!anni.length) return null;
  const anno = annoChiesto && anni.includes(annoChiesto) ? annoChiesto : anni[0];
  const versione = `${anno}-12`;
  const [ced, org] = await Promise.all([
    db.tredicesimaCedolino.findMany({
      where: { anno },
      select: { id: true, station: true, codice: true, cf: true, nome: true, qualifica: true, livello: true, dataAssunzione: true, dataCessazione: true, mesi: true, lordo: true, netto: true, daControllare: true, caricatoIl: true },
      orderBy: [{ station: "asc" }, { nome: "asc" }],
    }),
    db.organicoPersona.findMany({ where: { versione }, select: { cf: true, matricola: true, cognome: true, nome: true, station: true, pctPt: true, dataAssunzione: true, dataCessazione: true } }),
  ]);
  const perCf = new Map(org.map((o) => [o.cf, o])), perMatricola = new Map(org.map((o) => [`${o.station}|${pulisci(o.matricola)}`, o]));
  const trovati = new Set<string>();
  const righe: RigaTredicesima[] = ced.map((c) => {
    // GLS non è nell'organico HR delle station Amazon: per GLS il confronto dei mesi non si fa
    const o = (c.cf && perCf.get(c.cf)) || perMatricola.get(`${c.station}|${pulisci(c.codice)}`) || null;
    if (o) trovati.add(o.cf);
    const attesi = o ? mesiAttesi(anno, o.dataAssunzione, o.dataCessazione, o.pctPt) : null;
    return { id: c.id, station: c.station, codice: c.codice, nome: c.nome, qualifica: c.qualifica, livello: c.livello, dataAssunzione: c.dataAssunzione, dataCessazione: c.dataCessazione, mesi: c.mesi, lordo: c.lordo, netto: c.netto, daControllare: c.daControllare, pctPt: o ? o.pctPt : null, attesi, esito: esitoTredicesima(c.mesi, attesi) };
  });
  const senza: SenzaTredicesima[] = org.filter((o) => !trovati.has(o.cf)).map((o) => ({ station: o.station, matricola: o.matricola, nome: `${o.cognome} ${o.nome}`.trim(), dataAssunzione: iso(o.dataAssunzione), dataCessazione: iso(o.dataCessazione) }));
  const nomi = [...DS_FATTURATO, ...[...new Set(righe.map((r) => r.station))].filter((s) => !(DS_FATTURATO as readonly string[]).includes(s)).sort()];
  const station: StationTredicesime[] = nomi.map((s) => {
    const rr = righe.filter((r) => r.station === s), conta = (e: EsitoTredicesima) => rr.filter((r) => r.esito === e).length;
    const inOrganico = org.filter((o) => o.station === s).length;
    return {
      station: s, persone: rr.length, lordo: rr.reduce((a, r) => a + (r.lordo ?? 0), 0), netto: rr.reduce((a, r) => a + (r.netto ?? 0), 0),
      inLinea: conta("in linea"), meno: conta("meno mesi"), piu: conta("più mesi"), nonConfrontabili: conta("non confrontabile"), daControllare: rr.filter((r) => r.daControllare).length,
      organico: org.length && inOrganico ? inOrganico : null, senza: org.length && inOrganico ? senza.filter((x) => x.station === s).length : null,
    };
  }).filter((s) => s.persone > 0 || s.organico);
  return { anno, anni, versioneOrganico: org.length ? versione : null, righe, station, senza, caricatoIl: ced.reduce<Date | null>((a, c) => (!a || c.caricatoIl > a ? c.caricatoIl : a), null) };
}
