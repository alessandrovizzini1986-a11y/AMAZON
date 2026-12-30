import type { RigaZona } from "@/lib/gls/zone";
import type { ZonaDisegnata } from "@/domain/gls/mappaZone";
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
export type ZonaInMappa = { codice: string; titolo: string; anelli: [number, number][][]; centro: [number, number]; tinta: string; colore: keyof typeof COLORE_RESA; righe: [string, string][]; href: string };

export function coloreResa(resa: number | null, media: number | null, giorni: number): keyof typeof COLORE_RESA {
  if (resa === null || media === null || giorni < MIN_GIORNATE_RUOLO) return "manca";
  const d = (resa - media) * 100;
  return d >= PUNTI_RESA ? "sopra" : d <= -PUNTI_RESA ? "sotto" : "media";
}
/** Quello che si legge toccando una zona: gli stessi numeri della tabella sotto, nessun conto nuovo. */
export function zoneInMappa(disegno: readonly ZonaDisegnata[], zone: readonly RigaZona[], nome: (chi: string) => string, sett: number): ZonaInMappa[] {
  const per = new Map(zone.map((z) => [z.codice, z])), aff = zone.reduce((s, z) => s + z.volumi.affidate, 0), media = quota(zone.reduce((s, z) => s + z.volumi.consegnate, 0), aff);
  return disegno.flatMap((m, i) => {
    const z = per.get(m.codice);
    if (!z) return [];
    const v = z.volumi, resa = quota(v.consegnate, v.affidate), q = z.presenze.find((p) => p.chi === z.titolare?.chi);
    return [{
      codice: m.codice, titolo: zonaScritta(m.codice, z.nome), anelli: m.anelli, centro: m.centro, tinta: `hsl(${Math.round(i * 137.5) % 360} 62% ${40 + (i % 3) * 8}%)`, colore: coloreResa(resa, media, z.giorni), href: `${indirizzoZona(m.codice)}?sett=${sett}`,
      righe: [
        ["Titolare", z.titolare ? nome(z.titolare.chi) : z.giorni < MIN_GIORNATE_RUOLO ? "—" : "Nessuno"], ["Ci va", q ? `${q.giorni} giorni su ${z.giorni}` : "—"], ["Sostituto", z.sostituto ? nome(z.sostituto) : "—"], ["Autisti diversi", num(z.presenze.length)],
        ["Pacchi per giro", num(quota(v.affidate, v.rotte))], ["Consegnati", pct(resa)], ["Ritiri fatti", v.ritiri ? `${num(v.ritiriFatti)} su ${num(v.ritiri)}` : "—"], ["Mezzo", z.gruppo ? NOME_GRUPPO[z.gruppo] : "—"], ["Parte e rientra", `${hhmm(z.parte)} · ${hhmm(z.rientra)}`],
      ] as [string, string][],
    }];
  });
}
