import { elencoGiri, leggiGiro, rigaLive, type GiroBm, type GiroInElenco, type RichiestaBm, type RigaLive, type RispostaBm } from "@/domain/gls/bettermile";

/** Perché ci si ferma: accesso scaduto, pagina che non risponde, portale che non accetta altre letture. */
export type MotivoFermo = "login" | "muta" | "rifiuto";
type Fermo = { fermo: MotivoFermo };
const fermoDi = (r: RispostaBm): MotivoFermo | null => r.blocco ?? (r.rifiuto ? "rifiuto" : null);
export type EsitoOggi = { ok: true; righe: RigaLive[] } | { ok: false; errore: string } | Fermo;
export type EsitoGiorno = { giorno: string } & ({ stato: "letto"; attesi: number; letti: number } | { stato: "vuoto" } | { stato: "sparito" } | { stato: "errore"; errore: string } | Fermo);
export type DipendenzeBm = {
  leggi: (r: RichiestaBm) => Promise<RispostaBm>;
  dice?: (testo: string) => void;
  /** quante letture insieme: due con il preferito che legge dalle API, una con quello di prima, che cambiava pagina */
  insieme?: number;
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
  let r = await d.leggi({ cosa: "oggi", giorno: oggi }), giri = r.body === undefined ? null : elencoGiri(r.body), f = fermoDi(r);
  if (f) return { fermo: f };
  if (!giri) {
    const prima = r;
    r = await d.leggi({ cosa: "giorno", giorno: oggi });
    f = fermoDi(r);
    if (f) return { fermo: f };
    if (muto(prima) && muto(r)) return { fermo: "muta" };
    giri = r.body === undefined ? null : elencoGiri(r.body);
    if (!giri) return { ok: false, errore: `non riconosco l'elenco dei giri (${formaRisposta(prima.body === undefined ? r : prima)})` };
  }
  const righe: RigaLive[] = [], aprire = giri.filter((x) => !x.conti);
  for (const x of giri) if (x.conti) righe.push(rigaLive(x.pda, x.conti.consegne, x.conti.ritiri));
  let fine: EsitoOggi | null = null, n = 0;
  await aGruppi(aprire, d.insieme ?? 1, () => fine !== null, async (x) => {
    if (d.basta?.()) { fine ??= { ok: false, errore: "ti sei fermato prima della fine" }; return; }
    const e = await apriGiro(x, oggi, d);
    d.dice?.(`Oggi: giro ${++n} di ${aprire.length}…`);
    if ("fermo" in e) fine ??= e;
    else if ("errore" in e) fine ??= { ok: false, errore: `il giro ${x.pda} non si legge` };
    else righe.push(rigaLive(x.pda, e.giro.consegne, e.giro.ritiri));
  });
  return fine ?? { ok: true, righe: righe.sort((a, b) => a[0] - b[0]) };
}

/** Un elenco un pezzo alla volta, o `insieme` alla volta. Quando `basta` dice di sì non se ne comincia un altro. */
async function aGruppi<T>(elenco: readonly T[], insieme: number, basta: () => boolean, fa: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(Array.from({ length: Math.max(1, insieme) }, async () => { while (i < elenco.length && !basta()) await fa(elenco[i++]); }));
}

async function apriGiro(x: GiroInElenco, giorno: string, d: DipendenzeBm): Promise<{ giro: GiroBm } | { errore: string; muto?: boolean } | Fermo> {
  const r = await d.leggi({ cosa: "giro", tourId: x.tourId }), f = fermoDi(r);
  if (f) return { fermo: f };
  if (muto(r)) return { errore: "nessuna risposta", muto: true };
  const giro = r.body === undefined ? null : leggiGiro(r.body, x.pda, giorno);
  return giro ? { giro } : { errore: r.errore ?? `non lo so leggere (${formaRisposta(r)})` };
}

/** Un giorno passato: l'elenco, poi un giro alla volta, salvati a gruppi. `fatti` = i palmari già nel sito per quel giorno. */
export async function leggiGiornoBm(giorno: string, fatti: ReadonlySet<number>, d: DipendenzeBm & { salva: (giri: GiroBm[]) => Promise<{ ok: true } | { errore: string }> }): Promise<EsitoGiorno> {
  d.dice?.(`Leggo l'elenco dei giri del ${g(giorno)}…`);
  const r = await d.leggi({ cosa: "giorno", giorno }), f = fermoDi(r);
  if (f) return { giorno, fermo: f };
  // un giorno che il portale non tiene più risponde 400 (provato il 30/12/2026 sul 16/11)
  if (r.altroGiorno || r.status === 400) return { giorno, stato: "sparito" };
  if (muto(r)) return { giorno, fermo: "muta" };
  const giri = r.body === undefined ? null : elencoGiri(r.body);
  if (!giri) return { giorno, stato: "errore", errore: r.errore ?? `non riconosco l'elenco (${formaRisposta(r)})` };
  if (!giri.length) return { giorno, stato: "vuoto" };
  const aprire = giri.filter((x) => !fatti.has(x.pda)), stato: { fine: Fermo | null; errore: string } = { fine: null, errore: "" };
  let gruppo: GiroBm[] = [], letti = giri.length - aprire.length, silenzi = 0, n = letti;
  // i giri si tolgono dal gruppo prima di mandarli: chi legge accanto ne comincia un altro
  const manda = async () => { const g2 = gruppo; gruppo = []; if (!g2.length) return; const s = await d.salva(g2); if ("errore" in s) stato.errore = s.errore; else letti += g2.length; };
  await aGruppi(aprire, d.insieme ?? 1, () => !!stato.fine || !!stato.errore || !!d.basta?.(), async (x) => {
    const e = await apriGiro(x, giorno, d);
    d.dice?.(`${g(giorno)}: giro ${++n} di ${giri.length}…`);
    if ("fermo" in e) stato.fine ??= e;
    else if ("giro" in e) { silenzi = 0; gruppo.push(e.giro); if (gruppo.length >= 10) await manda(); }
    else if (e.muto && ++silenzi >= SILENZI) stato.fine ??= { fermo: "muta" };
  });
  if (!stato.errore) await manda();
  if (stato.errore) return { giorno, stato: "errore", errore: stato.errore };
  return stato.fine ? { giorno, ...stato.fine } : { giorno, stato: "letto", attesi: giri.length, letti };
}
