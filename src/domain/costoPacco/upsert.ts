/**
 * Caricamento dei volumi del portale Amazon: righe del file (formato fleetdsp-amazon-portale/v1) → SQL di upsert a blocchi.
 * Una sola istruzione per blocco (INSERT … SELECT unnest … ON CONFLICT DO UPDATE): aggiorna solo le righe cambiate e
 * restituisce quali erano nuove, così il report dice nuove / aggiornate / invariate. Mai cancellare per assenza.
 * Puro: lo usano la pagina Importa (server action) e lo script del primo carico.
 */
import { COLONNE } from "@/lib/costo-pacco/export-schema";

export type TabellaPortale = "stazione_giorno" | "driver_giorno" | "rotte_giorno";

type Col = { file: string; db: string; tipo: "text" | "int" };
const t = (file: string, db: string): Col => ({ file, db, tipo: "text" });
const n = (file: string, db: string): Col => ({ file, db, tipo: "int" });

/** Colonne del file → colonne della tabella. Il nome del driver NON va in VolumeDriverGiorno (sta in TransporterAmazon). */
export const MAPPA: Record<TabellaPortale, { tabella: string; chiave: string[]; colonne: Col[] }> = {
  stazione_giorno: {
    tabella: "VolumeStazioneGiorno", chiave: ["data", "stazione"],
    colonne: [t("data", "data"), t("stazione", "stazione"), n("spediti", "spediti"), n("consegnati", "consegnati"), n("dnr", "dnr"), n("rotte_completate", "rotteCompletate"), n("rotte_next_day", "rotteNextDay"), n("rts", "rts"), n("tentativi", "tentativi"), n("rts_cliente_assente", "rtsClienteAssente"), n("rts_attivita_chiusa", "rtsAttivitaChiusa"), n("rts_accesso", "rtsAccesso"), n("rts_indirizzo", "rtsIndirizzo"), n("non_sul_furgone", "nonSulFurgone"), n("rifiutati", "rifiutati")],
  },
  driver_giorno: {
    tabella: "VolumeDriverGiorno", chiave: ["data", "stazione", "transporterId"],
    colonne: [t("data", "data"), t("stazione", "stazione"), t("transporter_id", "transporterId"), n("spediti", "spediti"), n("consegnati", "consegnati"), n("dnr", "dnr"), n("rts", "rts"), n("rts_cliente_assente", "rtsClienteAssente"), n("rts_attivita_chiusa", "rtsAttivitaChiusa"), n("rifiutati", "rifiutati"), n("pod_opportunita", "podOpportunita"), n("pod_ok", "podOk")],
  },
  rotte_giorno: {
    tabella: "RottaGiorno", chiave: ["data", "stazione", "routeCode"],
    colonne: [t("data", "data"), t("stazione", "stazione"), t("route_code", "routeCode"), t("tipo_servizio", "tipoServizio"), t("transporter_id", "transporterId"), n("n_driver", "nDriver"), n("stop_totali", "stopTotali"), n("stop_completati", "stopCompletati"), n("stop_tentati", "stopTentati"), n("stop_annullati", "stopAnnullati"), n("consegne_totali", "consegneTotali"), n("consegne_completate", "consegneCompletate"), n("consegne_riuscite", "consegneRiuscite"), n("pickup_totali", "pickupTotali"), n("pickup_completati", "pickupCompletati"), n("pacchi_consegnati", "pacchiConsegnati"), n("pacchi_resi", "pacchiResi"), n("pacchi_rimanenti", "pacchiRimanenti"), n("durata_rotta", "durataRotta"), n("durata_blocco_min", "durataBloccoMin"), t("partenza_pianificata_utc", "partenzaPianificata"), t("inizio_itinerario_utc", "inizioItinerario"), t("stato_itinerario", "statoItinerario")],
  },
};

/** Righe del file (array nell'ordine di COLONNE) → righe per la tabella, solo le colonne che si salvano. Doppioni: vince l'ultima. */
export function righePerDb(tab: TabellaPortale, righe: (string | number)[][]): (string | number | null)[][] {
  const m = MAPPA[tab];
  const pos = m.colonne.map((c) => (COLONNE[tab] as readonly string[]).indexOf(c.file));
  const iChiave = m.chiave.map((k) => m.colonne.findIndex((c) => c.db === k));
  const out = new Map<string, (string | number | null)[]>();
  for (const r of righe) {
    const v = pos.map((p, i) => {
      const x = r[p];
      if (m.colonne[i].tipo === "int") return Math.round(Number(x) || 0);
      const s = String(x ?? "").trim();
      return s === "" && (m.colonne[i].db === "transporterId" || m.colonne[i].db.endsWith("Pianificata") || m.colonne[i].db === "inizioItinerario") && tab === "rotte_giorno" ? null : s;
    });
    out.set(iChiave.map((i) => v[i]).join("|"), v);
  }
  return [...out.values()];
}

/** SQL di upsert di un blocco: parametri = una colonna per array. Restituisce una riga per ogni riga nuova o cambiata. */
export function sqlUpsert(tab: TabellaPortale, righe: (string | number | null)[][], importId: string): { text: string; params: unknown[] } {
  const m = MAPPA[tab];
  const cols = m.colonne.map((c) => `"${c.db}"`);
  const params: unknown[] = m.colonne.map((_, i) => righe.map((r) => r[i]));
  const unnest = m.colonne.map((c, i) => `$${i + 1}::${c.tipo === "int" ? "int" : "text"}[]`).join(", ");
  params.push(importId);
  const pImport = `$${params.length}`;
  const nonChiave = m.colonne.filter((c) => !m.chiave.includes(c.db)).map((c) => `"${c.db}"`);
  const text = `INSERT INTO "${m.tabella}" (${cols.join(", ")}, "importId", "aggiornatoIl")
SELECT u.*, ${pImport}, now() FROM unnest(${unnest}) AS u
ON CONFLICT (${m.chiave.map((k) => `"${k}"`).join(", ")}) DO UPDATE SET ${nonChiave.map((c) => `${c} = EXCLUDED.${c}`).join(", ")}, "importId" = EXCLUDED."importId", "aggiornatoIl" = now()
WHERE (${nonChiave.map((c) => `"${m.tabella}".${c}`).join(", ")}) IS DISTINCT FROM (${nonChiave.map((c) => `EXCLUDED.${c}`).join(", ")})
RETURNING (xmax = 0) AS nuova`;
  return { text, params };
}

export type Transporter = { transporterId: string; nome: string; stazioni: string[]; primoGiorno: string; ultimoGiorno: string };

/** Anagrafica dei driver Amazon dal file: nome dell'ultimo giorno visto, station, primo e ultimo giorno. */
export function transporterDaRighe(righe: (string | number)[][]): Transporter[] {
  const c = COLONNE.driver_giorno as readonly string[];
  const [iD, iS, iT, iN] = ["data", "stazione", "transporter_id", "nome"].map((k) => c.indexOf(k));
  const m = new Map<string, Transporter>();
  for (const r of righe) {
    const id = String(r[iT]), d = String(r[iD]);
    const x = m.get(id) ?? { transporterId: id, nome: "", stazioni: [], primoGiorno: d, ultimoGiorno: "" };
    if (d >= x.ultimoGiorno) { x.ultimoGiorno = d; x.nome = String(r[iN]).trim(); }
    if (d < x.primoGiorno) x.primoGiorno = d;
    if (!x.stazioni.includes(String(r[iS]))) x.stazioni.push(String(r[iS]));
    m.set(id, x);
  }
  return [...m.values()];
}

/** Upsert dell'anagrafica driver: il nome è quello del giorno più recente, le station si uniscono, il collegamento non si tocca. */
export function sqlTransporter(xs: Transporter[]): { text: string; params: unknown[] } {
  const text = `INSERT INTO "TransporterAmazon" ("transporterId", "nomeAmazon", "stazioni", "primoGiorno", "ultimoGiorno", "aggiornatoIl")
SELECT u.*, now() FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[]) AS u
ON CONFLICT ("transporterId") DO UPDATE SET
  "nomeAmazon" = CASE WHEN EXCLUDED."ultimoGiorno" >= "TransporterAmazon"."ultimoGiorno" THEN EXCLUDED."nomeAmazon" ELSE "TransporterAmazon"."nomeAmazon" END,
  "ultimoGiorno" = GREATEST(EXCLUDED."ultimoGiorno", "TransporterAmazon"."ultimoGiorno"),
  "primoGiorno" = LEAST(EXCLUDED."primoGiorno", NULLIF("TransporterAmazon"."primoGiorno", '')),
  "stazioni" = (SELECT string_agg(DISTINCT s, ',' ORDER BY s) FROM unnest(string_to_array("TransporterAmazon"."stazioni" || ',' || EXCLUDED."stazioni", ',')) s WHERE s <> ''),
  "aggiornatoIl" = now()`;
  return { text, params: [xs.map((x) => x.transporterId), xs.map((x) => x.nome), xs.map((x) => [...x.stazioni].sort().join(",")), xs.map((x) => x.primoGiorno), xs.map((x) => x.ultimoGiorno)] };
}

/** Esito di un blocco: righe restituite dall'upsert → nuove, aggiornate, invariate. */
export function contaEsito(inviate: number, restituite: { nuova: boolean }[]) {
  const nuove = restituite.filter((r) => r.nuova).length;
  return { nuove, aggiornate: restituite.length - nuove, invariate: inviate - restituite.length };
}
