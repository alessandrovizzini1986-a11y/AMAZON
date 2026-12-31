import type { RigaZona } from "@/lib/gls/zone";
import { MIN_PUNTO, PER_GIORNO, type Clienti, type DentroZona, type EsagonoLetto, type Punto, type Ritorni, type Somme, type ZonaDisegnata } from "@/domain/gls/mappaZone";
import { NOME_GRUPPO } from "@/domain/gls/controllo";
import { hhmm } from "@/domain/gls/giornataTipo";
import { quota } from "@/domain/gls/autistiKpi";
import { MIN_GIORNATE_RUOLO, indirizzoZona, zonaScritta } from "@/domain/gls/zone";
import { num, pct } from "../cruscotto/sintesi";

/** Il colore dei consegnati è contro la media di tutte le zone, non un giudizio di GLS. */
export const PUNTI_RESA = 1;
export const COLORE_RESA = {
  sopra: { tinta: "#2e9e5b", nome: "sopra la media di almeno un punto" }, media: { tinta: "#e0b13a", nome: "vicino alla media" },
  sotto: { tinta: "#d64545", nome: "sotto la media di almeno un punto" }, manca: { tinta: "#98a2b3", nome: "troppi pochi giorni per dirlo" },
} as const;
export type ZonaInMappa = { codice: string; titolo: string; anelli: Punto[][]; centro: Punto; tinta: string; colore: keyof typeof COLORE_RESA; /** null = non si legge adesso */ riserve: Riserve | null; righe: [string, string][]; href: string; /** null = giorni registrati prima dei conteggi */ dentro: Somme[] | null; giorniMappa: number };
/** Quante persone ci sanno andare, titolare compreso: la stessa regola di «Chi mando in quale zona?». */
export const COLORE_RISERVE = {
  nessuno: { tinta: "#d64545", nome: "nessuno ci sa andare" }, una: { tinta: "#f47230", nome: "ci sa andare una persona sola" }, piu: { tinta: "#2e9e5b", nome: "ci sanno andare in due o più" }, ferma: { tinta: "#98a2b3", nome: "non esce quasi tutti i giorni" },
} as const;
export type Riserve = keyof typeof COLORE_RISERVE;
export const riserveDi = (abituale: boolean, sanno: number): Riserve => (!abituale ? "ferma" : sanno === 0 ? "nessuno" : sanno === 1 ? "una" : "piu");

export function coloreResa(resa: number | null, media: number | null, giorni: number): keyof typeof COLORE_RESA {
  if (resa === null || media === null || giorni < MIN_GIORNATE_RUOLO) return "manca";
  const d = (resa - media) * 100;
  return d >= PUNTI_RESA ? "sopra" : d <= -PUNTI_RESA ? "sotto" : "media";
}
/** Quello che si legge toccando una zona: gli stessi numeri della tabella sotto, nessun conto nuovo. */
export function zoneInMappa(disegno: readonly ZonaDisegnata[], zone: readonly RigaZona[], nome: (chi: string) => string, sett: number, dentro: ReadonlyMap<string, Somme[]> = new Map(), sanno: ReadonlyMap<string, { abituale: boolean; quanti: number }> | null = null): ZonaInMappa[] {
  const per = new Map(zone.map((z) => [z.codice, z])), aff = zone.reduce((s, z) => s + z.volumi.affidate, 0), media = quota(zone.reduce((s, z) => s + z.volumi.consegnate, 0), aff);
  return disegno.flatMap((m, i) => {
    const z = per.get(m.codice);
    if (!z) return [];
    const v = z.volumi, resa = quota(v.consegnate, v.affidate), q = z.presenze.find((p) => p.chi === z.titolare?.chi), r = sanno?.get(m.codice);
    return [{
      codice: m.codice, titolo: zonaScritta(m.codice, z.nome), anelli: m.anelli, centro: m.centro, tinta: `hsl(${Math.round(i * 137.5) % 360} 62% ${40 + (i % 3) * 8}%)`, colore: coloreResa(resa, media, z.giorni), riserve: r ? riserveDi(r.abituale, r.quanti) : null, dentro: dentro.get(m.codice) ?? null, giorniMappa: m.giorni, href: `${indirizzoZona(m.codice)}?sett=${sett}`,
      righe: [
        ["Titolare", z.titolare ? nome(z.titolare.chi) : z.giorni < MIN_GIORNATE_RUOLO ? "—" : "Nessuno"], ["Ci va", q ? `${q.giorni} giorni su ${z.giorni}` : "—"], ["Sostituto", z.sostituto ? nome(z.sostituto) : "—"], ["Ci sanno andare", r ? num(r.quanti) : "—"],
        ["Pacchi per giro", num(quota(v.affidate, v.rotte))], ["Consegnati", pct(resa)], ["Ritiri fatti", v.ritiri ? `${num(v.ritiriFatti)} su ${num(v.ritiri)}` : "—"], ["Mezzo", z.gruppo ? NOME_GRUPPO[z.gruppo] : "—"], ["Parte e rientra", `${hhmm(z.parte)} · ${hhmm(z.rientra)}`],
      ] as [string, string][],
    }];
  });
}

// ───────────────────────── dentro una zona: tre cose da guardare ─────────────────────────

export const VISTE = { quante: "Quante consegne", ritorni: "Dove si torna indietro", clienti: "Privati o aziende" } as const;
export type Vista = keyof typeof VISTE;
const POCHI = "#e4e7ec";
const QUANTE = [{ tinta: "#cfe3fa", nome: "ogni tanto" }, { tinta: "#8fbdf0", nome: "circa una al giorno" }, { tinta: "#257de0", nome: `da 2 a ${PER_GIORNO[2]} al giorno` }, { tinta: "#0f4c94", nome: `più di ${PER_GIORNO[2]} al giorno` }] as const;
const RITORNI: Record<Ritorni, { tinta: string; nome: string }> = { spesso: { tinta: "#d64545", nome: "si torna indietro spesso" }, normali: { tinta: "#a9bdd6", nome: "come nel resto della zona" }, pochi: { tinta: POCHI, nome: "troppo poche consegne per dirlo" } };
const CLIENTI: Record<Clienti, { tinta: string; nome: string }> = { privati: { tinta: "#f47230", nome: "soprattutto privati" }, misti: { tinta: "#9b8bb4", nome: "un po' e un po'" }, aziende: { tinta: "#257de0", nome: "soprattutto aziende" }, pochi: { tinta: POCHI, nome: "troppo poche consegne per dirlo" } };
const voceDi = (x: EsagonoLetto, v: Vista) => (v === "quante" ? QUANTE[x.quanti] : v === "ritorni" ? RITORNI[x.ritorni] : CLIENTI[x.clienti]);
export const legendaVista = (d: DentroZona, v: Vista) => (v === "quante" ? [...QUANTE] : v === "ritorni" ? Object.values(RITORNI) : Object.values(CLIENTI)).filter((c) => d.esagoni.some((x) => voceDi(x, v) === c));
/** I numeri di un punto. Con poche consegne non si dicono: in campagna potrebbe essere una casa sola. */
export function testoPunto(x: EsagonoLetto): string {
  if (x.consegne < MIN_PUNTO) return "In questo punto ci sono state poche consegne: non c'è molto da dire.";
  return `In questo punto ${x.alGiorno < 1 ? "meno di una consegna" : x.alGiorno < 1.5 ? "circa una consegna" : `${num(x.alGiorno)} consegne`} al giorno, ${num(x.privati)} su ${num(x.consegne)} a privati. ${x.esiti < MIN_PUNTO ? "Quante sono tornate indietro non lo so." : `Tornate indietro: ${num(x.tornate)} su ${num(x.esiti)}.`}`;
}
export const puntiVista = (d: DentroZona, v: Vista) => d.esagoni.map((x) => ({ c: x.c, tinta: voceDi(x, v).tinta, testo: testoPunto(x), conta: x.quanti > 1 }));
const su100 = (x: number) => num(x * 100);
export function fraseVista(d: DentroZona, v: Vista, tutte: number | null): string {
  if (v === "quante") return `Metà delle consegne sta in ${d.meta === 1 ? "un punto solo" : `${d.meta} punti`} su ${d.esagoni.length}.`;
  if (v === "clienti") return `${su100(d.privati ?? 0)} consegne su 100 sono a privati${tutte === null ? "" : `, contro ${su100(tutte)} in tutte le zone`}.`;
  if (d.tornano === null || d.esagoni.every((x) => x.ritorni === "pochi")) return "Non lo so ancora: ho visto troppo poche consegne con l'esito.";
  const { posti, consegne, tornate } = d.spesso;
  return posti ? `Più che altrove in ${posti === 1 ? "un posto" : `${posti} posti`}: lì ci sono ${su100(consegne)} consegne su 100, ma ${su100(tornate)} ritorni su 100.` : "Un po' ovunque: nessun posto spicca.";
}
/** Quota di consegne a privati in tutte le zone insieme. */
export function quotaPrivati(dentro: ReadonlyMap<string, readonly Somme[]>): number | null { let p = 0, n = 0; for (const l of dentro.values()) for (const x of l) { n += x[2]; p += x[3]; } return n ? p / n : null; }
/** La zona e quelle che le stanno intorno: nella sua scheda non servono le altre. */
export function conVicine(zone: readonly ZonaInMappa[], codice: string): ZonaInMappa[] {
  const z = zone.find((x) => x.codice === codice);
  if (!z) return [];
  const giro = (x: ZonaInMappa) => { const p = x.anelli.flat(); return [Math.min(...p.map((y) => y[0])), Math.max(...p.map((y) => y[0])), Math.min(...p.map((y) => y[1])), Math.max(...p.map((y) => y[1]))]; }, [a, b, c, d] = giro(z), m = 0.01;
  return zone.filter((x) => { const [e, f, g, h] = giro(x); return e < b + m && f > a - m && g < d + m && h > c - m; }).map((x) => (x === z ? x : { ...x, dentro: null, righe: [] }));
}
/** I colori di quanto si conosce una zona, dal blu pieno al grigio. */
export const COLORE_GIORNATE = { conosce: { tinta: "#0f4c94", nome: "la conosce bene" }, sa: { tinta: "#257de0", nome: "ci sa andare" }, provato: { tinta: "#8fbdf0", nome: "provata poche volte" }, mai: { tinta: "#98a2b3", nome: "mai" } } as const;
