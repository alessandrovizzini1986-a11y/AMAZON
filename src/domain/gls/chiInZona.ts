import type { GruppoMezzo } from "./controllo";
import { senzaGiornoEMezzo, type GiornataZona } from "./zonaPersona";

/**
 * «Chi mando in quale zona?» (titolare 30/12/2026; prompt e misure in docs/gls/PROMPT_chi_in_quale_zona.md). Regole pure.
 * Per ogni autista e zona: quanti pacchi ci si aspetta che riporti, a parità di giorno e di mezzo. Serve a organizzare i giri.
 */
/** Dal 22 giugno 2026 il log scrive la zona, prima solo in alcuni giorni; dal 24 agosto sempre. */
export const DAL_PRIMA_ZONA = "2026-06-22";
/** Giornate nella stessa zona. Sotto 5 il risultato è un caso: metà delle giornate non dice niente dell'altra metà. Da 15 non si distingue da chi ci va da sempre. */
export const MIN_SA = 5, MIN_CONOSCE = 15;
export type Livello = "conosce" | "sa" | "provato" | "mai";
export const livello = (giornate: number): Livello => (giornate >= MIN_CONOSCE ? "conosce" : giornate >= MIN_SA ? "sa" : giornate > 0 ? "provato" : "mai");
export const NOME_LIVELLO: Record<Livello, string> = { conosce: "La conosce bene", sa: "Ci sa andare", provato: "Provato poche volte", mai: "Mai stato" };
/** Quota di pacchi riportati in più da chi conosce poco la zona, tolte zona e persona (misurata da ottobre a dicembre 2026). */
export const INESPERIENZA: Record<Livello, number> = { mai: 0.08, provato: 0.06, sa: 0.036, conosce: 0 };
/** Prudenza: con pochi pacchi, o poche giornate insieme, l'effetto si avvicina a zero. */
const SMORZA = 300, SMORZA_COPPIA = 3, GIRI = 40, GIORNI_ROTTI = 28;

export type Coppia = { chi: string; zona: string; giornate: number; affidate: number; ultima: string; /** quanto questa persona va diversa proprio qui */ qui: number };
export type Abilita = { media: number; zone: Map<string, number>; persone: Map<string, number>; coppie: Map<string, Coppia>; /** i tipi di mezzo guidati, e quante volte */ mezzi: Map<string, Map<GruppoMezzo, number>>; giornate: number };
const chiave = (chi: string, zona: string) => `${chi}|${zona}`;
const piuGiorni = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** `inizio` = il giorno da cui il log scrive sempre la zona: chi ci va spesso già nelle prime quattro settimane la zona la conosceva da prima. */
export function abilita(g0: readonly GiornataZona[], inizio: string): Abilita {
  const g = g0.filter((x) => x.affidate > 0).sort((a, b) => a.data.localeCompare(b.data)), nota = piuGiorni(inizio, GIORNI_ROTTI);
  const vuota: Abilita = { media: 0, zone: new Map(), persone: new Map(), coppie: new Map(), mezzi: new Map(), giornate: 0 };
  if (!g.length) return vuota;
  const coppie = new Map<string, Coppia>(), giaLi = new Map<string, Set<string>>(), mezzi: Abilita["mezzi"] = new Map(), visti = new Set<string>();
  for (const x of g) if (x.data < nota) giaLi.set(chiave(x.chi, x.zona), (giaLi.get(chiave(x.chi, x.zona)) ?? new Set<string>()).add(x.data));
  // quello che resta tolti giorno e mezzo, e tolta la poca esperienza che aveva quel giorno
  const righe = senzaGiornoEMezzo(g).map((r, i) => {
    const { data, gruppo } = g[i], k = chiave(r.chi, r.zona), c = coppie.get(k) ?? { chi: r.chi, zona: r.zona, giornate: 0, affidate: 0, ultima: data, qui: 0 };
    const poca = (giaLi.get(k)?.size ?? 0) >= MIN_SA ? 0 : INESPERIENZA[livello(c.giornate)];
    if (!visti.has(`${k}|${data}`)) { c.giornate++; visti.add(`${k}|${data}`); }
    c.affidate += r.a; c.ultima = data; coppie.set(k, c);
    const m = mezzi.get(r.chi) ?? new Map<GruppoMezzo, number>(); m.set(gruppo, (m.get(gruppo) ?? 0) + 1); mezzi.set(r.chi, m);
    return { chi: r.chi, zona: r.zona, k, a: r.a, x: r.x - poca * r.a };
  });
  let zone = new Map<string, number>(), persone = new Map<string, number>();
  const passo = (di: "zona" | "chi", altro: ReadonlyMap<string, number>, ko: "zona" | "chi") => {
    const m = new Map<string, [number, number]>();
    for (const r of righe) { const y = m.get(r[di]) ?? [0, 0]; y[0] += r.x - (altro.get(r[ko]) ?? 0) * r.a; y[1] += r.a; m.set(r[di], y); }
    const e = [...m].map(([c, [x, a]]) => [c, x / (a + SMORZA), a] as const), centro = e.reduce((s, [, y, a]) => s + y * a, 0) / e.reduce((s, [, , a]) => s + a, 0);
    return new Map(e.map(([c, y]) => [c, y - centro]));
  };
  for (let i = 0; i < GIRI; i++) { zone = passo("zona", persone, "chi"); persone = passo("chi", zone, "zona"); }
  for (const r of righe) coppie.get(r.k)!.qui += r.x - ((zone.get(r.zona) ?? 0) + (persone.get(r.chi) ?? 0)) * r.a;
  for (const c of coppie.values()) c.qui = (c.qui / c.affidate) * (c.giornate / (c.giornate + SMORZA_COPPIA));
  return { media: g.reduce((s, x) => s + x.non, 0) / g.reduce((s, x) => s + x.affidate, 0), zone, persone, coppie, mezzi, giornate: g.length };
}

export const giornateIn = (a: Abilita, chi: string, zona: string) => a.coppie.get(chiave(chi, zona))?.giornate ?? 0;
/** Pacchi che ci si aspetta riporti indietro, su 1 affidato. */
export function attesa(a: Abilita, chi: string, zona: string): number {
  const c = a.coppie.get(chiave(chi, zona)), x = a.media + (a.zone.get(zona) ?? 0) + (a.persone.get(chi) ?? 0) + (c?.qui ?? 0) + INESPERIENZA[livello(c?.giornate ?? 0)];
  return Math.min(1, Math.max(0, x));
}

export type ZonaDaCoprire = { codice: string; /** pacchi di un giro, in media */ pacchi: number; gruppo: GruppoMezzo | null; titolare: string | null; /** scritto a mano da una persona */ deciso: boolean };
/** Un cassonato, una sponda o una motrice li si propone solo a chi li ha già guidati; un furgone a tutti. */
export const puoGuidare = (a: Abilita, chi: string, gruppo: GruppoMezzo | null) => gruppo === null || gruppo === "VAN" || gruppo === "NON ABBINATO" || (a.mezzi.get(chi)?.get(gruppo) ?? 0) > 0;

export type Candidato = { chi: string; livello: Livello; giornate: number; ultima: string | null; /** pacchi consegnati attesi ogni 100; null = ci è stato troppo poco per dirlo */ su100: number | null };
const candidato = (a: Abilita, chi: string, zona: string): Candidato => { const c = a.coppie.get(chiave(chi, zona)), n = c?.giornate ?? 0; return { chi, livello: livello(n), giornate: n, ultima: c?.ultima ?? null, su100: n >= MIN_SA ? Math.min(99, (1 - attesa(a, chi, zona)) * 100) : null }; };
/** Chi sa andare in una zona: prima il titolare, poi dal migliore; chi l'ha provata poche volte sta a parte, dal più pratico. */
export function chiSaAndare(a: Abilita, z: ZonaDaCoprire, attivi: readonly string[]): { sanno: Candidato[]; provati: Candidato[] } {
  const tutti = attivi.map((chi) => candidato(a, chi, z.codice)).filter((c) => c.giornate > 0);
  return {
    sanno: tutti.filter((c) => c.su100 !== null).sort((x, y) => Number(y.chi === z.titolare) - Number(x.chi === z.titolare) || y.su100! - x.su100! || y.giornate - x.giornate || x.chi.localeCompare(y.chi)),
    provati: tutti.filter((c) => c.su100 === null).sort((x, y) => y.giornate - x.giornate || x.chi.localeCompare(y.chi)),
  };
}

/** Un altro va meglio del titolare: solo con almeno 10 giornate e 3 pacchi in più consegnati ogni 100. È una cosa da guardare, non un ordine. */
export const MIN_CAMBIO = 10, PUNTI_CAMBIO = 3;
export const cambioDaGuardare = (sanno: readonly Candidato[], z: ZonaDaCoprire): Candidato | null => (z.titolare && !z.deciso && sanno[0]?.chi === z.titolare ? sanno.slice(1).find((c) => c.giornate >= MIN_CAMBIO && c.su100! - sanno[0].su100! >= PUNTI_CAMBIO) ?? null : null);

/** In forma di elenchi, per la copia tenuta in memoria e per il browser. */
export type AbilitaElenchi = { media: number; giornate: number; zone: [string, number][]; persone: [string, number][]; coppie: Coppia[]; mezzi: [string, [GruppoMezzo, number][]][] };
export const inElenchi = (a: Abilita): AbilitaElenchi => ({ media: a.media, giornate: a.giornate, zone: [...a.zone], persone: [...a.persone], coppie: [...a.coppie.values()], mezzi: [...a.mezzi].map(([k, m]) => [k, [...m]]) });
export const daElenchi = (e: AbilitaElenchi): Abilita => ({ media: e.media, giornate: e.giornate, zone: new Map(e.zone), persone: new Map(e.persone), coppie: new Map(e.coppie.map((c) => [chiave(c.chi, c.zona), c])), mezzi: new Map(e.mezzi.map(([k, m]) => [k, new Map(m)])) });

export type RigaPiano = { zona: string; chi: string | null; /** resta dov'è di solito */ solito: boolean; livello: Livello | null; giornate: number; su100: number | null };
export type Piano = { righe: RigaPiano[]; liberi: string[] };
/** Un titolare lascia la sua zona solo se spostarlo vale almeno 5 pacchi ogni 100; mai se il titolare l'ha scritto una persona. */
const RESTA = 0.05, MAI = 1e6;
/** Chi ci è stato meno di 5 volte si propone solo se non c'è un modo ragionevole di mandare qualcuno che la zona la sa. */
const NON_SA = 0.1;
export function piano(a: Abilita, zone: readonly ZonaDaCoprire[], presenti: readonly string[]): Piano {
  if (!zone.length || !presenti.length) return { righe: zone.map((z) => ({ zona: z.codice, chi: null, solito: false, livello: null, giornate: 0, su100: null })), liberi: [...presenti] };
  // una colonna vuota per zona: chi non può andarci non si manda, la zona resta scoperta
  const uno = (z: ZonaDaCoprire, chi: string) => {
    if (z.titolare === chi) return z.deciso ? -MAI : (attesa(a, chi, z.codice) - RESTA) * z.pacchi;
    return puoGuidare(a, chi, z.gruppo) ? (attesa(a, chi, z.codice) + (giornateIn(a, chi, z.codice) < MIN_SA ? NON_SA : 0)) * z.pacchi : MAI;
  };
  const costo = zone.map((z) => [...presenti.map((chi) => uno(z, chi)), ...zone.map(() => MAI / 2)]);
  const scelta = assegna(costo), presi = new Set<string>();
  const righe = zone.map((z, i): RigaPiano => { const chi = presenti[scelta[i]] ?? null; if (!chi) return { zona: z.codice, chi: null, solito: false, livello: null, giornate: 0, su100: null }; presi.add(chi); const c = candidato(a, chi, z.codice); return { zona: z.codice, chi, solito: z.titolare === chi, livello: c.livello, giornate: c.giornate, su100: c.su100 }; });
  return { righe, liberi: presenti.filter((p) => !presi.has(p)) };
}
/** A ogni riga una colonna diversa, con la somma più bassa (metodo ungherese; le colonne sono almeno quante le righe). */
export function assegna(costo: readonly (readonly number[])[]): number[] {
  const n = costo.length, m = costo[0]?.length ?? 0, u = new Array<number>(n + 1).fill(0), v = new Array<number>(m + 1).fill(0), p = new Array<number>(m + 1).fill(0), da = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const min = new Array<number>(m + 1).fill(Infinity), visto = new Array<boolean>(m + 1).fill(false);
    do {
      visto[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!visto[j]) { const c = costo[i0 - 1][j - 1] - u[i0] - v[j]; if (c < min[j]) { min[j] = c; da[j] = j0; } if (min[j] < d) { d = min[j]; j1 = j; } }
      for (let j = 0; j <= m; j++) if (visto[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = da[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}
