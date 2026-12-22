"use server";

import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { accessoLettura, copre } from "@/lib/presenze/accesso";
import type { ContrattoMog, VariazioneMog } from "@/domain/mog/mog";
import { datiMog } from "../costi/dati";
import { giorniAdecco } from "@/lib/personale/oreAdecco";

/** Dati MOG (contratti e variazioni) letti solo quando si esegue il controllo, e solo per chi può eseguirlo. */
export async function caricaMog() {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  return datiMog();
}

/** Ore pagate da Adecco giorno per giorno, per il confronto con il tracking di Fine mese. */
export async function caricaOreAdecco(mese: string, stations: string[]) {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  if (!/^\d{4}-\d{2}$/.test(mese)) throw new Error("mese non valido");
  return giorniAdecco(mese, stations.filter((s) => /^[A-Z0-9]{3,4}$/.test(s)).slice(0, 20));
}

/**
 * Il file MOG per la Verifica tracking (titolare 22/12/2026: il MOG anche nella Verifica, per ufficio e operations).
 * Solo quello che serve al conto: persona, station, date del contratto, % e monte ore. Le colonne del consolidamento non
 * escono. Un operations riceve solo i contratti delle sue station (il filtro è qui, non nella pagina).
 */
export async function mogPerVerifica(): Promise<{ versione: string | null; contratti: ContrattoMog[]; variazioni: VariazioneMog[] }> {
  const user = await requireUser();
  const accesso = can(user, "presenze.view") || can(user, "presenze.run") ? ({ tutte: true } as const) : can(user, "presenze.station") ? accessoLettura(user) : null;
  if (!accesso) throw new Error("Permesso negato");
  const d = await datiMog();
  const contratti = d.contratti.filter((c) => copre(accesso, c.station)).map((c): ContrattoMog => ({
    cf: c.cf, nome: c.nome, cognome: c.cognome, station: c.station, sito: c.sito, dataInizio: c.dataInizio, dataFine: c.dataFine, pctMog: c.pctMog, oreMogMese: c.oreMogMese,
    oreMogSett: null, giaConsolidato: null, rischioConsolidamento: null, mediaOreSemestre: null, ventiPctMog: null, meseProssimoConsolidamento: null, proroghe: null, oreRetribuite6m: null, oreEccedenti6m: null,
    mediaOreAnzianita: null, mesePrimoConsolidamento: null, meseConsolidato: null, supera20: null, pctDaConsolidare: null, nuovoMonteOre: null, nuovaPct: null, orarioSettConsolidato: null,
  }));
  const miei = new Set(contratti.map((c) => c.cf));
  return { versione: d.versione, contratti, variazioni: d.variazioni.filter((v) => miei.has(v.cf)) };
}
