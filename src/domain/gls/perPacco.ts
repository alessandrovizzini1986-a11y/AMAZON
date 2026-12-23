import { meseBuono, perRotta, periodo, totaleCosti, type MeseCosti, type PerRotta, type Periodo } from "@/domain/conto/perRotta";

/**
 * Costo per pacco di GLS (titolare 23/12/2026: «quanto mi costa un pacco GLS? Affidato e consegnato, voglio vedere le stesse
 * cose che vedo con Amazon»).
 *
 * Nessun costo nuovo e nessun conto nuovo: sono i costi e i ricavi del Conto economico di GLS (gli stessi di «Quanto costa
 * una rotta»), divisi per i pacchi del mandato dello stesso mese invece che per le rotte.
 *  - **Affidato** = pacchi che GLS ci ha dato da consegnare (`cons_affid` del mandato).
 *  - **Consegnato** = consegnati a mano più quelli lasciati al GLS Point (`cons_fatte + cons_shop`): la stessa definizione
 *    della performance del controllo giornaliero.
 *  - I **ritiri** non sono pacchi consegnati: si mostrano accanto, non entrano nel divisore.
 *  - Un mese entra nelle medie solo se è «buono» (mandato di tutto il mese, nessuna voce di costo mancante): la stessa regola
 *    del costo per rotta. Il periodo è costi sommati ÷ pacchi sommati, mai la media delle medie. Mancante non è zero.
 * Puro.
 */
export type PacchiMese = { mese: string; affidati: number; consegnati: number; ritiri: number };
export type Divisore = "affidati" | "consegnati";

/** I pacchi di ogni mese dai totali giornalieri del mandato (gli stessi del controllo giornaliero). */
export function pacchiPerMese(giorni: readonly { data: string; affidate: number; consegnate: number; ritiriFatti: number }[]): PacchiMese[] {
  const per = new Map<string, PacchiMese>();
  for (const g of giorni) {
    const mese = g.data.slice(0, 7), x = per.get(mese) ?? per.set(mese, { mese, affidati: 0, consegnati: 0, ritiri: 0 }).get(mese)!;
    x.affidati += g.affidate; x.consegnati += g.consegnate; x.ritiri += g.ritiriFatti;
  }
  return [...per.values()].sort((a, b) => a.mese.localeCompare(b.mese));
}

/**
 * Gli stessi mesi del costo per rotta, con i pacchi al posto delle rotte: così `perRotta` e `periodo` fanno gli stessi conti
 * (voce ÷ pacchi, totale, ricavo, margine, mesi buoni). Un mese senza pacchi non si divide: manca. La divisione tra furgoni
 * elettrici e normali qui non serve.
 */
export function mesiPerPacco(mesi: readonly MeseCosti[], pacchi: readonly PacchiMese[], divisore: Divisore): MeseCosti[] {
  const per = new Map(pacchi.map((p) => [p.mese, p]));
  return mesi.map((m) => { const n = per.get(m.mese)?.[divisore]; return { ...m, rotte: n ? n : null, elettriche: null, normali: null }; });
}

/** I cinque numeri del costo per pacco, come per Amazon: costo e ricavo per pacco affidato e consegnato, e quanto resta. */
export type CinquePacco = {
  costoAffidato: number | null; costoConsegnato: number | null; ricavoAffidato: number | null; ricavoConsegnato: number | null;
  /** ricavo − costo per pacco consegnato */
  margine: number | null;
  /** (ricavi − costi) ÷ ricavi: non dipende dal divisore */
  marginePct: number | null;
  affidati: number; consegnati: number;
  /** consegnati ÷ affidati */
  consegnatoPct: number | null;
};

const pct = (a: number | null, b: number | null) => (a === null || b === null || !b ? null : Math.round((a / b) * 1000) / 10);

function cinque(a: Pick<PerRotta | Periodo, "totale" | "ricavo">, c: Pick<PerRotta | Periodo, "totale" | "ricavo" | "margine">, costi: number | null, ricavi: number | null, affidati: number, consegnati: number): CinquePacco {
  return {
    costoAffidato: a.totale, costoConsegnato: c.totale, ricavoAffidato: a.ricavo, ricavoConsegnato: c.ricavo, margine: c.margine,
    marginePct: costi === null || ricavi === null ? null : pct(ricavi - costi, ricavi), affidati, consegnati, consegnatoPct: pct(consegnati, affidati),
  };
}

/** I cinque numeri di un mese; null se il mese non è buono (manca qualcosa: il costo per pacco non si può dire). */
export function cinqueDelMese(m: MeseCosti, p: PacchiMese | undefined): CinquePacco | null {
  if (!p || !p.affidati || !p.consegnati) return null;
  const [a] = mesiPerPacco([m], [p], "affidati"), [c] = mesiPerPacco([m], [p], "consegnati");
  if (!meseBuono(a) || !meseBuono(c)) return null;
  return cinque(perRotta(a), perRotta(c), totaleCosti(m), m.ricavi, p.affidati, p.consegnati);
}

/**
 * I cinque numeri del periodo: i mesi buoni sommati (costi ÷ pacchi degli stessi mesi). null se non c'è nessun mese buono.
 * Ricavo e margine si fanno sui soli mesi buoni che hanno anche il ricavo (`mesiRicavo`): se sono meno dei mesi del costo,
 * il margine è ricavo − costo **di quei mesi**, non la differenza dei due numeri in testa, e la pagina lo dice.
 */
export function cinqueDelPeriodo(mesi: readonly MeseCosti[], pacchi: readonly PacchiMese[]): (CinquePacco & { mesi: string[]; mesiRicavo: string[] }) | null {
  const a = periodo(mesiPerPacco(mesi, pacchi, "affidati")), c = periodo(mesiPerPacco(mesi, pacchi, "consegnati"));
  // un mese deve essere buono per tutti e due i divisori: altrimenti affidato e consegnato parlerebbero di mesi diversi
  const buoni = c.mesi.filter((m) => a.mesi.includes(m));
  if (!buoni.length) return null;
  if (buoni.length !== a.mesi.length || buoni.length !== c.mesi.length) return cinqueDelPeriodo(mesi.filter((m) => buoni.includes(m.mese)), pacchi.filter((p) => buoni.includes(p.mese)));
  const base = { ...cinque(a, c, c.totaleCosti, c.ricavi, a.rotte, c.rotte), mesi: buoni };
  const conRicavo = mesi.filter((m) => buoni.includes(m.mese) && m.ricavi !== null);
  if (conRicavo.length === buoni.length || conRicavo.length === 0) return { ...base, mesiRicavo: conRicavo.map((m) => m.mese) };
  const ra = periodo(mesiPerPacco(conRicavo, pacchi, "affidati")), rc = periodo(mesiPerPacco(conRicavo, pacchi, "consegnati"));
  return { ...base, ricavoAffidato: ra.ricavo, ricavoConsegnato: rc.ricavo, margine: rc.margine, marginePct: rc.ricavi === null ? null : pct(rc.ricavi - rc.totaleCosti, rc.ricavi), mesiRicavo: rc.mesi };
}
