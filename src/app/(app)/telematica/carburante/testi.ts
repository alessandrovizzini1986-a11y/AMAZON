/** Costanti e piccoli formati della pagina "Carburante: Q8 e telematica" (server e browser). */
import { ETICHETTA_STATO, type Stato } from "@/domain/carburante/riconciliazione";
import type { DatiRiconciliazione, RigaPagina } from "@/lib/carburante/riconciliazione";
import { indiceScope, righeIniziali, type GruppoNascosto, type IndiceScope } from "@/lib/carburante/filtro";
import { bloccato, GRUPPI } from "@/components/navModel";

/** riga come arriva al browser: senza i rifornimenti grezzi e, dei pagamenti Q8, solo la carta (quanti sono lo dice la lunghezza): pagina più leggera */
export type RigaVista = Omit<RigaPagina, "eventi" | "q8"> & { q8: { identificativo: string | null }[] };
export type DatiVista = Omit<DatiRiconciliazione, "righe"> & {
  /** solo le righe da guardare, più i gruppi nascosti già accesi nell'indirizzo; gli altri si caricano al clic */
  righe: RigaVista[];
  /** gruppi nascosti (regolari, non verificabili) già dentro `righe` */
  caricati: GruppoNascosto[];
  /** schede, conteggi e targhe calcolati sul server su tutte le righe del mese */
  indice: IndiceScope;
};
export const rigaVista = ({ eventi: _e, q8, ...r }: RigaPagina): RigaVista => ({ ...r, q8: q8.map((x) => ({ identificativo: x.identificativo })) });
export const perVista = (d: DatiRiconciliazione, accesi: GruppoNascosto[] = []): DatiVista => ({
  ...d,
  righe: righeIniziali(d.righe, accesi).map(rigaVista),
  caricati: accesi,
  indice: indiceScope(d.righe),
});

/** chiave in TourVisto (sul server, per utente) della guida di questa pagina */
export const CHIAVE_GUIDA = "guida:carburante";
/** chiave nel browser, solo di ripiego se il server non ha registrato la guida: una per utente (PC condivisi) */
export const chiaveGuidaLocale = (userId: string) => `${CHIAVE_GUIDA}:${userId}`;

/** eventi del browser per aprire guida e pannello dai pulsanti dell'intestazione */
export const EVENTO_GUIDA = "carburante:apri-guida";
export const EVENTO_DATI = "carburante:apri-dati";

/** nome del pannello dei prerequisiti: pulsante, titolo e rimandi usano lo stesso testo */
export const NOME_PANNELLO = "Prerequisiti e file da caricare";

export const MOTIVI_GIUSTIFICA = ["Furgone sostitutivo", "Sensore guasto", "Errore importazione", "Pagata con altra carta", "Tanica o attrezzatura", "Altro"] as const;
export type MotivoGiustifica = (typeof MOTIVI_GIUSTIFICA)[number];
/** con questo motivo la nota è obbligatoria */
export const MOTIVO_CON_NOTA: MotivoGiustifica = "Altro";

/** pagine collegate (voci del menu): i link si mostrano solo se la voce non è nascosta a quell'utente */
export const PAGINE = { giornata: "/telematica/giornata", mese: "/telematica/mese", q8: "/carburante-telepass/q8" } as const;
/** "Gruppo → Voce" del menu per quella pagina, letto dal menu vero (così non si disallinea se cambia un nome) */
export function percorsoMenu(href: string): string {
  for (const g of GRUPPI) {
    const v = g.voci.find((x) => x.href === href);
    if (v) return `${g.label} → ${v.label}`;
  }
  return href;
}
/** la pagina (con o senza parametri) si può aprire con queste voci nascoste? */
export const abilitata = (href: string, nascosti: readonly string[]) => !bloccato(href.split("?")[0], [...nascosti]);

/** badge di ogni tipo: icona + testo, mai solo colore */
export const STILE_STATO: Record<Stato, { icona: string; colore: string; classe: string; testo: string }> = {
  SERBATOIO_FERMO: { icona: "🔴", colore: "rosso", classe: "badge-danger", testo: ETICHETTA_STATO.SERBATOIO_FERMO },
  LITRI: { icona: "🟠", colore: "arancione", classe: "badge bg-orange-100 text-orange-800", testo: ETICHETTA_STATO.LITRI },
  LUOGO: { icona: "🟡", colore: "giallo", classe: "badge bg-yellow-100 text-yellow-900", testo: ETICHETTA_STATO.LUOGO },
  SENZA_Q8: { icona: "🔵", colore: "blu", classe: "badge-info", testo: ETICHETTA_STATO.SENZA_Q8 },
  REGOLARE: { icona: "🟢", colore: "verde", classe: "badge-ok", testo: ETICHETTA_STATO.REGOLARE },
  NON_VERIFICABILE: { icona: "⚪", colore: "grigio", classe: "badge-neutral", testo: ETICHETTA_STATO.NON_VERIFICABILE },
};

const numero = (x: number, dec: number) => x.toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec });
/** litri con un decimale: "12,3 L" */
export const litri = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${numero(x, 1)} L`);
/** litri con il segno: "−12,3 L", "+4,0 L" */
export const litriConSegno = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${numero(Math.abs(x), 1)} L`);
export const euro = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${numero(x, 2)} €`);
/** "2026-10-07" → "07/10" */
export const giornoBreve = (g: string) => `${g.slice(8, 10)}/${g.slice(5, 7)}`;
/** "2026-10-07" → "07/10/2026" */
export const giornoLungo = (g: string | null | undefined) => (g ? `${g.slice(8, 10)}/${g.slice(5, 7)}/${g.slice(0, 4)}` : "—");
export const quando = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
