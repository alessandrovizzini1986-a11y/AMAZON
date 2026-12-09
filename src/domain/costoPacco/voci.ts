/**
 * Ponte tra i dati del sito e la libreria del kit (src/lib/costo-pacco): costi dal Conto economico, ricavi dalle fatture,
 * volumi del portale accorpati per DS, collegamento dei driver Amazon alle persone. Puro.
 *
 * Regole:
 *  - Station: i codici del portale si accorpano come in fatture e forecast (dsAmazon: DLZ3 → DLZ2, DVN5/DVN6 → DVN1).
 *  - Costi = voci del Conto economico per DS e mese (personale, mezzi, carburante, pedaggi, parcheggi, altri), stessa
 *    funzione di Cruscotto e Conto economico. Un mese coperto solo in parte dal portale entra pro-rata ai giorni coperti.
 *  - Ricavi = imponibile (AVERE) delle righe di fattura Amazon, per DS e giorno della riga.
 */
import { dsAmazon } from "@/domain/fatture/fatturato";
import { chiaveNome } from "@/lib/costo-pacco/mappers";
import { costoPerPaccoDriver, type RigaCppDriver, type Voce, type VolumeDriverGiorno, type VolumeStazioneGiorno } from "@/lib/costo-pacco/calcolo";
import { intervalloPeriodo, type TipoPeriodo } from "@/lib/costo-pacco/periods";

export const CATEGORIE_COSTO = ["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"] as const;

/** Volumi per DS: somma dei codici del portale che finiscono nella stessa DS. */
export function accorpaVolumi(v: VolumeStazioneGiorno[]): VolumeStazioneGiorno[] {
  const m = new Map<string, VolumeStazioneGiorno>();
  for (const r of v) {
    const s = dsAmazon(r.stazione), k = `${r.data}|${s}`;
    const x = m.get(k) ?? { data: r.data, stazione: s, spediti: 0, consegnati: 0, dnr: 0, rotte: 0, rts: 0 };
    x.spediti += r.spediti; x.consegnati += r.consegnati; x.dnr += r.dnr; x.rotte += r.rotte; x.rts += r.rts;
    m.set(k, x);
  }
  return [...m.values()];
}
export const accorpaDriver = (v: VolumeDriverGiorno[]): VolumeDriverGiorno[] => {
  const m = new Map<string, VolumeDriverGiorno>();
  for (const r of v) {
    const s = dsAmazon(r.stazione), k = `${r.data}|${s}|${r.transporterId}`;
    const x = m.get(k) ?? { ...r, stazione: s, spediti: 0, consegnati: 0, dnr: 0 };
    x.spediti += r.spediti; x.consegnati += r.consegnati; x.dnr += r.dnr;
    m.set(k, x);
  }
  return [...m.values()];
};

type ContoStation = { mese: string; perStation: { chiave: string; costi: Record<string, { valore: number | null }> }[] };

/** Voci di costo dal Conto economico, tagliate al periodo [da, a] (pro-rata ai giorni). GLS non è Amazon: fuori. */
export function vociCostoDaConto(conto: ContoStation[], da: string, a: string, categorie: readonly string[] = CATEGORIE_COSTO): { voci: Voce[]; mesiSenzaPersonale: string[] } {
  const voci: Voce[] = [];
  const senza = new Set<string>();
  for (const c of conto) {
    const { da: m1, a: m2 } = intervalloPeriodo(c.mese, "mese");
    const d1 = m1 > da ? m1 : da, d2 = m2 < a ? m2 : a;
    if (d2 < d1) continue;
    const quota = (giorni(d1, d2)) / giorni(m1, m2);
    for (const r of c.perStation) {
      if (r.chiave === "GLS") continue;
      if (r.costi.personale?.valore == null) senza.add(c.mese);
      for (const cat of categorie) {
        const v = r.costi[cat]?.valore;
        if (v) voci.push({ categoria: cat, da: d1, a: d2, importo: v * quota, stazione: r.chiave });
      }
    }
  }
  return { voci, mesiSenzaPersonale: [...senza].sort() };
}

/** Voci di ricavo: imponibile delle righe di fattura per DS e giorno. */
export function vociRicavo(righe: { ds: string; data: string; avere: number }[]): Voce[] {
  const m = new Map<string, number>();
  for (const r of righe) { const k = `${dsAmazon(r.ds)}|${r.data}`; m.set(k, (m.get(k) ?? 0) + r.avere); }
  return [...m].map(([k, importo]) => { const [stazione, d] = k.split("|"); return { categoria: "ricavi", da: d, a: d, importo, stazione }; });
}

const giorni = (da: string, a: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${da}T00:00:00Z`)) / 864e5) + 1;

/**
 * Costo per pacco per driver con la funzione del kit, un mese alla volta (stessa logica, conti più leggeri), poi unito.
 * Dà lo stesso risultato del kit quando ogni voce sta dentro un mese, come le voci del Conto economico e del Costo per
 * rotta; una voce a cavallo di due mesi si divide tra i mesi in proporzione ai giorni.
 * Costi passati: il costo della persona (voce diretta, solo SIC collegati) e le voci della station diverse dal personale
 * (furgoni, carburante, pedaggi, parcheggi, altri), che si dividono sui driver in base ai pacchi del giorno.
 */
export function costoPerPaccoDriverMesi(p: { volumi: VolumeStazioneGiorno[]; volumiDriver: VolumeDriverGiorno[]; costi: Voce[]; tipo: TipoPeriodo }): RigaCppDriver[] {
  const mesi = [...new Set(p.volumiDriver.map((v) => v.data.slice(0, 7)))].sort();
  const acc = new Map<string, RigaCppDriver>();
  for (const m of mesi) {
    const { da, a } = intervalloPeriodo(m, "mese");
    const costi = p.costi.filter((v) => v.da <= a && v.a >= da).map((v) => {
      if (v.da >= da && v.a <= a) return v;
      const d1 = v.da > da ? v.da : da, d2 = v.a < a ? v.a : a;
      return { ...v, da: d1, a: d2, importo: (v.importo * giorni(d1, d2)) / giorni(v.da, v.a) };
    });
    const righe = costoPerPaccoDriver({ volumi: p.volumi.filter((v) => v.data.startsWith(m)), volumiDriver: p.volumiDriver.filter((v) => v.data.startsWith(m)), costi, tipo: p.tipo });
    for (const r of righe) {
      const k = `${r.periodo}|${r.transporterId}`, x = acc.get(k);
      if (!x) { acc.set(k, { ...r }); continue; }
      x.spediti += r.spediti; x.consegnati += r.consegnati; x.dnr += r.dnr; x.costoDiretto += r.costoDiretto; x.quotaStruttura += r.quotaStruttura;
      x.stazioni = [...new Set([...x.stazioni, ...r.stazioni])].sort();
    }
  }
  return [...acc.values()].map((r) => ({ ...r, cppDiretto: r.spediti > 0 ? r.costoDiretto / r.spediti : null, cppPieno: r.spediti > 0 ? (r.costoDiretto + r.quotaStruttura) / r.spediti : null, dnrPerMille: r.consegnati > 0 ? (r.dnr / r.consegnati) * 1000 : null }))
    .sort((a, b) => a.periodo.localeCompare(b.periodo) || a.transporterId.localeCompare(b.transporterId));
}

export type Persona = { chiave: string; nome: string; station?: string };

/** Proposte di collegamento driver Amazon → persona del sito: stesso nome normalizzato e una sola persona con quel nome. */
export function proposteCollegamento(transporter: { transporterId: string; nome: string }[], persone: Persona[]): Map<string, Persona> {
  const perNome = new Map<string, Persona[]>();
  for (const p of persone) {
    const k = chiaveNome(p.nome);
    if (!k) continue;
    const l = perNome.get(k) ?? [];
    if (!l.some((x) => x.chiave === p.chiave)) l.push(p);
    perNome.set(k, l);
  }
  const out = new Map<string, Persona>();
  for (const t of transporter) { const l = perNome.get(chiaveNome(t.nome)); if (l?.length === 1) out.set(t.transporterId, l[0]); }
  return out;
}

export type DnrDriver = { transporterId: string; stazione: string; consegnatiRecenti: number; dnrRecenti: number; perMilleRecente: number; perMillePrima: number | null; perMilleStation: number };

/**
 * DNR in salita: driver con almeno 3 DNR e 500 pacchi consegnati nelle ultime 4 settimane, DNR ogni mille pacchi
 * almeno doppio della media della sua DS nelle stesse settimane e più alto delle 8 settimane prima.
 * `fine` = ultimo giorno coperto: le 4 settimane finiscono 14 giorni prima (i DNR si assestano in circa due settimane).
 */
export function dnrInSalita(righe: { data: string; stazione: string; transporterId: string; consegnati: number; dnr: number }[], fine: string): DnrDriver[] {
  const g = (n: number) => new Date(Date.parse(`${fine}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
  const r2 = g(14), r1 = g(14 + 27), p1 = g(14 + 27 + 56);
  const rec = new Map<string, { st: Map<string, number>; c: number; d: number }>(), pri = new Map<string, { c: number; d: number }>(), st = new Map<string, { c: number; d: number }>();
  for (const r of righe) {
    if (r.data >= r1 && r.data <= r2) {
      const x = rec.get(r.transporterId) ?? { st: new Map(), c: 0, d: 0 }; x.c += r.consegnati; x.d += r.dnr; x.st.set(r.stazione, (x.st.get(r.stazione) ?? 0) + r.consegnati); rec.set(r.transporterId, x);
      const s = st.get(r.stazione) ?? { c: 0, d: 0 }; s.c += r.consegnati; s.d += r.dnr; st.set(r.stazione, s);
    } else if (r.data >= p1 && r.data < r1) {
      const x = pri.get(r.transporterId) ?? { c: 0, d: 0 }; x.c += r.consegnati; x.d += r.dnr; pri.set(r.transporterId, x);
    }
  }
  const out: DnrDriver[] = [];
  for (const [id, x] of rec) {
    if (x.d < 3 || x.c < 500) continue;
    const stazione = [...x.st].sort((a, b) => b[1] - a[1])[0][0];
    const s = st.get(stazione)!, media = s.c ? (s.d / s.c) * 1000 : 0, pm = (x.d / x.c) * 1000;
    const p = pri.get(id), prima = p && p.c >= 300 ? (p.d / p.c) * 1000 : null;
    if (pm >= 2 * media && (prima === null || pm > prima)) out.push({ transporterId: id, stazione, consegnatiRecenti: x.c, dnrRecenti: x.d, perMilleRecente: pm, perMillePrima: prima, perMilleStation: media });
  }
  return out.sort((a, b) => b.perMilleRecente - a.perMilleRecente);
}

/**
 * Pacchi per furgone: il giorno in cui la telematica dice che la targa l'ha guidata un autista, i pacchi spediti dal
 * driver del portale con lo stesso nome (normalizzato) nello stesso giorno. Nomi con più driver uguali: non si abbinano.
 */
export function pacchiPerTarga(
  telematica: { targa: string; giorno: string; autista: string | null; km: number }[],
  volumi: { data: string; transporterId: string; spediti: number }[],
  nomi: Map<string, string>,
): Map<string, { pacchi: number; giorniAbbinati: number; kmAbbinati: number }> {
  const idPerNome = new Map<string, string | null>();
  for (const [id, nome] of nomi) { const k = chiaveNome(nome); if (k) idPerNome.set(k, idPerNome.has(k) && idPerNome.get(k) !== id ? null : id); }
  const pacchi = new Map<string, number>();
  for (const v of volumi) pacchi.set(`${v.data}|${v.transporterId}`, (pacchi.get(`${v.data}|${v.transporterId}`) ?? 0) + v.spediti);
  const out = new Map<string, { pacchi: number; giorniAbbinati: number; kmAbbinati: number }>();
  for (const t of telematica) {
    if (!t.autista) continue;
    const id = idPerNome.get(chiaveNome(t.autista));
    const p = id ? pacchi.get(`${t.giorno}|${id}`) : undefined;
    if (!p) continue;
    const x = out.get(t.targa) ?? { pacchi: 0, giorniAbbinati: 0, kmAbbinati: 0 };
    x.pacchi += p; x.giorniAbbinati += 1; x.kmAbbinati += t.km;
    out.set(t.targa, x);
  }
  return out;
}

export type CostoStdPersona = { mese: string; cf: string; nome: string; costo: number; fonte: "fattura" | "ore" };

/**
 * Costo di ogni somministrato (STD) per mese, per il costo per pacco dei driver:
 *  - "fattura": la somma delle righe ADIT (fattura dell'agenzia) di quella persona e mese di competenza: è il costo vero,
 *    con trasferte, festività, contributo CTRB e residui;
 *  - "ore": dove l'ADIT del mese manca, le ore del Report ore lavorate di Adecco × le tariffe dell'ADIT più recente
 *    (ore lavorate a tariffa standard, straordinari al 30 %, supplementari al 18 %, più il contributo CTRB a ora).
 */
export function costoStdPersone(
  adit: { meseCompetenza: string; cf: string; cognome: string; nome: string; costo: number }[],
  ore: { mese: string; cf: string; nome: string; lavoro: number; straord: number; suppl: number }[],
  tariffe: { STANDARD: number; STR30: number; SUPP18: number; CTRB_H?: number | null } | null,
): CostoStdPersona[] {
  const out = new Map<string, CostoStdPersona>();
  for (const r of adit) {
    const k = `${r.meseCompetenza}|${r.cf}`;
    const x = out.get(k) ?? { mese: r.meseCompetenza, cf: r.cf, nome: `${r.cognome} ${r.nome}`.trim(), costo: 0, fonte: "fattura" as const };
    x.costo += r.costo;
    out.set(k, x);
  }
  if (tariffe) {
    const perMese = new Map<string, { nome: string; lavoro: number; straord: number; suppl: number }>();
    for (const r of ore) {
      const k = `${r.mese}|${r.cf}`;
      if (out.has(k)) continue; // il costo fatturato vince sulle ore
      const x = perMese.get(k) ?? { nome: r.nome, lavoro: 0, straord: 0, suppl: 0 };
      x.lavoro += r.lavoro; x.straord += r.straord; x.suppl += r.suppl;
      perMese.set(k, x);
    }
    for (const [k, x] of perMese) {
      const [mese, cf] = k.split("|");
      const costo = x.lavoro * tariffe.STANDARD + x.straord * tariffe.STR30 + x.suppl * tariffe.SUPP18 + (x.lavoro + x.straord + x.suppl) * (tariffe.CTRB_H ?? 0);
      if (costo > 0) out.set(k, { mese, cf, nome: x.nome, costo, fonte: "ore" });
    }
  }
  return [...out.values()].map((x) => ({ ...x, costo: Math.round(x.costo * 100) / 100 }));
}

/** Somministrato (codice fiscale) → driver Amazon: stesso nome normalizzato, con una sola persona e un solo driver con quel nome. */
export function driverPerCf(persone: { cf: string; nome: string }[], transporter: { transporterId: string; nomi: string[] }[]): Map<string, string> {
  const cfPerNome = new Map<string, string | null>();
  for (const p of persone) { const k = chiaveNome(p.nome); if (k) cfPerNome.set(k, cfPerNome.has(k) && cfPerNome.get(k) !== p.cf ? null : p.cf); }
  const trovati = new Map<string, string[]>();
  for (const t of transporter) {
    const cf = [...new Set(t.nomi.map((n) => cfPerNome.get(chiaveNome(n))).filter((x): x is string => !!x))];
    if (cf.length === 1) trovati.set(cf[0], [...(trovati.get(cf[0]) ?? []), t.transporterId]);
  }
  return new Map([...trovati].filter(([, ids]) => ids.length === 1).map(([cf, ids]) => [cf, ids[0]]));
}

type RigaMese = { periodo: string; stazione: string; completo: boolean; costiCompleti: boolean; rotteComplete: boolean; spediti: number; consegnati: number; rotte: number; costo: number; ricavo: number; cppSpediti: number | null; ricavoPerPacco: number | null; marginePerPacco: number | null };
export type Totali = { costo: number; ricavo: number; spediti: number; consegnati: number; rotte: number; cpp: number | null; ricavoPerPacco: number | null; marginePerPacco: number | null };
const totali = (rs: RigaMese[]): Totali => {
  const t = rs.reduce((a, r) => ({ costo: a.costo + r.costo, ricavo: a.ricavo + r.ricavo, spediti: a.spediti + r.spediti, consegnati: a.consegnati + r.consegnati, rotte: a.rotte + r.rotte }), { costo: 0, ricavo: 0, spediti: 0, consegnati: 0, rotte: 0 });
  const cpp = t.spediti ? t.costo / t.spediti : null, ric = t.spediti ? t.ricavo / t.spediti : null;
  return { ...t, cpp, ricavoPerPacco: ric, marginePerPacco: cpp != null && ric != null ? ric - cpp : null };
};
export const meseCompleto = (r: Pick<RigaMese, "completo" | "costiCompleti" | "rotteComplete">) => r.completo && r.costiCompleti && r.rotteComplete;

/**
 * Riepilogo per il mese scelto e da inizio anno fino a quel mese (righe della vista Mese). Da inizio anno entrano solo
 * i mesi completi (pacchi, costi e fatture): gli altri sono elencati in `esclusi`. Senza mese: l'ultimo mese completo.
 * `inArrivo`: il mese più recente con pacchi e costi ma fatture non ancora complete (solo il costo per pacco è sicuro).
 */
export function riepilogoMese<T extends RigaMese>(righe: T[], mese?: string | null) {
  const tot = righe.filter((r) => r.stazione === "TOTALE").sort((a, b) => a.periodo.localeCompare(b.periodo));
  const completi = tot.filter(meseCompleto).map((r) => r.periodo);
  const scelto = mese && tot.some((r) => r.periodo === mese) ? mese : completi.at(-1) ?? null;
  if (!scelto) return null;
  const riga = tot.find((r) => r.periodo === scelto)!;
  const anno = scelto.slice(0, 4);
  const mesiYtd = tot.filter((r) => r.periodo.startsWith(anno) && r.periodo <= scelto);
  const inclusi = mesiYtd.filter(meseCompleto).map((r) => r.periodo);
  const ds = [...new Set(righe.map((r) => r.stazione).filter((s) => s !== "TOTALE" && s !== "NON_ALLOCATO"))].sort();
  const inArrivo = [...tot].reverse().find((r) => r.periodo > (completi.at(-1) ?? "") && r.completo && r.costiCompleti && !r.rotteComplete) ?? null;
  return {
    mese: scelto, completo: meseCompleto(riga), riga, perDs: righe.filter((r) => r.periodo === scelto && ds.includes(r.stazione)),
    ytd: totali(tot.filter((r) => inclusi.includes(r.periodo))), ytdPerDs: ds.map((d) => ({ stazione: d, ...totali(righe.filter((r) => r.stazione === d && inclusi.includes(r.periodo))) })),
    inclusi, esclusi: mesiYtd.filter((r) => !meseCompleto(r)).map((r) => r.periodo), mesi: tot.map((r) => ({ mese: r.periodo, completo: meseCompleto(r) })),
    inArrivo: inArrivo ? { mese: inArrivo.periodo, cpp: inArrivo.cppSpediti, spediti: inArrivo.spediti } : null,
  };
}
