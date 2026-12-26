import { MESI_NOMI } from "@/lib/mesi";
import type { InfoDato } from "@/domain/statoDato";
import { stimaDetta, type MeseConto } from "@/domain/panoramica";
import type { PuntoMese } from "@/components/panoramica/Grafici";
import { nomeVoce, percorsoMenu, scrittaSopra } from "@/components/navModel";

/** Formati e piccole regole comuni alle quattro panoramiche. */
export const num = (x: number | null | undefined, d = 0) => (x === null || x === undefined || !Number.isFinite(x) ? null : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions));
export const eur = (x: number | null | undefined, d = 0) => { const n = num(x, d); return n === null ? null : `${n} €`; };
export const pct = (x: number | null | undefined) => { const n = num(x, 1); return n === null ? null : `${n}%`; };
export const meseNome = (m: string | null | undefined) => (m ? MESI_NOMI[Number(m.slice(5, 7)) - 1].toLowerCase() : "");
/** «a ottobre», «ad aprile». */
export const aMeseNome = (m: string) => { const n = meseNome(m); return `${/^a/.test(n) ? "ad" : "a"} ${n}`; };
export const meseCorto = (m: string) => MESI_NOMI[Number(m.slice(5, 7)) - 1].slice(0, 3).toLowerCase();
export const ggmm = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");
export const ora = (isoString: string) => new Date(isoString).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

/** La scritta sopra il titolo: gruppo e voce del menu, e la scheda in cui si è. */
export const sopra = (href: string, scheda?: string) => scrittaSopra(href, scheda) ?? "";
/** «Da dove arriva» delle panoramiche: il nome della pagina è quello del menu, così non resta scritto quello di prima. */
export const DA = {
  conto: `Il conto economico del sito (${percorsoMenu("/conto-economico")})`,
  rotte: `La pagina «${nomeVoce("/portale-amazon")}»`,
  giudizio: `La pagina «${nomeVoce("/qualita-amazon")}»`,
  persone: `La pagina «${nomeVoce("/personale-fabbisogno")}»`,
  registro: `«Cosa c'è e cosa manca» (${percorsoMenu("/caricamenti")})`,
  carburante: `Il confronto tra rimborso di Amazon e spesa Q8 (${percorsoMenu("/fatture-amazon/carburante")})`,
};

/** Un mese del Conto economico come punto di un grafico: pieno o no, con la nota che lo spiega. */
export function puntoMese(m: Pick<MeseConto, "mese" | "stato" | "ricaviFinoAl" | "ricavi"> & { stime?: string[]; mancanti?: string[] }): PuntoMese {
  const pieno = m.ricavi !== null && (m.stato === "definitivo" || m.stato === "stima");
  const elenco = (x?: string[]) => (x && x.length ? `: ${x.slice(0, 3).join(", ")}${x.length > 3 ? "…" : ""}` : "");
  const nota = m.stato === "parziale" ? `Mese non finito${m.ricaviFinoAl ? `: ricavi fatturati fino al ${ggmm(m.ricaviFinoAl)}` : ""}. I costi non si disegnano.`
    : m.stato === "mancante" ? `Manca qualcosa${elenco(m.mancanti)}${m.ricaviFinoAl ? `; ricavi fino al ${ggmm(m.ricaviFinoAl)}` : ""}. Il margine è provvisorio.` : m.stato === "stima" ? `Ci sono stime${elenco(m.stime?.map(stimaDetta))}.` : undefined;
  return { chiave: m.mese, etichetta: meseCorto(m.mese), nome: `${MESI_NOMI[Number(m.mese.slice(5, 7)) - 1]} ${m.mese.slice(0, 4)}`, pieno, nota };
}

/** Il badge di un numero preso da un mese del Conto economico. */
export const infoMese = (m: Pick<MeseConto, "mese" | "stato" | "ricaviFinoAl"> & { stime?: string[]; mancanti?: string[] }, fonte = "Conto economico"): InfoDato => ({
  stato: m.stato, periodo: m.stato === "parziale" && m.ricaviFinoAl ? `01–${ggmm(m.ricaviFinoAl)}` : meseNome(m.mese), fonte,
  nota: m.stato === "stima" && m.stime?.length ? `Stimati: ${m.stime.map(stimaDetta).join(", ")}` : m.stato === "mancante" && m.mancanti?.length ? `Manca: ${m.mancanti.join(", ")}` : undefined,
});
/** Sotto un numero stimato: quali voci sono stime (al più tre, poi «e altre»). */
export const rigaStime = (m: { stato: string; stime?: string[] } | null | undefined) => (m && m.stato === "stima" && m.stime?.length ? `Stimati: ${m.stime.slice(0, 3).map(stimaDetta).join(", ")}${m.stime.length > 3 ? ` e altre ${m.stime.length - 3}` : ""}.` : null);

/** Il margine di un mese come si scrive: pieno = importo e percentuale; non pieno = «≈ importo», provvisorio, senza percentuale. */
export function margineScritto(m: Pick<MeseConto, "margine" | "marginePct" | "stato" | "ricavi">): string | null {
  if (m.margine === null) return null;
  const pieno = m.ricavi !== null && (m.stato === "definitivo" || m.stato === "stima");
  return pieno ? `${eur(m.margine)}${m.marginePct !== null ? ` (${pct(m.marginePct)})` : ""}` : `≈ ${eur(m.margine)}, provvisorio`;
}

/**
 * Le rotte della settimana contro quelle previste, per il numero grande. Finché manca una station la percentuale non si mostra: con cinque
 * rotte di una station su sette si leggeva «−87,2%».
 */
export function rotteFatteContro(r: { rotte: number; forecast: number | null; pct: number | null; perDs: unknown[] } | null, station: number): { tutte: boolean; valore: string | null; sotto: string } {
  if (!r) return { tutte: false, valore: null, sotto: "Arrivano con il giro del portale." };
  const tutte = r.perDs.length >= station, fatte = num(r.rotte) ?? "—", previste = num(r.forecast);
  if (!tutte) return { tutte, valore: null, sotto: `Per ora ${fatte}${previste ? ` su ${previste} previste` : ""}, in ${r.perDs.length} station su ${station}` };
  return { tutte, valore: r.pct === null ? null : `${r.pct > 0 ? "+" : ""}${pct(r.pct)}`, sotto: previste && r.pct !== null ? `${fatte} fatte, ${previste} previste negli stessi giorni, tutti i tipi insieme` : `${fatte} fatte. Mancano le rotte previste di quei giorni` };
}
