import type { GruppoMezzo } from "./controllo";

/**
 * «Zona o persona» (titolare 30/12/2026): qui si torna indietro con i pacchi perché la zona è difficile, o per chi ci va? Regole pure.
 * Da ogni giornata si tolgono la media del giorno e quella del tipo di mezzo; quello che resta si divide tra la zona e la persona,
 * guardando la stessa persona in zone diverse e la stessa zona con persone diverse. È un segnale, mai un giudizio.
 */
export type GiornataZona = { data: string; zona: string; chi: string; gruppo: GruppoMezzo; affidate: number; /** affidate e non consegnate */ non: number };
/** Prudenza: con pochi pacchi l'effetto si avvicina a zero. */
const SMORZA = 300, GIRI = 40;
export const MIN_GIORNATE = 15, MIN_ALTRI = 3, MIN_PUNTI = 0.01, SICURO = 1.64;
/**
 * Una giornata conta solo dove il confronto regge: per la persona, se nella stessa zona gli altri hanno fatto almeno 20 giornate; per la
 * zona, se quella persona ne ha fatte almeno 20 altrove. Senza questa regola il conto accusava a torto l'11% delle persone e il 16% delle
 * zone (dati inventati con una colpa sola, 30/12/2026); così 7,6% e 8,0%. Mescolare a caso non basta a vederlo: non abbassarla.
 */
export const MIN_CONFRONTO = 20;
/** Prima del 24 agosto 2026 nel log la zona manca troppo spesso. */
export const DAL_LOG_ZONE = "2026-08-24";

type Riga = { zona: string; chi: string; a: number; /** non consegnate in più dell'attesa per giorno e mezzo */ x: number };
type Coppia = [number, number];
const piu = (m: Map<string, Coppia>, k: string, x: number, a: number) => { const y = m.get(k); if (y) { y[0] += x; y[1] += a; } else m.set(k, [x, a]); };
/** Serve anche a «Chi mando in quale zona?» (chiInZona.ts): stesso punto di partenza. */
export function senzaGiornoEMezzo(g: readonly GiornataZona[]): Riga[] {
  const mezzo = new Map<string, Coppia>(), giorno = new Map<string, Coppia>(), tot: Coppia = [0, 0];
  for (const r of g) { piu(mezzo, r.gruppo, r.non, r.affidate); tot[0] += r.non; tot[1] += r.affidate; }
  const media = tot[0] / tot[1], righe = g.map((r) => { const m = mezzo.get(r.gruppo)!; return { ...r, x: r.non - (m[0] / m[1] - media) * r.affidate }; });
  for (const r of righe) piu(giorno, r.data, r.x, r.affidate);
  return righe.map((r) => { const d = giorno.get(r.data)!; return { zona: r.zona, chi: r.chi, a: r.affidate, x: r.x - (d[0] / d[1]) * r.affidate }; });
}
/** I due effetti insieme, un po' per volta. Si centrano a ogni passo, altrimenti la media scivola da uno all'altro. */
function effetti(righe: readonly Riga[]) {
  let zona = new Map<string, number>(), chi = new Map<string, number>();
  const passo = (k: "zona" | "chi", altro: ReadonlyMap<string, number>, ko: "zona" | "chi") => {
    const m = new Map<string, Coppia>();
    for (const r of righe) piu(m, r[k], r.x - (altro.get(r[ko]) ?? 0) * r.a, r.a);
    const e = [...m].map(([c, [x, a]]) => [c, x / (a + SMORZA), a] as const), centro = e.reduce((s, [, y, a]) => s + y * a, 0) / e.reduce((s, [, , a]) => s + a, 0);
    return new Map(e.map(([c, y]) => [c, y - centro]));
  };
  for (let i = 0; i < GIRI; i++) { zona = passo("zona", chi, "chi"); chi = passo("chi", zona, "zona"); }
  return { zona, chi };
}

export type Esito = "sopra" | "normale" | "nonSiSa";
export type Voce = { chiave: string; esito: Esito; /** giornate che entrano nel confronto */ giornate: number; /** persone diverse per una zona, zone diverse per una persona */ altri: number; affidate: number; /** pacchi non consegnati in più di quelli attesi (meno = va meglio) */ inPiu: number; /** inPiu ÷ affidate; null = niente da confrontare */ quota: number | null };
export type ZonaPersona = { giornate: number; non: number; zone: Voce[]; persone: Voce[] };

export function zonaPersona(g0: readonly GiornataZona[]): ZonaPersona {
  const g = g0.filter((x) => x.affidate > 0);
  if (!g.length) return { giornate: 0, non: 0, zone: [], persone: [] };
  const righe = senzaGiornoEMezzo(g), e = effetti(righe), quante = { zona: new Map<string, number>(), chi: new Map<string, number>(), coppia: new Map<string, number>() }, su = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1), coppia = (r: Riga) => `${r.zona}|${r.chi}`;
  for (const r of righe) { su(quante.zona, r.zona); su(quante.chi, r.chi); su(quante.coppia, coppia(r)); }
  const giudica = (k: "zona" | "chi"): Voce[] => {
    const ko = k === "zona" ? "chi" as const : "zona" as const, per = new Map<string, { x: number; a: number; altro: string }[]>();
    for (const r of righe) {
      if (!per.has(r[k])) per.set(r[k], []);
      if (quante[ko].get(r[ko])! - quante.coppia.get(coppia(r))! >= MIN_CONFRONTO) per.get(r[k])!.push({ x: r.x - (e[ko].get(r[ko]) ?? 0) * r.a, a: r.a, altro: r[ko] });
    }
    return [...per].map(([chiave, v]): Voce => {
      const n = v.length, affidate = v.reduce((s, y) => s + y.a, 0), inPiu = v.reduce((s, y) => s + y.x, 0), quota = affidate ? inPiu / affidate : null, altri = new Set(v.map((y) => y.altro)).size, base = { chiave, giornate: n, altri, affidate, inPiu, quota };
      if (quota === null || n < MIN_GIORNATE || altri < MIN_ALTRI) return { ...base, esito: "nonSiSa" };
      const balla = Math.sqrt((n / (n - 1)) * v.reduce((s, y) => s + (y.x - quota * y.a) ** 2, 0)) / affidate;
      return { ...base, esito: quota >= MIN_PUNTI && quota > SICURO * balla ? "sopra" : "normale" };
    }).sort((a, b) => (b.quota ?? -1) - (a.quota ?? -1) || a.chiave.localeCompare(b.chiave));
  };
  return { giornate: g.length, non: g.reduce((s, x) => s + x.non, 0), zone: giudica("zona"), persone: giudica("chi") };
}
export const sopra = (v: readonly Voce[]) => v.filter((x) => x.esito === "sopra");
export const giudicate = (v: readonly Voce[]) => v.filter((x) => x.esito !== "nonSiSa");
