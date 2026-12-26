/**
 * La riunione di ogni settimana (titolare 24/12/2026: «in riunione voglio sapere al volo com'è andata la settimana, cosa è previsto
 * la prossima, com'era andata l'anno prima, cosa mi aspetto nel prossimo mese… i furgoni necessari, le teste necessarie, se ho furgoni e
 * teste in più, e prendiamo decisioni»). Qui non si rifà nessun conto: si mettono in fila numeri che il sito ha già, sempre con gli
 * stessi confronti nello stesso ordine. Puro: le letture sono in `src/lib/riunione.ts`. Mancante resta null, mai zero.
 */
import { isRotta } from "@/domain/fatture/classifica";
import { CLASSI_EXTRA_PREVISTE } from "@/domain/forecast/tariffe";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import type { RigaRiconsegna } from "@/domain/flotta/riconsegne";

/** Adesso, quanto era previsto, il periodo prima, un anno fa. */
export type Quattro = { ora: number | null; previste: number | null; prima: number | null; annoFa: number | null };
export type Scarto = { diff: number; pct: number | null };
export const scarto = (ora: number | null, allora: number | null): Scarto | null =>
  ora === null || allora === null ? null : { diff: ora - allora, pct: allora > 0 ? ((ora - allora) / allora) * 100 : null };

/**
 * Gli euro che si possono confrontare. Una previsione conta rotte, carburante, bonus, annullate e formazione; una fattura di un
 * anno fa ha dentro anche gli incentivi stagionali e le voci una tantum, che arrivano settimane dopo. Metterli insieme dà la
 * risposta sbagliata (la settimana 13–19 dicembre 2026 sembrava sotto l'anno prima ed era sopra): gli altri importi stanno a parte.
 */
export const confrontabile = (classe: string): boolean => isRotta(classe) || CLASSI_EXTRA_PREVISTE.includes(classe);

export type RigaEuro = { ds: string; data: string; classe: string; avere: number };
export type Euro = { alPari: number; altro: number };
const vuoto = (): Euro => ({ alPari: 0, altro: 0 });
/** Fatturato per «DS|domenica» e «DS|AAAA-MM», diviso tra euro confrontabili e tutto il resto. */
export function euroPer(righe: readonly RigaEuro[]): { settimana: Map<string, Euro>; mese: Map<string, Euro> } {
  const settimana = new Map<string, Euro>(), mese = new Map<string, Euro>();
  for (const r of righe) for (const [m, k] of [[settimana, `${r.ds}|${inizioSettimana(r.data)}`], [mese, `${r.ds}|${r.data.slice(0, 7)}`]] as const) {
    const x = m.get(k) ?? vuoto(); if (confrontabile(r.classe)) x.alPari += r.avere; else x.altro += r.avere; m.set(k, x);
  }
  return { settimana, mese };
}
/** Somma solo se c'è per tutte le station chieste: un pezzo non è il totale. */
export const tutte = (xs: readonly (number | null | undefined)[]): number | null => (xs.length && xs.every((x) => x !== null && x !== undefined) ? (xs as number[]).reduce((a, x) => a + x, 0) : null);

// ───────────────────────── furgoni: adesso e dopo le restituzioni ─────────────────────────
export type FurgoniDs = {
  ds: string; ho: number | null; servono: number | null; avanza: number | null;
  /** da restituire da oggi in avanti */ daRestituire: number;
  /** da restituire con la data già passata e nessun esito scritto: il sito non sa se sono già fuori dal conto */ senzaEsito: number;
  /** in arrivo da un'altra station, da oggi in avanti */ arrivi: number; /** arrivi con la data passata e senza esito: forse sono già tra quelli di oggi, quindi non si aggiungono */ arriviSenzaEsito: number;
  /** vanno in un'altra station: non tornano a nessuno, ma da qui se ne vanno */ spostati: number;
  /** quanti ne restano a piano finito, contando anche quelle senza esito */ dopo: number | null; avanzaDopo: number | null;
  /** la settimana, tra tutte quelle che il forecast copre, in cui a piano finito ne servono di più: può essere oltre le tre settimane di «servono» */ peggio: { domenica: string; servono: number; avanza: number } | null;
};
/** Dove vanno i furgoni degli spostamenti del piano: la prima station scritta in «dove». */
const destinazione = (dove: string | null, station: readonly string[]) => station.find((s) => (dove ?? "").toUpperCase().includes(s)) ?? null;
export function furgoniRiunione(flotta: readonly { ds: string; ho: number | null; servono: number | null }[], piano: readonly Pick<RigaRiconsegna, "giorno" | "station" | "tipo" | "quantita" | "stato" | "fatti" | "dove">[], oggi: string, massime: Readonly<Record<string, readonly { domenica: string; servono: number | null }[]>> = {}): FurgoniDs[] {
  const station = flotta.map((f) => f.ds), resta = (r: (typeof piano)[number]) => (r.stato === "FATTO" ? 0 : Math.max(0, r.quantita - (r.fatti ?? 0)));
  return flotta.map(({ ds, ho, servono }) => {
    const mie = piano.filter((r) => r.station === ds), via = mie.filter((r) => r.tipo !== "SPOSTAMENTO"), spostati = mie.filter((r) => r.tipo === "SPOSTAMENTO").reduce((a, r) => a + resta(r), 0), daRestituire = via.filter((r) => r.giorno >= oggi).reduce((a, r) => a + resta(r), 0), senzaEsito = via.filter((r) => r.giorno < oggi).reduce((a, r) => a + resta(r), 0);
    const verso = piano.filter((r) => r.tipo === "SPOSTAMENTO" && r.station !== ds && destinazione(r.dove, station) === ds), arrivi = verso.filter((r) => r.giorno >= oggi).reduce((a, r) => a + resta(r), 0), arriviSenzaEsito = verso.filter((r) => r.giorno < oggi).reduce((a, r) => a + resta(r), 0);
    const dopo = ho === null ? null : ho - daRestituire - senzaEsito - spostati + arrivi;
    const p = (massime[ds] ?? []).reduce<{ domenica: string; servono: number } | null>((m, x) => (x.servono !== null && x.servono > (m?.servono ?? 0) ? { domenica: x.domenica, servono: x.servono } : m), null);
    return { ds, ho, servono, peggio: p && dopo !== null ? { ...p, avanza: dopo - p.servono } : null, avanza: ho === null || servono === null ? null : ho - servono, daRestituire, senzaEsito, arrivi, arriviSenzaEsito, spostati, dopo, avanzaDopo: dopo === null || servono === null ? null : dopo - servono };
  });
}
export function furgoniInsieme(xs: readonly FurgoniDs[]): Omit<FurgoniDs, "ds" | "peggio"> {
  const s = (k: "ho" | "servono" | "avanza" | "dopo" | "avanzaDopo") => tutte(xs.map((x) => x[k])), n = (k: "daRestituire" | "senzaEsito" | "arrivi" | "arriviSenzaEsito" | "spostati") => xs.reduce((a, x) => a + x[k], 0);
  return { ho: s("ho"), servono: s("servono"), avanza: s("avanza"), daRestituire: n("daRestituire"), senzaEsito: n("senzaEsito"), arrivi: n("arrivi"), arriviSenzaEsito: n("arriviSenzaEsito"), spostati: n("spostati"), dopo: s("dopo"), avanzaDopo: s("avanzaDopo") };
}

// ───────────────────────── teste ─────────────────────────
export type TesteSettimana = { domenica: string; /** false = per quella settimana il forecast non c'è: non si sa quante ne servono */ si: boolean; /** quante ne mancano comunque, anche rinnovando tutti */ mancano: number; servono: number; /** se non si rinnova nessun contratto */ senzaRinnovi: number; /** rinnovando tutti quelli in scadenza */ conRinnovi: number; /** contratti che finiscono prima della fine della settimana */ inScadenza: number; /** il minimo da rinnovare */ rinnovi: number };
type RigaFab = { settimana: string; rotte: number; necessari: number; disponibili: number; daRinnovare: number; rinnoviNecessari: number };
export const testeDs = (righe: readonly RigaFab[]): TesteSettimana[] => righe.map((r) => ({ domenica: r.settimana, si: r.rotte > 0, mancano: r.rotte > 0 ? Math.max(0, Math.ceil(r.necessari) - r.disponibili - r.daRinnovare) : 0, servono: Math.ceil(r.necessari), senzaRinnovi: r.disponibili, conRinnovi: r.disponibili + r.daRinnovare, inScadenza: r.daRinnovare, rinnovi: r.rinnoviNecessari }));
/** Le station insieme: si sommano. I rinnovi restano la somma di quelli di ognuna: chi avanza in una station non copre un'altra da solo. */
export function testeInsieme(per: readonly TesteSettimana[][]): TesteSettimana[] {
  if (!per.length || per.some((p) => !p.length)) return [];
  return per[0].map((_, i) => per.reduce<TesteSettimana>((a, p) => ({ domenica: p[i].domenica, si: a.si && p[i].si, mancano: a.mancano + p[i].mancano, servono: a.servono + p[i].servono, senzaRinnovi: a.senzaRinnovi + p[i].senzaRinnovi, conRinnovi: a.conRinnovi + p[i].conRinnovi, inScadenza: a.inScadenza + p[i].inScadenza, rinnovi: a.rinnovi + p[i].rinnovi }), { domenica: "", si: true, mancano: 0, servono: 0, senzaRinnovi: 0, conRinnovi: 0, inScadenza: 0, rinnovi: 0 }));
}

// ───────────────────────── cosa decidere ─────────────────────────
export type Proposta = { id: string; /** cosa si potrebbe decidere, da leggere ad alta voce */ testo: string; perche: string; href: string };
const n = (x: number) => Math.round(x).toLocaleString("it-IT", { useGrouping: "always" });
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const giornoMese = (d: string) => `${Number(d.slice(8, 10))} ${MESI[Number(d.slice(5, 7)) - 1]}`;
/** «il 2 gennaio», «l'8 gennaio» */
export const ilGiorno = (d: string) => (["08", "11"].includes(d.slice(8, 10)) ? `l'${giornoMese(d)}` : `il ${giornoMese(d)}`);
export const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
/** Proposte che i numeri suggeriscono. Il sito propone soltanto: decide chi è in riunione. */
export function proposte(x: { furgoni: readonly FurgoniDs[]; teste: readonly { ds: string; settimane: TesteSettimana[] }[] | null }): Proposta[] {
  const out: Proposta[] = [];
  const manca = (f: FurgoniDs) => Math.min(f.avanzaDopo ?? 0, f.peggio?.avanza ?? 0);
  const mancano = x.furgoni.filter((f) => manca(f) < 0).sort((a, b) => manca(a) - manca(b)), avanzano = x.furgoni.filter((f) => f.avanzaDopo !== null && Math.min(f.avanzaDopo, f.peggio?.avanza ?? f.avanzaDopo) > 0).sort((a, b) => Math.min(b.avanzaDopo!, b.peggio?.avanza ?? b.avanzaDopo!) - Math.min(a.avanzaDopo!, a.peggio?.avanza ?? a.avanzaDopo!));
  for (const f of mancano) {
    const chi = avanzano[0], peggio = f.peggio && f.peggio.avanza < (f.avanzaDopo ?? 0) ? f.peggio : null, q = -manca(f), servono = peggio ? peggio.servono : f.servono!, via = f.daRestituire + f.senzaEsito;
    out.push({ id: `furgoni-${f.ds}`, testo: `${f.ds}: ${via ? "dopo le restituzioni " : ""}${q === 1 ? "manca 1 furgone" : `mancano ${n(q)} furgoni`}${peggio ? ` nella settimana del ${giornoMese(peggio.domenica)}` : ""}. ${via ? "Restituirne di meno" : chi ? "Prenderli" : "Vanno noleggiati"}${chi ? `${via ? ", o prenderli" : ""} da ${chi.ds}, che ne avrebbe ${n(Math.min(chi.avanzaDopo!, chi.peggio?.avanza ?? chi.avanzaDopo!))} in più` : ""}.`,
      perche: `Oggi ne ha ${n(f.ho!)}${via ? `, ne tornano ai noleggiatori ${n(via)}` : ""}${f.spostati ? `, ne vanno in un'altra station ${n(f.spostati)}` : ""}${f.arrivi ? `, ne arrivano ${n(f.arrivi)}` : ""}: ne restano ${n(f.dopo!)}. Nel giorno più pieno ne servono ${n(servono)}.`, href: "/vehicles/riconsegne" });
  }
  const aperte = x.furgoni.filter((f) => f.senzaEsito > 0);
  if (aperte.length) { const q = aperte.reduce((a, f) => a + f.senzaEsito, 0); out.push({ id: "riconsegne-esito", testo: `Scrivere com'è andata per ${n(q)} ${q === 1 ? "furgone" : "furgoni"} che ${q === 1 ? "doveva" : "dovevano"} già essere ${q === 1 ? "restituito" : "restituiti"}.`, perche: `La data è passata e nessuno ha scritto se ${q === 1 ? "è stato consegnato" : "sono stati consegnati"}: ${elenco(aperte.map((f) => `${f.ds} ${n(f.senzaEsito)}`))}. Finché non si sa, il conto dei furgoni che restano è prudente.`, href: "/vehicles/riconsegne" }); }
  if (x.teste) for (const i of [0, 1, 2]) {
    const c = x.teste.map((t) => ({ ds: t.ds, r: t.settimane[i] })).filter((t) => t.r?.si && t.r.mancano > 0).sort((a, b) => b.r.mancano - a.r.mancano);
    if (!c.length) continue;
    out.push({ id: `persone-${c[0].r.domenica}`, testo: `Trovare persone per la settimana del ${giornoMese(c[0].r.domenica)}: ne mancano ${elenco(c.map((t) => `${n(t.r.mancano)} a ${t.ds}`))}, anche rinnovando tutti.`, perche: "I contratti in scadenza non bastano: servono assunzioni, somministrati nuovi o qualcuno da un'altra station.", href: "/personale-fabbisogno" });
    break;
  }
  if (x.teste) for (const i of [0, 1, 2]) {
    const w = x.teste.map((t) => ({ ds: t.ds, r: t.settimane[i] })).filter((t) => t.r?.si && t.r.rinnovi > 0).sort((a, b) => b.r.rinnovi - a.r.rinnovi);
    if (!w.length) continue;
    const q = w.reduce((a, t) => a + t.r.rinnovi, 0);
    out.push({ id: `rinnovi-${w[0].r.domenica}`, testo: `Rinnovare almeno ${q === 1 ? "un contratto" : `${n(q)} contratti`} entro ${ilGiorno(addGiorni(w[0].r.domenica, -1))}: ${elenco(w.map((t) => `${t.ds} ${n(t.r.rinnovi)}`))}.`, perche: "È il minimo per fare le rotte previste: conta chi c'è, chi finisce il contratto e quante persone servono oggi per ogni rotta.", href: "/personale-fabbisogno" });
    break; // la prima settimana in cui servono: le altre sono nella tabella
  }
  return out;
}

// ───────────────────────── decisioni scritte ─────────────────────────
export type StatoDecisione = "APERTA" | "FATTA" | "LASCIATA";
export type Decisione = { id: string; appalto: "AMAZON" | "GLS"; /** la domenica della settimana in cui è stata presa */ settimana: string; testo: string; chi: string | null; entro: string | null; stato: StatoDecisione; /** quando è stata chiusa (AAAA-MM-GG) */ chiusaIl: string | null };
/** Quelle prima di questa settimana: si rileggono in testa finché sono aperte; le chiuse restano una settimana, così un tocco sbagliato si annulla. */
export const daRileggere = (xs: readonly Decisione[], oggi: string): Decisione[] => { const q = inizioSettimana(oggi); return xs.filter((d) => d.settimana < q && (d.stato === "APERTA" || (d.chiusaIl ?? "") >= addGiorni(oggi, -7))); };
export const diQuestaSettimana = (xs: readonly Decisione[], oggi: string): Decisione[] => xs.filter((d) => d.settimana >= inizioSettimana(oggi));

// ───────────────────────── GLS: le penali ─────────────────────────
export type PenaliMese = { mese: string; quante: number; euro: number; motivi: { causale: string; quante: number; euro: number }[] };
/** GLS scrive le penali una volta al mese, nel mandato del mese intero: un mese senza righe non è un mese senza penali. */
export function penaliPerMese(righe: readonly { mese: string; causale: string; quante: number; euro: number }[]): PenaliMese[] {
  const per = new Map<string, PenaliMese>();
  for (const r of righe) { const m = per.get(r.mese) ?? { mese: r.mese, quante: 0, euro: 0, motivi: [] }; const e = Math.abs(r.euro); m.quante += r.quante; m.euro += e; const c = r.causale.trim().replace(/POSR/i, "POST"), nome = c.charAt(0).toUpperCase() + c.slice(1).toLowerCase().replace(/^ap /, "AP ").replace(/^od /, "OD "), g = m.motivi.find((x) => x.causale === nome); if (g) { g.quante += r.quante; g.euro += e; } else m.motivi.push({ causale: nome, quante: r.quante, euro: e }); per.set(r.mese, m); }
  for (const m of per.values()) m.motivi.sort((a, b) => b.euro - a.euro);
  return [...per.values()].sort((a, b) => a.mese.localeCompare(b.mese));
}
