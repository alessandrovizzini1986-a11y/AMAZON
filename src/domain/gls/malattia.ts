/**
 * Malattia in GLS: il file presenze contro i certificati, come per Amazon (titolare 22/12/2026: «e poi c'è il tema
 * malattie, proprio come Amazon»). Qui le regole pure: il file presenze diventa una lettera per persona e giorno (le
 * stesse di src/domain/personale/malattiaTracking.ts), il confronto è lo stesso `controlloGiorni`, e l'esito diventa
 * righe della Verifica GLS. Solo i dipendenti (i somministrati non sono nel registro dei certificati).
 * Una riga dice il giorno e cosa non torna, niente del certificato.
 */
import type { ControlloGiorni, Lettera, PersonaGiorni, RigaGiorni, StatoCertificato } from "@/domain/personale/malattiaTracking";
import { blocchiDiGiorni } from "@/domain/presenze/verificaMalattia";
import type { CodiceGls, GiornalieroGls, GiornoGls, RichiestaGls } from "./verifica";

export const STATION_GLS = "GLS";
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Un giorno del file presenze in una lettera. Malattia e lavoro insieme = «m»; un giustificativo qualsiasi che non sia ferie, ROL, ex festività o PNR = permesso. */
export function letteraGls(g: Pick<GiornoGls, "oreLavorate" | "giustificativi">): Lettera {
  const j = g.giustificativi;
  if ((j.Malattia ?? 0) > 0) return g.oreLavorate > 0 ? "m" : "M";
  if (g.oreLavorate > 0) return "L";
  if ((j.Ferie ?? 0) > 0) return "F";
  if ((j.ROL ?? 0) > 0 || (j["Ex festività"] ?? 0) > 0) return "R";
  if ((j.PNR ?? 0) > 0) return "N";
  return Object.values(j).some((v) => (v ?? 0) > 0) ? "P" : ".";
}

/** I dipendenti del file presenze con una lettera per giorno del mese; oltre `finoA` non si guarda (resta «.»). */
export function giorniGls(gio: GiornalieroGls, finoA: string | null): PersonaGiorni[] {
  const [anno, mm] = gio.mese.split("-").map(Number);
  const nGiorni = new Date(Date.UTC(anno, mm, 0)).getUTCDate();
  const per = new Map<string, { nome: string; lettere: Lettera[] }>();
  for (const g of gio.giorni) {
    if (g.tipo !== "SIC" || !/^[A-Z0-9]{16}$/.test(g.cf) || !g.data.startsWith(gio.mese) || (finoA && g.data > finoA)) continue;
    const p = per.get(g.cf) ?? { nome: g.nome, lettere: Array.from({ length: nGiorni }, () => "." as Lettera) };
    const i = Number(g.data.slice(8)) - 1, l = letteraGls(g);
    // due righe per lo stesso giorno: vale quella che dice qualcosa
    if (i >= 0 && i < nGiorni && p.lettere[i] === ".") p.lettere[i] = l;
    per.set(g.cf, p);
  }
  return [...per].map(([cf, p]) => ({ cf, nome: p.nome, matricola: "", giorni: p.lettere.join("") }));
}

const TESTO: Record<"LAV_MAL" | "ASS_MAL" | "MAL_CERT", (uno: boolean, cosa: string) => string> = {
  LAV_MAL: (uno) => `nel file presenze ci sono ore di lavoro, ma per ${uno ? "quel giorno" : "quei giorni"} risulta un certificato di malattia: ha lavorato davvero?`,
  ASS_MAL: (uno, cosa) => `nel file presenze c'è scritto «${cosa}», ma per ${uno ? "quel giorno" : "quei giorni"} risulta un certificato di malattia: di regola va messa la malattia`,
  MAL_CERT: (uno) => `nel file presenze è segnata malattia, ma per ${uno ? "quel giorno" : "quei giorni"} non risulta un certificato: era un'altra assenza, o manca il certificato?`,
};

/** Dal confronto alle righe della Verifica GLS: una per persona, tipo e blocco di giorni di fila. */
export function richiesteMalattiaGls(c: ControlloGiorni, tipoPersona = "SIC", salta: ReadonlySet<string> = new Set()): RichiestaGls[] {
  const out: RichiestaGls[] = [];
  const aggiungi = (codice: "LAV_MAL" | "ASS_MAL" | "MAL_CERT", righe: RigaGiorni[]) => {
    // `salta` = giorni («cf|giorno») già detti da «malattia nel file presenze, ma era in giro»
    for (const r of righe) for (const b of blocchiDiGiorni(r.giorni.filter((g) => g.startsWith(c.mese) && !salta.has(`${r.cf}|${g}`)))) {
      const primo = b[0], ultimo = b[b.length - 1], uno = b.length === 1;
      out.push({
        chiave: `${c.mese}|GLS|${r.cf}|${codice}|${primo}`, codice: codice as CodiceGls, cf: r.cf, nome: r.nome, tipo: tipoPersona, data: primo,
        breve: `${uno ? "" : `fino al ${ddmm(ultimo)}: `}${TESTO[codice](uno, r.cosa || "un'altra assenza")}`, ore: b.length,
      });
    }
  };
  aggiungi("LAV_MAL", c.lavoroConCertificato);
  aggiungi("ASS_MAL", c.altraAssenza);
  aggiungi("MAL_CERT", c.senzaCertificato);
  return out;
}

/** Quello che torna al browser: le righe e fino a che giorno arrivano i certificati. Mai i certificati. */
export type EsitoMalattiaGls = {
  righe: RichiestaGls[];
  /** dipendenti del file presenze confrontati, e quanti hanno almeno un giorno di malattia */
  persone: number; conMalattia: number;
  /** fino a che giorno di rilascio sono arrivati i certificati, e fino a che giorno una malattia si può giudicare */
  certificatiFinoAl: string | null; giudicatoFinoAl: string | null;
  /** giorni di malattia che non si possono ancora giudicare (certificati non arrivati) */
  nonGiudicabili: number;
  /** per i giorni chiesti («malattia nel file, ma era in giro»): se il certificato c'è, non c'è o non è ancora arrivato */
  giro: { cf: string; giorno: string; stato: StatoCertificato }[];
};
