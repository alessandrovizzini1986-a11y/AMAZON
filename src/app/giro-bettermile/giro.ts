import { elencoGiri, leggiGiro, rigaLive, type GiroBm, type GiroInElenco, type RichiestaBm, type RigaLive, type RispostaBm } from "@/domain/gls/bettermile";

type Fermo = { fermo: "login" | "muta" };
export type EsitoOggi = { ok: true; righe: RigaLive[] } | { ok: false; errore: string } | Fermo;
export type EsitoGiorno = { giorno: string } & ({ stato: "letto"; attesi: number; letti: number } | { stato: "vuoto" } | { stato: "sparito" } | { stato: "errore"; errore: string } | Fermo);
export type DipendenzeBm = {
  leggi: (r: RichiestaBm) => Promise<RispostaBm>;
  dice?: (testo: string) => void;
  /** chi guarda ha chiesto di smettere */
  basta?: () => boolean;
};
/** Due silenzi di fila: la pagina non risponde più, insistere non serve. */
const SILENZI = 2;
const muto = (r: RispostaBm) => r.status === 0 && !r.errore;
const g = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** Com'è fatta una risposta che non so leggere: solo i nomi dei campi, mai i valori. */
export const formaRisposta = (r: RispostaBm) => (r.campi?.length ? `campi: ${r.campi.slice(0, 60).join(", ")}` : "risposta vuota");

/**
 * Oggi: l'elenco dei giri in corso. Se la pagina non rifà la richiesta (la tiene in memoria) si passa dall'elenco delle attività,
 * e un giro senza i suoi conti si apre. O tutti i giri o niente: un totale a metà sembrerebbe una giornata povera.
 */
export async function leggiOggiBm(oggi: string, d: DipendenzeBm): Promise<EsitoOggi> {
  d.dice?.("Leggo i giri di oggi…");
  let r = await d.leggi({ cosa: "oggi", giorno: oggi }), giri = r.body === undefined ? null : elencoGiri(r.body);
  if (r.blocco) return { fermo: r.blocco };
  if (!giri) {
    const prima = r;
    r = await d.leggi({ cosa: "giorno", giorno: oggi });
    if (r.blocco) return { fermo: r.blocco };
    if (muto(prima) && muto(r)) return { fermo: "muta" };
    giri = r.body === undefined ? null : elencoGiri(r.body);
    if (!giri) return { ok: false, errore: `non riconosco l'elenco dei giri (${formaRisposta(prima.body === undefined ? r : prima)})` };
  }
  const righe: RigaLive[] = [], aprire = giri.filter((x) => !x.conti);
  for (const x of giri) if (x.conti) righe.push(rigaLive(x.pda, x.conti.consegne, x.conti.ritiri));
  let i = 0;
  for (const x of aprire) {
    if (d.basta?.()) return { ok: false, errore: "ti sei fermato prima della fine" };
    d.dice?.(`Oggi: giro ${++i} di ${aprire.length}…`);
    const e = await apriGiro(x, oggi, d);
    if ("fermo" in e) return e;
    if ("errore" in e) return { ok: false, errore: `il giro ${x.pda} non si legge` };
    righe.push(rigaLive(x.pda, e.giro.consegne, e.giro.ritiri));
  }
  return { ok: true, righe };
}

async function apriGiro(x: GiroInElenco, giorno: string, d: DipendenzeBm): Promise<{ giro: GiroBm } | { errore: string; muto?: boolean } | Fermo> {
  const r = await d.leggi({ cosa: "giro", tourId: x.tourId });
  if (r.blocco) return { fermo: r.blocco };
  if (muto(r)) return { errore: "nessuna risposta", muto: true };
  const giro = r.body === undefined ? null : leggiGiro(r.body, x.pda, giorno);
  return giro ? { giro } : { errore: r.errore ?? `non lo so leggere (${formaRisposta(r)})` };
}

/** Un giorno passato: l'elenco, poi un giro alla volta, salvati a gruppi. `fatti` = i palmari già nel sito per quel giorno. */
export async function leggiGiornoBm(giorno: string, fatti: ReadonlySet<number>, d: DipendenzeBm & { salva: (giri: GiroBm[]) => Promise<{ ok: true } | { errore: string }> }): Promise<EsitoGiorno> {
  d.dice?.(`Leggo l'elenco dei giri del ${g(giorno)}…`);
  const r = await d.leggi({ cosa: "giorno", giorno });
  if (r.blocco) return { giorno, fermo: r.blocco };
  if (r.altroGiorno) return { giorno, stato: "sparito" };
  if (muto(r)) return { giorno, fermo: "muta" };
  const giri = r.body === undefined ? null : elencoGiri(r.body);
  if (!giri) return { giorno, stato: "errore", errore: r.errore ?? `non riconosco l'elenco (${formaRisposta(r)})` };
  if (!giri.length) return { giorno, stato: "vuoto" };
  let gruppo: GiroBm[] = [], letti = giri.filter((x) => fatti.has(x.pda)).length, silenzi = 0, fine: Fermo | null = null, errore = "";
  const manda = async () => { if (!gruppo.length) return true; const s = await d.salva(gruppo); if ("errore" in s) { errore = s.errore; return false; } letti += gruppo.length; gruppo = []; return true; };
  for (const [i, x] of giri.entries()) {
    if (fatti.has(x.pda)) continue;
    if (d.basta?.()) break;
    d.dice?.(`${g(giorno)}: giro ${i + 1} di ${giri.length}…`);
    const e = await apriGiro(x, giorno, d);
    if ("fermo" in e) { fine = e; break; }
    if ("giro" in e) { silenzi = 0; gruppo.push(e.giro); if (gruppo.length >= 10 && !(await manda())) return { giorno, stato: "errore", errore }; }
    else if (e.muto && ++silenzi >= SILENZI) { fine = { fermo: "muta" }; break; }
  }
  if (!(await manda())) return { giorno, stato: "errore", errore };
  return fine ? { giorno, ...fine } : { giorno, stato: "letto", attesi: giri.length, letti };
}
