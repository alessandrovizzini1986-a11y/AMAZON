"use server";

import { requireSuperAdmin } from "@/lib/auth";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { ASSENZE_NON_RETRIBUITE, TIPI_TRATTENUTA, type TipoTrattenuta } from "@/domain/personale/controlliBuste";
import { datiAnomalie, datiAssenze, datiCarenza, datiForfait, datiRottaStd, datiTrattenute, type Anomalia } from "@/lib/personale/controlliBuste";
import { datiMalattiaPagata } from "@/lib/personale/malattiaPagata";
import { giorniInParole } from "@/domain/personale/malattiaPagata";
import { chiaveCaso, statoPerChiave, type ControlloCaso } from "@/domain/casi";
import { statiCasi } from "@/lib/casi";

export type FiltroControlli = { vista: string; station: string; anno: number; gruppo: string };
type Excel = { colonne: string[]; righe: (string | number | null)[][] };

/**
 * Le righe dell'Excel di un controllo, con gli stessi filtri della pagina (station, anno, gruppo). Si leggono quando
 * il titolare preme "Scarica Excel", non a ogni apertura della pagina: prima viaggiavano tutte dentro la pagina.
 * Sono sempre tutte le righe, anche quando la tabella a video mostra solo le prime.
 */
export async function excelControlli(f: FiltroControlli): Promise<Excel> {
  await requireSuperAdmin();
  const station = DS_FATTURATO.includes(f.station) ? f.station : "";
  const anno = Number.isInteger(f.anno) && f.anno >= 2000 && f.anno <= 2099 ? f.anno : new Date().getFullYear();
  const diQui = <T extends { station: string }>(xs: T[]) => (station ? xs.filter((x) => x.station === station) : xs);
  if (f.vista === "forfait") {
    const tutte = diQui((await datiForfait(anno)).righe);
    return { colonne: ["Busta", "Station", "Codice", "Nome", "Forfait €", "Straordinari €", "Ore straordinario", "Supplementari €", "Ore supplementari", "Maggiorazioni €", "Voci"],
      righe: tutte.map((x) => [x.mese, x.station, x.codice, x.nome, x.forfait, x.straordinari, x.oreStraordinari, x.supplementari, x.oreSupplementari, x.maggiorazioni, x.voci.join("; ")]) };
  }
  if (f.vista === "assenze") {
    const a = diQui(await datiAssenze(anno));
    return { colonne: ["Codice", "Nome", "Station", "Assenza", "Giorni in calendario", "Ore in calendario", "Trattenuto €", "€ trattenuti per ora", "Atteso €", "Stima da recuperare €", "Segnale", "Buste con l'assenza in calendario", "Buste con la trattenuta"],
      righe: a.map((x) => [x.codice, x.nome, x.station, ASSENZE_NON_RETRIBUITE[x.famiglia].nome, x.giorni, x.ore, x.trattenuto, x.euroOra, x.atteso, x.mancante, x.segnale, x.mesiCalendario.join(", "), x.mesiTrattenuta.join(", ")]) };
  }
  if (f.vista === "anomalie") {
    // come nella pagina: nell'Excel vanno i casi ancora aperti, non quelli segnati come gestiti
    const [a, salvati] = await Promise.all([datiAnomalie(anno), statiCasi()]);
    const aperti = (xs: Anomalia[], c: ControlloCaso) => { const m = statoPerChiave(salvati, c); return diQui(xs).filter((x) => m[chiaveCaso.busta(x)]?.stato !== "GESTITO"); };
    const riga = (t: string, x: Anomalia) => [t, x.mese, x.gruppo, x.station, x.codice, x.nome, x.competenze, x.trattenute, x.netto, x.importo, x.cessatoIl, x.nota ?? (x.giorniA !== null && x.giorniB !== null ? `${x.giorniA} giorni di trasferta, ${x.giorniB} lavorati` : "")];
    return { colonne: ["Controllo", "Busta", "Gruppo", "Station", "Codice", "Nome", "Competenze €", "Trattenute €", "Netto €", "Importo della voce €", "Cessato il", "Nota"],
      righe: [...aperti(a.netto, "NETTO").map((x) => riga("Netto zero o negativo", x)), ...aperti(a.cessati, "CESSATI").map((x) => riga("Busta dopo la cessazione", x)), ...aperti(a.trasferte, "TRASFERTE").map((x) => riga("Trasferte più dei giorni lavorati", x))] };
  }
  if (f.vista === "malattia") {
    const [d, salvati] = await Promise.all([datiMalattiaPagata(anno), statiCasi()]);
    const m = statoPerChiave(salvati, "MALATTIA_LAVORATA");
    return { colonne: ["Nome", "Codice", "Station", "Mese di lavoro", "Busta", "Giorni", "Quanti giorni", "Ore in busta", "Giorni con consegne su Amazon", "Paga di quei giorni €"],
      righe: diQui(d?.casi ?? []).filter((x) => m[chiaveCaso.busta({ ...x, gruppo: "SIC" })]?.stato !== "GESTITO").map((x) => [x.nome, x.codice, x.station, x.meseLavoro, x.mese, giorniInParole(x.giorni), x.giorni.length, x.ore, x.consegne, x.euro]) };
  }
  if (f.vista === "carenza") {
    const c = diQui(await datiCarenza(anno));
    const gg = (d: string) => d.slice(5).split("-").reverse().join("/");
    return { colonne: ["Codice", "Nome", "Station", "Eventi di carenza", "Eventi contati dalla regola (a ridosso di un riposo, brevi)", "Eventi dal quarto in poi (data, % dovuta, % pagata, station)", "Giorni pagati pieni", "Giorni pagati ridotti", "Carenza piena €", "Carenza ridotta €", "Oltre la regola dove la riduzione è applicata (stima) €", "Varrebbe dove non è applicata (stima) €", "Da verificare"],
      righe: c.map((x) => [x.codice, x.nome, x.station, x.eventi, x.aRidosso, x.daRidurre.map((e) => `${gg(e.inizio)} ${e.percentuale}% dovuto ${e.pagata}% pagato ${e.station}`).join("; "), x.giorniPieni, x.giorniRidotti, x.pagatoPieno, x.pagatoRidotto, x.inPiu, x.potenziale, x.segnale ? "sì" : ""]) };
  }
  if (f.vista === "std") {
    const righe = diQui((await datiRottaStd(anno)).righe);
    return { colonne: ["Codice", "Nome", "Station", "Mesi", "Lordo buste €", "Costo agenzia attribuito €", "Giorni lavorati", "Costo per rotta €"],
      righe: righe.map((x) => [x.codice, x.nome, x.station, x.mesi, x.competenze, x.costo, x.giorni, x.costoRotta]) };
  }
  const gruppo = f.gruppo === "STD" ? "STD" : f.gruppo === "SIC" ? "SIC" : "";
  const t = diQui(await datiTrattenute(anno)).filter((x) => !gruppo || x.gruppo === gruppo);
  const tipi = Object.keys(TIPI_TRATTENUTA) as TipoTrattenuta[];
  return { colonne: ["Gruppo", "Station", "Codice", "Nome", ...tipi.map((k) => `${TIPI_TRATTENUTA[k]} €`), "Totale €", "Voci"],
    righe: t.map((x) => [x.gruppo, x.station, x.codice, x.nome, ...tipi.map((k) => x[k]), x.totale, x.voci.join("; ")]) };
}
