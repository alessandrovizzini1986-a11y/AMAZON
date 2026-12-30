/**
 * Il foglio SIMULATORE dell'offerta GLS, nella pagina: si muovono le persone e si vede se bastano e quanto costano. Stesse regole
 * dell'Excel (fogli SIMULATORE e DOMANDA 2027), giorno per giorno; i numeri di partenza vengono dal file. Pure, niente cifre qui.
 */
import type { Cella, Fogli } from "./offerta";

export type GiornoSim = { data: string; /** 1 = lunedì */ giorno: number; mese: number; rotte: [number, number]; chieste: [number, number] };
export type AnnoSim = { fissi: number[]; assenti: number[]; partTime: number[]; mog: number[]; costoFissi: number[]; costoPartTime: number[]; costoMog: number[] };
export type PersoneSim = {
  giorni: GiornoSim[]; /** 2027 e 2028 */ anni: [AnnoSim, AnnoSim];
  motricisti: number; costoAutista: number; costoGiornata: number; /** giornate al mese che un MOG prende comunque */ minimoMog: number;
  oggi: { fissi: number; partTime: number; mog: number } | null;
};
export const FOGLI_PERSONE = ["SIMULATORE", "DOMANDA 2027", "CALCOLI E FONTI"] as const;

const testo = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const num = (x: Cella | undefined): x is number => typeof x === "number" && Number.isFinite(x);
/** Colonne del foglio DOMANDA 2027: si cercano dal titolo, non dalla posizione. */
const COLONNE = { rotte27: "rotte fatte", chieste27: "rotte che servono", rotte28: "rotte fatte 2028", chieste28: "rotte che servono 2028", mese: "mese" } as const;

/** null = nel file manca qualcosa (per esempio i fogli interni sono stati tolti prima di mandarlo): il resto della pagina resta. */
export function leggiPersone(f: Fogli): PersoneSim | null {
  const cerca = (righe: Cella[][], inizio: string) => righe.find((r) => testo(r[0]).startsWith(inizio));
  const dom = f["DOMANDA 2027"] ?? [], piano = f["PIANO 2027"] ?? [], testa = dom.findIndex((r) => testo(r[0]) === "giorno");
  if (testa < 0) return null;
  const col = (nome: string) => dom[testa].findIndex((c) => testo(c) === nome), c = { r27: col(COLONNE.rotte27), g27: col(COLONNE.chieste27), r28: col(COLONNE.rotte28), g28: col(COLONNE.chieste28), mese: col(COLONNE.mese) };
  if (Object.values(c).some((x) => x < 0)) return null;
  const giorni: GiornoSim[] = [];
  for (const r of dom.slice(testa + 1)) {
    if (!num(r[0])) continue;
    const v = [r[1], r[c.mese], r[c.r27], r[c.r28], r[c.g27], r[c.g28]];
    if (!v.every(num)) return null;
    const [giorno, mese, r27, r28, g27, g28] = v as number[];
    giorni.push({ data: new Date(Date.UTC(1899, 11, 30) + Math.round(r[0]) * 864e5).toISOString().slice(0, 10), giorno, mese, rotte: [r27, r28], chieste: [g27, g28] });
  }
  const anno = (quale: RegExp): AnnoSim | null => {
    const da = piano.findIndex((r) => /^\d+ — /.test(testo(r[0])) && quale.test(testo(r[0])));
    if (da < 0) return null;
    const a = piano.findIndex((r, i) => i > da && /^\d+ — /.test(testo(r[0]))), righe = piano.slice(da + 1, a < 0 ? undefined : a);
    const m = (n: string, intero = false) => { const x = (intero ? righe.find((r) => testo(r[0]) === n) : cerca(righe, n))?.slice(1, 13) ?? []; return x.length === 12 && x.every(num) ? (x as number[]) : null; };
    const o = { fissi: m("autisti g1 a libro paga"), assenti: m("assenti, su 100"), partTime: m("part-time 60%, persone"), mog: m("mog, persone nel giorno più pieno"), costoFissi: m("dipendenti: autisti"), costoPartTime: m("part-time 60%", true), costoMog: m("mog", true) };
    return Object.values(o).every(Boolean) ? (o as AnnoSim) : null;
  };
  const a27 = anno(/2027 mese per mese/), a28 = anno(/2028 mese per mese/), calcoli = f["CALCOLI E FONTI"] ?? [];
  const uno = (righe: Cella[][], n: string) => { const x = cerca(righe, n)?.[1]; return num(x) ? x : null; };
  const motricisti = uno(calcoli, "motricisti"), costoAutista = uno(calcoli, "quanto costa un autista al mese"), costoGiornata = uno(piano, "costo di una giornata di part-time"), minimoMog = uno(piano, "mog: giornate pagate al mese");
  if (!giorni.length || !a27 || !a28 || motricisti === null || !costoAutista || !costoGiornata || minimoMog === null) return null;
  const s = f.SIMULATORE ?? [], o = [uno(s, "autisti fissi (con"), uno(s, "part-time: marted"), uno(s, "mog 35%")];
  return { giorni, anni: [a27, a28], motricisti, costoAutista, costoGiornata, minimoMog, oggi: o.every((x) => x !== null) ? { fissi: o[0]!, partTime: o[1]!, mog: o[2]! } : null };
}

export type Gruppo = "fissi" | "partTime" | "mog";
/** Le mosse: in più o in meno per tutto l'anno, e i mesi scritti a mano (teste, non differenze), che vincono. */
export type Mosse = Record<Gruppo, { piu: number; mesi: Record<number, number> }>;
export const NESSUNA_MOSSA: Mosse = { fissi: { piu: 0, mesi: {} }, partTime: { piu: 0, mesi: {} }, mog: { piu: 0, mesi: {} } };
/** Le teste mese per mese (i fissi con i motricisti), dopo le mosse. */
export function teste(p: PersoneSim, anno: 0 | 1, m: Mosse): Record<Gruppo, number[]> {
  const a = p.anni[anno], fai = (base: number[], x: Mosse[Gruppo]) => base.map((b, i) => Math.max(0, x.mesi[i] ?? b + x.piu));
  return { fissi: fai(a.fissi.map((x) => x + p.motricisti), m.fissi), partTime: fai(a.partTime, m.partTime), mog: fai(a.mog, m.mog) };
}

export type GiornoEsito = { data: string; mese: number; fissi: number; partTime: number; mog: number; rotte: number; mogLavora: number; senza: number; fermi: number };
export type MeseEsito = { rotte: number; senza: number; giorniScoperti: number; peggiore: number; fermi: number; costoFissi: number; costoPartTime: number; costoMog: number; costo: number; piano: number };
export type EsitoSim = { teste: Record<Gruppo, number[]>; giorni: GiornoEsito[]; mesi: MeseEsito[]; rotte: number; senza: number; giorniScoperti: number; peggiore: number; costo: number; piano: number };
const somma = (x: number[]) => x.reduce((s, y) => s + y, 0);

export function simula(p: PersoneSim, anno: 0 | 1, m: Mosse): EsitoSim {
  const t = teste(p, anno, m), a = p.anni[anno];
  const giorni = p.giorni.map((g): GiornoEsito => {
    const k = g.mese - 1, rotte = g.rotte[anno], esce = rotte > 0;
    // arrotondato come Excel: 72,5 fa 73 anche quando il conto dà 72,4999…
    const fissi = esce ? Math.round(t.fissi[k] * (1 - a.assenti[k]) + 1e-9) : 0, partTime = esce && g.giorno >= 2 && g.giorno <= 4 ? t.partTime[k] : 0, mog = esce ? t.mog[k] : 0;
    const resta = Math.max(0, rotte - fissi - partTime);
    return { data: g.data, mese: g.mese, fissi, partTime, mog, rotte, mogLavora: Math.min(mog, resta), senza: Math.max(0, resta - mog), fermi: Math.max(0, fissi + partTime - rotte) };
  });
  const mesi = Array.from({ length: 12 }, (_, k): MeseEsito => {
    const gg = giorni.filter((g) => g.mese === k + 1), senza = gg.map((g) => g.senza);
    const costoFissi = a.costoFissi[k] + (t.fissi[k] - a.fissi[k] - p.motricisti) * p.costoAutista, costoPartTime = somma(gg.map((g) => g.partTime)) * p.costoGiornata;
    const costoMog = Math.max(somma(gg.map((g) => g.mogLavora)), t.mog[k] * p.minimoMog) * p.costoGiornata;
    return { rotte: somma(gg.map((g) => g.rotte)), senza: somma(senza), giorniScoperti: senza.filter((x) => x > 0).length, peggiore: Math.max(0, ...senza), fermi: somma(gg.map((g) => g.fermi)) / Math.max(1, gg.filter((g) => g.rotte > 0).length), costoFissi, costoPartTime, costoMog, costo: costoFissi + costoPartTime + costoMog, piano: a.costoFissi[k] + a.costoPartTime[k] + a.costoMog[k] };
  });
  return { teste: t, giorni, mesi, rotte: somma(mesi.map((x) => x.rotte)), senza: somma(mesi.map((x) => x.senza)), giorniScoperti: somma(mesi.map((x) => x.giorniScoperti)), peggiore: Math.max(...mesi.map((x) => x.peggiore)), costo: somma(mesi.map((x) => x.costo)), piano: somma(mesi.map((x) => x.piano)) };
}

/** Quanti MOG servono mese per mese per non lasciare nessuna rotta, con i fissi e i part-time scelti. */
export function mogCheBastano(p: PersoneSim, anno: 0 | 1, m: Mosse): number[] {
  const g = simula(p, anno, m).giorni;
  return Array.from({ length: 12 }, (_, k) => Math.max(0, ...g.filter((x) => x.mese === k + 1).map((x) => x.rotte - x.fissi - x.partTime)));
}

/** Settimana per settimana, il giorno messo peggio: quello con più rotte scoperte, a pari il più pieno. */
export function settimane(giorni: readonly GiornoEsito[]): { lunedi: string; g: GiornoEsito }[] {
  const per = new Map<string, GiornoEsito>();
  for (const g of giorni) {
    const d = new Date(`${g.data}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const l = d.toISOString().slice(0, 10), x = per.get(l);
    if (!x || g.senza > x.senza || (g.senza === x.senza && g.rotte > x.rotte)) per.set(l, g);
  }
  return [...per].sort(([a], [b]) => a.localeCompare(b)).map(([lunedi, g]) => ({ lunedi, g }));
}

// ───────── le prove salvate ─────────
export const GRUPPI_PERSONE: readonly Gruppo[] = ["fissi", "partTime", "mog"];
export const LIMITE_PIU = 150, LIMITE_TESTE = 300;
/** Le mosse arrivate dal browser o dal database, controllate: null se qualcosa non è un numero intero nei limiti. */
export function mosseDa(x: unknown): Mosse | null {
  if (!x || typeof x !== "object") return null;
  const intero = (v: unknown, da: number, a: number): v is number => Number.isInteger(v) && (v as number) >= da && (v as number) <= a, out = {} as Mosse;
  for (const g of GRUPPI_PERSONE) {
    const q = (x as Record<string, unknown>)[g] as { piu?: unknown; mesi?: unknown } | undefined;
    if (!q || typeof q !== "object" || !intero(q.piu, -LIMITE_PIU, LIMITE_PIU) || !q.mesi || typeof q.mesi !== "object" || Array.isArray(q.mesi)) return null;
    const mesi: Record<number, number> = {};
    for (const [k, v] of Object.entries(q.mesi)) { if (!/^(\d|1[01])$/.test(k) || !intero(v, 0, LIMITE_TESTE)) return null; mesi[Number(k)] = v; }
    out[g] = { piu: q.piu, mesi };
  }
  return out;
}
/** Due prove con le stesse mosse. */
export const stesseMosse = (a: Mosse, b: Mosse) => GRUPPI_PERSONE.every((g) => a[g].piu === b[g].piu && Array.from({ length: 12 }, (_, k) => k).every((k) => a[g].mesi[k] === b[g].mesi[k]));

export type EsitoProva = { senza: number; giorniScoperti: number; peggiore: number; costo: number; piano: number };
export const esitoDi = (e: EsitoSim): EsitoProva => ({ senza: e.senza, giorniScoperti: e.giorniScoperti, peggiore: e.peggiore, costo: Math.round(e.costo), piano: Math.round(e.piano) });
export const esitoDa = (x: unknown): EsitoProva | null => { const q = x as EsitoProva | null; return q && typeof q === "object" && [q.senza, q.giorniScoperti, q.peggiore, q.costo, q.piano].every((v) => typeof v === "number" && Number.isFinite(v)) ? q : null; };
/** Con l'offerta di adesso la prova dà un altro risultato? (gli euro si guardano arrotondati) */
export const esitoCambiato = (prima: EsitoProva, adesso: EsitoProva) => prima.senza !== adesso.senza || prima.giorniScoperti !== adesso.giorniScoperti || Math.abs(prima.costo - adesso.costo) > 1 || Math.abs(prima.piano - adesso.piano) > 1;
export type ProvaSalvata = { id: string; nome: string; anno: 0 | 1; mosse: Mosse; esito: EsitoProva | null; salvataIl: string };
export const NOME_PROVA_MAX = 60;
export const nomeProva = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
export function erroreNomeProva(nome: string): string | null { return !nome ? "Dai un nome alla prova." : nome.length > NOME_PROVA_MAX ? `Il nome è troppo lungo: al massimo ${NOME_PROVA_MAX} lettere.` : null; }
export const stessoNomeProva = (a: string, b: string) => nomeProva(a).toLocaleLowerCase("it") === nomeProva(b).toLocaleLowerCase("it");
