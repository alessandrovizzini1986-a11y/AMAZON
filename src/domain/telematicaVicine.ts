/**
 * Furgoni la notte a casa di un lavoratore: la via vicina.
 * Il furgone a volte si parcheggia in una strada accanto a quella di casa. Per capirlo ogni via (di casa e dell'ultima sosta)
 * si cerca sulla mappa (OpenStreetMap) solo come "via, comune": niente numero civico e niente nome (scelta del titolare,
 * 10/12/2026). Una via è un insieme di pezzi (i tratti della mappa), ognuno con il suo riquadro; due vie sono vicine
 * se un pezzo dell'una sta entro il raggio (100 m) da un pezzo dell'altra. Le vie che si incrociano sono a 0 m.
 */
import { chiaveLuogo, comuneNormale, viaNormale } from "./telematicaCase";
import { giornataMezzo, type Tappa } from "./telematica";

/** riquadro di un pezzo di via: [lon min, lat min, lon max, lat max] */
export type Riquadro = [number, number, number, number];
export const RAGGIO_CASA_METRI = 100;
/** una via non trovata sulla mappa si ricerca dopo questi giorni */
export const GIORNI_NON_TROVATA = 30;

/** "Via Del Salice, Santarcangelo Di Romagna" → testo da cercare sulla mappa, senza civico. Null se manca la via o il comune. */
export function testoDaCercare(luogo: string): { via: string; comune: string; q: string } | null {
  const [via, ...resto] = luogo.split(",").map((p) => p.trim());
  const comune = resto.filter((p) => p && !/^\d/.test(p)).join(" ").trim();
  const v = (via ?? "").replace(/\s+(n|nr|num)?\.?\s*\d+\s*[a-z]?(\/\w+)?$/i, "").trim();
  if (!v || !comune || !viaNormale(v) || !comuneNormale(comune)) return null;
  return { via: v, comune, q: `${v}, ${comune}` };
}

type FeaturePhoton = { properties?: { name?: string; city?: string; town?: string; village?: string; county?: string; extent?: number[] }; geometry?: { type?: string; coordinates?: number[] } };
/** Risposta di Photon → pezzi della via con lo stesso nome nello stesso comune (gli altri risultati si scartano). */
export function pezziDaPhoton(risposta: unknown, via: string, comune: string): Riquadro[] {
  const f = ((risposta as { features?: FeaturePhoton[] })?.features ?? []);
  const v = viaNormale(via), c = comuneNormale(comune);
  const out: Riquadro[] = [];
  for (const x of f) {
    const p = x.properties ?? {};
    if (!p.name || viaNormale(p.name) !== v) continue;
    const comuni = [p.city, p.town, p.village].filter((s): s is string => !!s).map(comuneNormale);
    if (!comuni.includes(c)) continue;
    const e = p.extent, pt = x.geometry?.type === "Point" ? x.geometry.coordinates : undefined;
    if (e && e.length === 4 && e.every(Number.isFinite)) out.push([Math.min(e[0], e[2]), Math.min(e[1], e[3]), Math.max(e[0], e[2]), Math.max(e[1], e[3])]);
    else if (pt && pt.length >= 2 && pt.every(Number.isFinite)) out.push([pt[0], pt[1], pt[0], pt[1]]);
  }
  return out;
}

const M_LAT = 111_320;
/** distanza in metri tra due riquadri (0 se si toccano); va bene per distanze piccole */
export function distanzaRiquadri(a: Riquadro, b: Riquadro): number {
  const latMedia = ((a[1] + a[3] + b[1] + b[3]) / 4) * (Math.PI / 180);
  const dx = Math.max(0, a[0] - b[2], b[0] - a[2]) * M_LAT * Math.cos(latMedia);
  const dy = Math.max(0, a[1] - b[3], b[1] - a[3]) * M_LAT;
  return Math.hypot(dx, dy);
}
export function distanzaVie(a: Riquadro[], b: Riquadro[]): number | null {
  let min: number | null = null;
  for (const x of a) for (const y of b) { const d = distanzaRiquadri(x, y); if (min === null || d < min) min = d; }
  return min;
}

export type CasaVicina = { nome: string; via: string; metri: number };
/**
 * Per ogni luogo candidato (dove il furgone si ferma la sera o parte il mattino, se non è già una casa scritta uguale)
 * la casa più vicina entro il raggio. `case_` è la mappa luogo → nomi di chi ci abita (con anche le chiavi "via|comune");
 * `mappa` dà i pezzi di ogni via per chiave "via|comune" (null o vuoto = non trovata: non si confronta).
 */
export function vieVicine(candidati: string[], case_: Record<string, string>, mappa: Record<string, Riquadro[] | null | undefined>, raggio = RAGGIO_CASA_METRI): Record<string, CasaVicina> {
  const out: Record<string, CasaVicina> = {};
  if (!(raggio > 0)) return out;
  const viste = new Set<string>();
  const case2 = Object.entries(case_).filter(([l]) => !l.includes("|")).flatMap(([l, nome]) => {
    const k = chiaveLuogo(l);
    if (!k || viste.has(k)) return [];
    viste.add(k);
    const pezzi = mappa[k];
    return pezzi?.length ? [{ luogo: l, nome, pezzi }] : [];
  });
  for (const c of candidati) {
    const k = chiaveLuogo(c);
    const pezzi = k ? mappa[k] : null;
    if (!k || !pezzi?.length || case_[c] !== undefined || case_[k] !== undefined) continue;
    let migliore: CasaVicina | null = null;
    for (const h of case2) {
      const d = distanzaVie(pezzi, h.pezzi);
      if (d !== null && d <= raggio && (!migliore || d < migliore.metri)) migliore = { nome: h.nome, via: h.luogo, metri: Math.round(d) };
    }
    if (migliore) out[c] = migliore;
  }
  return out;
}

/** "a circa 40 m" / "in una via che la incrocia" */
export const quantoVicina = (metri: number) => (metri < 5 ? "in una via che tocca la sua" : `a circa ${Math.max(10, Math.round(metri / 10) * 10)} m`);

/** quanti furgoni diversi nel mese fanno di un posto un parcheggio (non una via vicina a casa) */
export const FURGONI_PARCHEGGIO = 3;
/**
 * Posti dove la sera si fermano almeno 3 furgoni diversi nello stesso mese: sono parcheggi (per esempio quello vicino al
 * deposito GLS), non la via accanto a casa di qualcuno. Non diventano mai "via vicina".
 */
export function parcheggiDelMese(righe: { targa: string; km: number; tappe: unknown }[], soglia = FURGONI_PARCHEGGIO): Set<string> {
  const per = new Map<string, Set<string>>();
  for (const r of righe) {
    if (r.km < 1) continue;
    const l = giornataMezzo(r.tappe as Tappa[] | null).finisceA;
    const k = chiaveLuogo(l);
    if (k) per.set(k, (per.get(k) ?? new Set()).add(r.targa));
  }
  return new Set([...per.entries()].filter(([, t]) => t.size >= soglia).map(([k]) => k));
}
