import "server-only";
import { db } from "@/lib/db";

/**
 * Versione dei dati del sito: quante righe ci sono e quando sono cambiate le tabelle che alimentano Cruscotto, Controlli e
 * Costo per pacco (fatture, Q8, payroll, buste, forecast, organico, somministrati, contabilità, mezzi, portale Amazon,
 * file di GLS, telematica, casi dei controlli, impostazioni) e l'ultima azione registrata che cambia dei dati (non login, domande all'assistente, corsi, gattino, lavori segnati fatti, decisioni della riunione). Una sola lettura da poche centinaia di byte.
 * I conti pesanti si tengono in cache finché la versione non cambia (al massimo un'ora): un file nuovo o una modifica
 * li rifà subito, altrimenti il database non rimanda le stesse decine di MB a ogni apertura (titolare 15/12/2026: il piano
 * di Neon aveva finito il traffico del mese). Le righe di un forecast arrivano a blocchi dopo il file: si contano anche
 * quelle, così un caricamento a metà non resta in cache.
 */
const SQL = `select concat_ws('|',
  (select count(*) from "AmazonInvoiceLine"), (select max("createdAt") from "AmazonInvoice"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "Q8Transazione"),
  (select count(*) from "PayrollRiga"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "BustaCedolino"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "ForecastFile"),
  (select count(*) from "ForecastRoute"),
  (select coalesce(max(versione), '') || ':' || count(*) from "OrganicoPersona"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "StdContratto"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "CertificatoMalattia"),
  (select count(*) || ':' || coalesce(max("aggiornatoIl")::text, '') from "TrackingGiorni"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "ConsuntivoRiga"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "CostoConsuntivo"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "NoleggioFatturaRiga"),
  (select max("aggiornatoIl") from "FlottaCostoMese"),
  (select count(*) || ':' || coalesce(max("updatedAt")::text, '') from "Vehicle"),
  (select count(*) from "VehicleStationHistory"),
  (select max("updatedAt") from "AppConfig"),
  (select count(*) from "AditRiga"), (select count(*) from "AdeccoOreGiorno"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') from "MandatoFile"),
  (select count(*) || ':' || coalesce(max("caricatoIl")::text, '') || ':' || count(*) filter (where stato = 'VALIDO') from "GlsFile"),
  (select count(*) || ':' || coalesce(max("segnatoIl")::text, '') from "GlsFileAssente"),
  (select count(*) || ':' || coalesce(max("cercataIl")::text, '') from "GlsPenaleTrovata"),
  (select count(*) || ':' || coalesce(max("creatoIl")::text, '') from "MogEsito"),
  (select max("salvatoIl") from "TrackingPersonaMese"), (select max("caricatoIl") from "PresenzeFile"), (select max("creataIl") from "StimaCosti"),
  (select count(*) || ':' || coalesce(max("creatoIl")::text, '') from "PortaleImport"),
  (select max("aggiornatoIl") from "TransporterAmazon"),
  (select max("aggiornatoIl") from "ComplianceRiga"),
  (select max("finitoIl") from "TelematicaScarico"),
  (select count(*) || ':' || coalesce(max("creatoIl")::text, '') || ':' || coalesce(max("avvisataIl")::text, '') from "NotteFuoriBase"),
  (select max("eseguitoIl") from "TelepassRun"), (select max("eseguitoIl") from "Q8Run"),
  (select count(*) || ':' || coalesce(max("vistoIl")::text, '') || ':' || coalesce(max("gestitoIl")::text, '') from "ControlloCaso"),
  (select count(*) from "ContestazioneFattura"),
  (select max("createdAt") from "AuditLog" where action not like 'errore.%' and action not like 'auth.%' and action not like 'assistente.%'
    and action not like 'corsi.%' and action not like 'telefoni.gattino.%' and action not like 'portali.mostra%' and action not like 'lavori.%' and action not like 'riunione.%' and action not like 'gls.tariffa.prova.%' and action not like 'gls.zone.%')
) as v`;

export async function versioneDati(): Promise<string> {
  try {
    const r = await db.$queryRawUnsafe<{ v: string }[]>(SQL);
    return r[0]?.v ?? "";
  } catch {
    // tabella mancante o database lento: senza versione la cache dura il suo tempo massimo
    return "";
  }
}

/** Quanto può restare in cache un conto pesante quando la versione dei dati non cambia. */
export const CACHE_MAX_SECONDI = 3600;
