/**
 * Soste durante il giro (richiesta n. 13 del sito; analisi e soglie in docs/telematica/PROMPT_soste_giro_gls.md).
 * Dai percorsi della telematica si prendono le soste tra la prima partenza e l'ultimo rientro, lontano da deposito, parcheggi e
 * officine, e se ne tengono due tipi: CASA = nella via di casa **di chi guidava quel giorno**, o in una via vicina; LUNGA = oltre
 * la soglia, non a casa. La casa degli altri autisti non conta mai: lì si passa per consegnare. È un segnale, non una colpa.
 * Regole pure: le letture stanno in src/lib/telematica/soste.ts e in scripts/registra-soste-neon.mts, che usano queste funzioni.
 */
import { basiDelMese, durataMin, giornataMezzo, luogo, type Tappa } from "./telematica";
import { chiaveLuogo, parcheggiConCivico, tappeConParcheggi } from "./telematicaCase";
import { distanzaVie, parcheggiDelMese, type Riquadro } from "./telematicaVicine";

export type SoglieSoste = { casaMinuti: number; casaMetri: number; lungaMinuti: number };
export const SOGLIE_SOSTE: SoglieSoste = { casaMinuti: 20, casaMetri: 100, lungaMinuti: 75 };
/** I codici delle station come li scrive il sito, anche se in Configurazione sono in minuscolo o con uno spazio. */
export const codiciStation = (xs: readonly string[]) => [...new Set(xs.map((x) => x.trim().toUpperCase()).filter(Boolean))];
/** due soste nello stesso posto separate da uno spostamento più breve di così (sotto tutti e due i limiti) sono una sola */
export const SPOSTAMENTO_BREVE = { km: 0.2, minuti: 3 };

export type Sosta = { dalle: string; alle: string; minuti: number; luogo: string | null };
/** Le soste del giro di un furgone. `esclusi` = basi, parcheggi e officine: il nome del luogo o la sua chiave "via|comune". */
export function sosteDelGiro(tappe: Tappa[] | null | undefined, esclusi: ReadonlySet<string>): Sosta[] {
  const g = giornataMezzo(tappe).tappe, guide = g.flatMap((t, i) => (t.t === "G" ? [i] : []));
  if (guide.length < 2) return [];
  const out: Sosta[] = [];
  let breve = false; // l'ultimo spostamento è stato così corto da non contare
  for (const t of g.slice(guide[0] + 1, guide[guide.length - 1])) {
    if (t.t === "G") { breve = t.km < SPOSTAMENTO_BREVE.km && durataMin(t) < SPOSTAMENTO_BREVE.minuti; continue; }
    const l = luogo(t.dove), u = out[out.length - 1];
    if (u && breve && l && u.luogo === l) { u.alle = t.a; u.minuti = durataMin({ da: u.dalle, a: u.alle }); }
    else out.push({ dalle: t.da, alle: t.a, minuti: durataMin(t), luogo: l });
  }
  return out.filter((s) => !s.luogo || !(esclusi.has(s.luogo) || esclusi.has(chiaveLuogo(s.luogo) ?? "")));
}

/** Un giro del log di GLS con quel furgone: chi guidava e quando è stato fuori (minuti dall'inizio del giorno). */
export type GiroLog = { persona: string | null; autistaIgnoto: boolean; u1: number | null; e2: number | null };
export type ChiGuidava = { persona: string | null; autistaIgnoto: boolean };
const minuti = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/**
 * Chi guidava durante una sosta. Un autista solo in tutta la giornata: lui. Due autisti: quello del giro in corso quando la
 * sosta comincia (tra partenza e rientro nel log); se non si capisce, la sosta non si attribuisce a nessuno.
 */
export function autistaDellaSosta(giri: readonly GiroLog[], dalle: string): ChiGuidava {
  const uno = (xs: readonly GiroLog[]): GiroLog | null => (xs.length > 0 && (xs.length === 1 || (xs[0].persona !== null && xs.every((g) => g.persona === xs[0].persona))) ? xs[0] : null);
  const m = minuti(dalle), g = uno(giri) ?? uno(giri.filter((x) => x.u1 !== null && x.e2 !== null && x.u1 <= m && m < x.e2));
  return g ? { persona: g.persona, autistaIgnoto: g.autistaIgnoto } : { persona: null, autistaIgnoto: giri.length > 0 && giri.every((x) => x.autistaIgnoto) };
}

export type TipoSosta = "CASA" | "LUNGA";
/**
 * Che sosta è, null se non interessa. `casa` = via e comune di casa di chi guidava (null se non si sa: allora può essere solo
 * lunga). `mappa` = le vie già cercate sulla mappa; un posto dove la sera dormono più furgoni non è mai «via vicina».
 */
export function classificaSosta(s: Sosta, casa: string | null, soglie: SoglieSoste, mappa: Record<string, Riquadro[] | null | undefined>, parcheggi: ReadonlySet<string> = new Set()): { tipo: TipoSosta; metri: number | null } | null {
  const qui = chiaveLuogo(s.luogo), sua = chiaveLuogo(casa);
  let aCasa = false, metri: number | null = null;
  if (qui && sua) {
    if (qui === sua) aCasa = true;
    else if (soglie.casaMetri > 0 && !parcheggi.has(qui)) {
      const d = distanzaVie(mappa[qui] ?? [], mappa[sua] ?? []);
      if (d !== null && d <= soglie.casaMetri) { aCasa = true; metri = Math.round(d); }
    }
  }
  if (aCasa) return s.minuti >= soglie.casaMinuti ? { tipo: "CASA", metri } : null;
  return s.minuti >= soglie.lungaMinuti ? { tipo: "LUNGA", metri: null } : null;
}

export type RigaPercorso = { giorno: string; targa: string; km: number; tappe: Tappa[] | null };
export type SostaDelGiorno = Sosta & { giorno: string; targa: string };
export const giornoTarga = (giorno: string, targa: string) => `${giorno}|${targa}`;
/**
 * Le soste dei giorni chiesti, ancora senza autista. `righe` sono i percorsi di tutto il mese: servono a capire dove sono il
 * deposito e i parcheggi. `lette` = i furgoni e i giorni che il GPS ha visto davvero.
 */
export function sosteDeiGiorni(x: { righe: RigaPercorso[]; giorni: ReadonlySet<string>; luoghi: { luogo: string; tipo: string }[]; officine: string[]; case_: Record<string, string> }): { soste: SostaDelGiorno[]; parcheggi: Set<string>; lette: Set<string> } {
  const segnati = parcheggiConCivico(x.luoghi);
  const righe = x.righe.filter((r) => r.km >= 1 && r.tappe?.length).map((r) => ({ ...r, tappe: tappeConParcheggi(r.tappe, segnati) }));
  const esclusi = new Set([...basiDelMese(righe, x.luoghi, x.officine, x.case_), ...x.officine]);
  const chiesti = righe.filter((r) => x.giorni.has(r.giorno));
  return {
    soste: chiesti.flatMap((r) => sosteDelGiro(r.tappe, esclusi).map((s) => ({ ...s, giorno: r.giorno, targa: r.targa }))),
    parcheggi: parcheggiDelMese(righe), lette: new Set(chiesti.map((r) => giornoTarga(r.giorno, r.targa))),
  };
}

export type SostaTrovata = { giorno: string; targa: string; dalle: string; alle: string; minuti: number; luogo: string; tipo: TipoSosta; persona: string | null; nome: string | null; autistaIgnoto: boolean; metri: number | null };
export const SENZA_LUOGO = "posto non indicato dal GPS";
/** A ogni sosta il suo autista (dal log, per giorno e targa) e il suo tipo: restano solo quelle da salvare. */
export function sosteDaSalvare(x: { soste: SostaDelGiorno[]; parcheggi: ReadonlySet<string>; giri: ReadonlyMap<string, GiroLog[]>; casaDi: ReadonlyMap<string, string>; nomeDi: ReadonlyMap<string, string>; mappa: Record<string, Riquadro[] | null | undefined>; soglie: SoglieSoste }): SostaTrovata[] {
  return x.soste.flatMap((s) => {
    const chi = autistaDellaSosta(x.giri.get(giornoTarga(s.giorno, s.targa)) ?? [], s.dalle);
    const c = classificaSosta(s, chi.persona ? x.casaDi.get(chi.persona) ?? null : null, x.soglie, x.mappa, x.parcheggi);
    return c ? [{ giorno: s.giorno, targa: s.targa, dalle: s.dalle, alle: s.alle, minuti: s.minuti, luogo: s.luogo ?? SENZA_LUOGO, ...c, ...chi, nome: chi.persona ? x.nomeDi.get(chi.persona) ?? null : null }] : [];
  });
}

/**
 * Quanto si è potuto guardare, giorno per giorno: i furgoni con il percorso e, tra le uscite del log, quelle di cui si sa chi
 * guidava e dove abita. Solo per quei giorni e quelle uscite «nessuna sosta» è un vero zero. `prima` = quante erano all'ultima
 * ricerca: se quel giorno guidava un dipendente di cui adesso manca la casa (si toglie 30 giorni dopo l'uscita) il numero non
 * scende, perché allora si era guardato davvero.
 */
export function giorniGuardati(lette: ReadonlySet<string>, giri: ReadonlyMap<string, GiroLog[]>, casaDi: ReadonlyMap<string, string>, prima: ReadonlyMap<string, number> = new Map()): { giorno: string; viste: number; conCasa: number }[] {
  const per = new Map<string, { giorno: string; viste: number; conCasa: number }>(), senzaCasa = new Set<string>();
  for (const k of lette) {
    const giorno = k.split("|")[0], x = per.get(giorno) ?? { giorno, viste: 0, conCasa: 0 };
    x.viste++; x.conCasa += (giri.get(k) ?? []).filter((g) => g.persona !== null && casaDi.has(g.persona)).length;
    if ((giri.get(k) ?? []).some((g) => g.persona?.startsWith("SIC:") && !casaDi.has(g.persona))) senzaCasa.add(giorno);
    per.set(giorno, x);
  }
  for (const x of per.values()) if (senzaCasa.has(x.giorno)) x.conCasa = Math.max(x.conCasa, prima.get(x.giorno) ?? 0);
  return [...per.values()].sort((a, b) => a.giorno.localeCompare(b.giorno));
}

export type SostaSalvata = SostaTrovata & { id: string; stato: string };
const CAMPI = ["dalle", "alle", "minuti", "luogo", "tipo", "persona", "nome", "autistaIgnoto", "metri"] as const;
/**
 * Una sosta «vicino a casa» già salvata, di chi quel furgone lo guidava davvero ma adesso non ha più una casa nel sito (le case
 * si tolgono 30 giorni dopo l'uscita): la casa manca, non è cambiata, quindi la sosta resta quella che era.
 */
export const casaPersa = (giri: ReadonlyMap<string, GiroLog[]>, casaDi: ReadonlyMap<string, string>) => (s: SostaSalvata): boolean =>
  s.tipo === "CASA" && s.persona !== null && !casaDi.has(s.persona) && (giri.get(giornoTarga(s.giorno, s.targa)) ?? []).some((g) => g.persona === s.persona);
/**
 * Un ricalcolo contro quello che c'è già. Stato e nota non si toccano mai, e di una sosta già guardata nemmeno chi guidava, il
 * posto e il tipo: la decisione e la nota valgono per quella persona, al massimo si aggiornano gli orari. Una sosta non più trovata si toglie solo se nessuno
 * l'ha ancora guardata e solo se di quel furgone e quel giorno il percorso c'è (`lette`): i percorsi si cancellano dopo 120
 * giorni e lo storico deve restare. Una sosta già guardata che adesso comincia a un minuto diverso resta la stessa.
 */
export function confrontaSoste(trovate: SostaTrovata[], salvate: SostaSalvata[], lette: ReadonlySet<string>, persa: (s: SostaSalvata) => boolean = () => false): { nuove: SostaTrovata[]; cambiate: { id: string; dati: SostaTrovata }[]; togli: string[] } {
  const libere = new Map(salvate.map((s) => [`${giornoTarga(s.giorno, s.targa)}|${s.dalle}`, s]));
  const nuove: SostaTrovata[] = [], cambiate: { id: string; dati: SostaTrovata }[] = [], resto: SostaTrovata[] = [];
  const guardata = (s: SostaSalvata) => s.stato !== "DA_VERIFICARE";
  const abbina = (t: SostaTrovata, s: SostaSalvata) => {
    libere.delete(`${giornoTarga(s.giorno, s.targa)}|${s.dalle}`);
    const { luogo, tipo, persona, nome, autistaIgnoto, metri } = s;
    const dati = guardata(s) ? { ...t, luogo, tipo, persona, nome, autistaIgnoto, metri } : persa(s) && t.persona === persona ? { ...t, tipo, metri } : t;
    if (CAMPI.some((k) => dati[k] !== s[k])) cambiate.push({ id: s.id, dati });
  };
  for (const t of trovate) { const s = libere.get(`${giornoTarga(t.giorno, t.targa)}|${t.dalle}`); if (s) abbina(t, s); else resto.push(t); }
  for (const t of resto) {
    const s = [...libere.values()].find((x) => (guardata(x) || persa(x)) && x.giorno === t.giorno && x.targa === t.targa && x.luogo === t.luogo && x.dalle < t.alle && t.dalle < x.alle);
    if (s) abbina(t, s); else nuove.push(t);
  }
  return { nuove, cambiate, togli: [...libere.values()].filter((s) => !guardata(s) && !persa(s) && lette.has(giornoTarga(s.giorno, s.targa))).map((s) => s.id) };
}

/**
 * Quali giorni rifare: gli ultimi scaricati, più quelli rimasti indietro perché il log è arrivato tardi o è stato corretto.
 * La lettura pesante è il mese intero dei percorsi, quindi gli arretrati dei mesi già da leggere si fanno tutti e, oltre a
 * quelli, un mese solo per volta: il più recente. Gli altri toccano alle notti dopo.
 */
export function giorniDaRifare(recenti: readonly string[], arretrati: readonly string[]): string[] {
  const mesi = new Set(recenti.map((g) => g.slice(0, 7))), altro = arretrati.map((g) => g.slice(0, 7)).filter((m) => !mesi.has(m)).sort().at(-1);
  if (altro) mesi.add(altro);
  return [...new Set([...recenti, ...arretrati.filter((g) => mesi.has(g.slice(0, 7)))])].sort();
}

type DaContare = { giorno: string; minuti: number; tipo: string; persona: string | null; nome: string | null; stato: string };
/** I quattro numeri del mese. Le soste giustificate non contano, come le notti: si dicono a parte. */
export function numeriSoste(soste: DaContare[]): { casa: number; autisti: number; minuti: number; lunghe: number; giustificate: number } {
  const conta = soste.filter((s) => s.stato !== "GIUSTIFICATO"), casa = conta.filter((s) => s.tipo === "CASA");
  return { casa: casa.length, autisti: new Set(casa.map((s) => s.persona)).size, minuti: casa.reduce((t, s) => t + s.minuti, 0), lunghe: conta.length - casa.length, giustificate: soste.length - conta.length };
}

/** `casa`, `minuti` e `giorni` null = di questa persona il sito non sa dove abita: manca, non è zero. */
export type RigaAutista = { persona: string | null; nome: string; casa: number | null; minuti: number | null; giorni: number | null; lunghe: number; giustificate: number };
export const SENZA_AUTISTA = "Non si sa chi guidava";
/** Il mese autista per autista: prima chi si è fermato di più vicino a casa. In fondo le soste senza autista. */
export function riepilogoAutisti(soste: DaContare[], conCasa: ReadonlySet<string>): RigaAutista[] {
  const per = new Map<string | null, DaContare[]>();
  for (const s of soste) per.set(s.persona, [...(per.get(s.persona) ?? []), s]);
  return [...per.entries()].map(([persona, xs]) => {
    const n = numeriSoste(xs), giorni = new Set(xs.filter((s) => s.tipo === "CASA" && s.stato !== "GIUSTIFICATO").map((s) => s.giorno)).size;
    const nota = persona !== null && (n.casa > 0 || conCasa.has(persona) || xs.some((s) => s.tipo === "CASA"));
    return { persona, nome: persona === null ? SENZA_AUTISTA : xs.find((s) => s.nome)?.nome ?? persona, casa: nota ? n.casa : null, minuti: nota ? n.minuti : null, giorni: nota ? giorni : null, lunghe: n.lunghe, giustificate: n.giustificate };
  }).sort((a, b) => Number(a.persona === null) - Number(b.persona === null) || (b.casa ?? 0) - (a.casa ?? 0) || (b.minuti ?? 0) - (a.minuti ?? 0) || b.lunghe - a.lunghe || a.nome.localeCompare(b.nome, "it"));
}
