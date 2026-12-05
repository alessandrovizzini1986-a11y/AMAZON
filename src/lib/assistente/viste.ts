import "server-only";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { puoAprire } from "@/components/navModel";
import { intervalloMese, type Riga } from "@/domain/assistente";
import { situazioneConWind } from "@/domain/telefoni/censimento";
import { fineAnno, ultimiRatei, type Gruppo, type RateiCompleti } from "@/domain/personale/buste";
import { stimeSaldi } from "@/lib/personale/confronto";
import { valoriAssenze } from "@/lib/personale/ratei";
import { rolExfInScadenza } from "@/lib/personale/rolExf";

/** Situazione come nella pagina Telefoni e SIM: quella corretta a mano vince su quella calcolata dai file. */
async function manuali(tipo: "TEL" | "SIM") {
  return new Map((await db.situazioneManuale.findMany({ where: { tipo }, select: { chiave: true, situazione: true } })).map((m) => [m.chiave, m.situazione]));
}

/**
 * Catalogo dei dati che l'assistente può leggere: una "vista" per tipo di dato, con la pagina del sito che la mostra.
 * Chi non può aprire quella pagina non vede la vista (stesso controllo delle pagine). Solo letture, mai codici fiscali, PIN o PUK.
 */
export type Filtri = { station: string | null; mese: string | null; cerca: string | null };
export type Vista = {
  id: string;
  titolo: string;
  /** cosa contiene e come si usa: va nella descrizione dello strumento */
  descr: string;
  pagina: string;
  /** mesi disponibili, dal più recente (se la vista è per mese). Senza mese chiesto si usa il primo. */
  mesi?: () => Promise<string[]>;
  righe: (f: Filtri) => Promise<Riga[]>;
  /** colonne numeriche da sommare, e per quale colonna raggruppare i totali */
  somma?: string[];
  per?: string;
};

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const d = (v: Date | null | undefined) => (v ? v.toISOString().slice(0, 10) : null);
const like = (c: string | null) => (c ? { contains: c, mode: "insensitive" as const } : undefined);
const meseDi = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}`;
const distinti = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort().reverse().slice(0, 18);
const ultimiMesiDa = (date: Date[]) => distinti(date.map((x) => x.toISOString().slice(0, 7)));
const ST = (f: Filtri) => f.station ?? undefined;

export const VISTE: Vista[] = [
  // ── personale (Buste paga, Assenze): solo chi apre quelle pagine
  {
    id: "ferie_rol", titolo: "Ferie, ROL ed ex festività residui per persona", pagina: "/personale-buste",
    descr: "Saldo di ferie, ROL ed ex festività di ogni lavoratore come da busta paga (mese = mese della busta). Unità ferie: GG giorni o ORE. Per i totali usa le colonne *_positive/_positivi: contano solo i saldi positivi (un negativo vale zero) e tengono separate le ferie in giorni (ferie_positive_gg) e in ore (ferie_positive_ore), come la pagina Buste paga; ferie_residue, rol_residui_ore ed exfest_residue_ore sono le somme con i negativi; saldi_negativi conta quanti saldi sotto zero. I totali per station sono calcolati dal sito su tutte le righe, anche quelle non mostrate. Filtri: station, mese, cerca (nome).",
    mesi: async () => distinti((await db.personaleRateiPersona.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleRateiPersona.findMany({ where: { mese: f.mese!, station: ST(f), nome: like(f.cerca) }, orderBy: [{ station: "asc" }, { nome: "asc" }] }))
      .map((r) => {
        // i totali per station contano solo i saldi positivi (un negativo vale zero) e tengono separate ferie in giorni e in ore
        const pos = (v: number | null) => (v !== null && v > 0 ? v : 0);
        return {
          station: r.station, gruppo: r.gruppo, nome: r.nome, qualifica: r.qualifica, unita_ferie: r.ferieUnita, ferie_residue: r.ferieSaldo, ferie_maturate: r.ferieMatur, ferie_godute: r.ferieGoduto,
          rol_residui_ore: r.rolSaldo, rol_goduti_ore: r.rolGoduto, exfest_residue_ore: r.exfestSaldo,
          ferie_positive_gg: r.ferieUnita === "GG" ? pos(r.ferieSaldo) : 0, ferie_positive_ore: r.ferieUnita === "ORE" ? pos(r.ferieSaldo) : 0,
          rol_positivi_ore: pos(r.rolSaldo), exfest_positive_ore: pos(r.exfestSaldo),
          saldi_negativi: [(r.ferieSaldo ?? 0) < 0, (r.rolSaldo ?? 0) < 0, (r.exfestSaldo ?? 0) < 0].filter(Boolean).length,
        };
      }),
    somma: ["ferie_positive_gg", "ferie_positive_ore", "rol_positivi_ore", "exfest_positive_ore", "saldi_negativi", "ferie_residue", "rol_residui_ore", "exfest_residue_ore"], per: "station",
  },
  {
    id: "ferie_fine_anno", titolo: "Ferie, ROL ed ex festività: maturato al mese e proiezione al 31/12", pagina: "/personale-buste",
    descr: "Per ogni lavoratore (SIC Amazon e GLS, ultima busta disponibile): saldo di oggi (stima con il tracking del mese se c'è, altrimenti busta), quanto matura al mese (media dell'aumento del maturato in busta negli ultimi 3 mesi dell'anno: è la regola del suo contratto e part-time), saldo previsto al 31/12 = oggi + maturato × mesi che mancano, e valore in euro al 31/12 (costo unitario dall'anagrafica CDL; solo SIC Amazon). Ferie in giorni (gg) per i SIC Amazon, in ore per gli altri; ROL ed ex festività in ore. null nel maturato = una sola busta nell'anno: al 31/12 vale il saldo di oggi. Usala per 'quante ferie avrà a fine anno X', 'quanto matura al mese', 'quanto vale il residuo'. Filtri: station, cerca (nome).",
    righe: async (f) => {
      const tutti = (await db.personaleRateiPersona.findMany({ where: { station: ST(f) } })).map((x) => ({ ...x, gruppo: x.gruppo as Gruppo, ferieUnita: x.ferieUnita as "GG" | "ORE" })) as RateiCompleti[];
      const ultime = ultimiRatei(tutti).filter((x) => !f.cerca || x.nome.toLowerCase().includes(f.cerca.toLowerCase()));
      const [stime, valori] = await Promise.all([stimeSaldi(ultime), valoriAssenze(ultime)]);
      const fa = fineAnno(tutti, ultime, stime);
      const r1 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
      return ultime.sort((a, b) => a.station.localeCompare(b.station) || a.nome.localeCompare(b.nome)).map((u) => {
        const k = `${u.station}|${u.gruppo}|${u.codice}`, x = fa[k], v = valori[k];
        const fin = (c: "ferie" | "rol" | "exfest") => Math.max(0, x?.[c].fineAnno ?? x?.[c].oggi ?? 0);
        return {
          station: u.station, gruppo: u.gruppo, persona: u.nome, qualifica: u.qualifica, busta_di: u.mese, oggi_da: x?.stimato ? "stima con il tracking" : "busta", mesi_che_mancano: x?.mesiMancanti ?? null, unita_ferie: u.ferieUnita,
          ferie_oggi: r1(x?.ferie.oggi ?? null), ferie_maturate_al_mese: r1(x?.ferie.mensile ?? null), ferie_al_31_12: r1(x?.ferie.fineAnno ?? null),
          rol_oggi_h: r1(x?.rol.oggi ?? null), rol_al_mese_h: r1(x?.rol.mensile ?? null), rol_al_31_12_h: r1(x?.rol.fineAnno ?? null),
          exfest_oggi_h: r1(x?.exfest.oggi ?? null), exfest_al_mese_h: r1(x?.exfest.mensile ?? null), exfest_al_31_12_h: r1(x?.exfest.fineAnno ?? null),
          valore_al_31_12_eur: v ? Math.round(fin("ferie") * v.ferieGg + fin("rol") * v.rolH + fin("exfest") * v.exfH) : null,
        };
      });
    },
    somma: ["ferie_al_31_12", "rol_al_31_12_h", "exfest_al_31_12_h", "valore_al_31_12_eur"], per: "station",
  },
  {
    id: "rol_exf_da_godere", titolo: "ROL ed ex festività da far godere entro il 31 marzo", pagina: "/personale-buste",
    descr: "Da dicembre a marzo: chi (SIC) ha ancora ROL o ex festività dell'anno da godere entro il 31/03; quelli rimasti si pagano nella busta di aprile (paga del 27 aprile, LUL di marzo). Fino alla busta di dicembre è il residuo previsto al 31/12, da gennaio il saldo in busta meno il maturato del nuovo anno. Ore, valore in euro (SIC Amazon) e ore da programmare al mese fino a marzo. Fuori da dicembre–marzo è vuota. Filtri: station, cerca (nome).",
    righe: async (f) => {
      const r = await rolExfInScadenza();
      if (!r) return [];
      const mesi = Math.max(1, r.mesiRestanti);
      return r.persone.filter((p) => (!f.station || p.station === f.station) && (!f.cerca || p.nome.toLowerCase().includes(f.cerca.toLowerCase())))
        .map((p) => ({ station: p.station, persona: p.nome, qualifica: p.qualifica, rol_h: p.rol, exfest_h: p.exfest, totale_h: Math.round((p.rol + p.exfest) * 100) / 100, al_mese_fino_a_marzo_h: Math.round(((p.rol + p.exfest) / mesi) * 100) / 100, valore_eur: p.valore, scadenza: r.scadenza, da: p.fonte }));
    },
    somma: ["rol_h", "exfest_h", "totale_h", "valore_eur"], per: "station",
  },
  {
    id: "assenze_persone", titolo: "Giorni lavorati, malattia, infortunio e altre assenze per persona", pagina: "/personale-assenze",
    descr: "Dal calendario della busta (mese = mese di lavoro). Filtri: station, mese, cerca (nome).",
    mesi: async () => distinti((await db.personaleAssenzaPersona.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleAssenzaPersona.findMany({ where: { mese: f.mese!, station: ST(f), nome: like(f.cerca) }, orderBy: [{ station: "asc" }, { nome: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, nome: r.nome, gg_lavorati: r.ggLavorati, gg_malattia: r.ggMalattia, gg_infortunio: r.ggInfortunio, gg_altre_assenze: r.ggAltre, di_cui_ingiustificate: r.ggIngiustificate, di_cui_non_retribuite: r.ggNonRetribuite })),
    somma: ["gg_lavorati", "gg_malattia", "gg_infortunio", "gg_altre_assenze"], per: "station",
  },
  {
    id: "assenze_station", titolo: "Riepilogo del mese per station: teste, rotte, assenze, ferie", pagina: "/personale-assenze",
    descr: "Per station e gruppo (SIC/STD): persone in busta, giornate di consegna, giorni lavorati, malattia, infortunio, ferie, ROL. Filtri: station, mese.",
    mesi: async () => distinti((await db.personaleMese.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleMese.findMany({ where: { mese: f.mese!, station: ST(f) }, orderBy: [{ station: "asc" }, { gruppo: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, teste: r.teste, rotte: r.rotte, gg_lavorati: r.ggLavorati, gg_malattia: r.ggMalattia, gg_infortunio: r.ggInfortunio, gg_altre: r.ggAltre, gg_ferie: r.ggFerie, gg_rol: r.ggRol, persone_in_malattia: r.persMalattia, persone_infortunate: r.persInfortunio })),
    somma: ["teste", "rotte", "gg_lavorati", "gg_malattia", "gg_infortunio", "gg_ferie"], per: "station",
  },
  {
    id: "buste_costo", titolo: "Costo delle buste paga per station", pagina: "/personale-buste",
    descr: "Per station e gruppo: teste, lordo, TFR, imponibile INPS (mese = mese della busta). Filtri: station, mese.",
    mesi: async () => distinti((await db.personaleBustaMese.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleBustaMese.findMany({ where: { mese: f.mese!, station: ST(f) }, orderBy: [{ station: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, teste: r.teste, lordo_eur: r.lordo, tfr_eur: r.tfr, imponibile_inps_eur: r.impInps })),
    somma: ["teste", "lordo_eur", "tfr_eur"], per: "station",
  },
  {
    id: "buste_voci", titolo: "Voci delle buste per station (straordinari, trasferte, indennità…)", pagina: "/personale-buste",
    descr: "Importi, ore e persone per categoria e voce di busta. Categorie: RETRIBUZIONE, MENSILITA, STRAORDINARI, MAGGIORAZIONI, TRASFERTE, INDENNITA, PREMI, FESTIVITA, MALATTIA_AZIENDA, ANTICIPI. Filtri: station, mese, cerca (categoria o voce).",
    mesi: async () => distinti((await db.personaleBustaVoce.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleBustaVoce.findMany({ where: { mese: f.mese!, station: ST(f), ...(f.cerca ? { OR: [{ categoria: like(f.cerca.toUpperCase()) }, { voce: like(f.cerca) }] } : {}) }, orderBy: [{ station: "asc" }, { categoria: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, categoria: r.categoria, voce: r.voce, importo_eur: r.importo, ore: r.ore, persone: r.persone })),
    somma: ["importo_eur", "ore"], per: "station",
  },
  {
    id: "ore_persone_busta", titolo: "Ore lavorate e straordinari per persona (busta)", pagina: "/personale-buste",
    descr: "Ore lavorate, giorni, ore di straordinario/supplementare e maggiorazioni di ogni lavoratore in busta. Filtri: station, mese, cerca (nome).",
    mesi: async () => distinti((await db.personaleOrePersona.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleOrePersona.findMany({ where: { mese: f.mese!, station: ST(f), nome: like(f.cerca) }, orderBy: [{ station: "asc" }, { nome: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, nome: r.nome, qualifica: r.qualifica, ore_lavorate: r.oreLav, gg_lavorati: r.ggLav, ore_straordinario: r.oreStr, ore_maggiorazione: r.oreMagg })),
    somma: ["ore_lavorate", "ore_straordinario"], per: "station",
  },
  {
    id: "addebiti", titolo: "Multe, danni e disciplinari addebitati in busta", pagina: "/personale-buste",
    descr: "Addebiti ai lavoratori in busta (tipo MULTA, DANNO, DISCIPLINARE). Filtri: station, mese, cerca (nome).",
    mesi: async () => distinti((await db.personaleAddebito.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.personaleAddebito.findMany({ where: { mese: f.mese!, station: ST(f), nome: like(f.cerca) }, orderBy: [{ station: "asc" }, { nome: "asc" }] }))
      .map((r) => ({ station: r.station, nome: r.nome, tipo: r.tipo, voce: r.voce, importo_eur: r.importo })),
    somma: ["importo_eur"], per: "station",
  },
  {
    id: "organico", titolo: "Organico HR: chi lavora in ogni station", pagina: "/personale-buste",
    descr: "Persone dell'ultimo file HR (mese = versione del file): mansione, contratto, part-time, assunzione, cessazione, scadenza del tempo determinato. Filtri: station, mese, cerca (cognome o nome).",
    mesi: async () => distinti((await db.organicoPersona.findMany({ distinct: ["versione"], select: { versione: true } })).map((r) => r.versione)),
    righe: async (f) => (await db.organicoPersona.findMany({
      where: { versione: f.mese!, station: ST(f), ...(f.cerca ? { OR: [{ cognome: like(f.cerca) }, { nome: like(f.cerca) }] } : {}) },
      select: { station: true, cognome: true, nome: true, mansione: true, tipoContratto: true, pctPt: true, dataAssunzione: true, dataCessazione: true, scadenzaTd: true },
      orderBy: [{ station: "asc" }, { cognome: "asc" }],
    })).map((r) => ({ station: r.station, persona: `${r.cognome} ${r.nome}`, mansione: r.mansione, contratto: r.tipoContratto, part_time_pct: r.pctPt || null, assunto_il: d(r.dataAssunzione), cessato_il: d(r.dataCessazione), scadenza_td: d(r.scadenzaTd) })),
    per: "station",
  },
  {
    id: "organico_std", titolo: "Somministrati STD dal file dell'agenzia (Query STD-SL)", pagina: "/personale-buste",
    descr: "Contratti di somministrazione di Amazon (per station) e GLS delivery Bologna (station GLS), dall'ultimo file dell'agenzia del mese: mansione, orario, inizio, prima fine, proroghe, fine attuale, motivo di uscita, costo orario (colonna Costo = ora ordinaria fatturata nell'ADIT) e tariffa (colonna Tariffa del file, circa l'8% più alta: non è quella dell'ADIT). fine 2078 = indeterminato con l'agenzia. Filtri: station, mese (del file), cerca (cognome o nome).",
    mesi: async () => distinti((await db.stdContratto.findMany({ distinct: ["versione"], select: { versione: true } })).map((r) => r.versione.slice(0, 7))),
    righe: async (f) => {
      const v = await db.stdContratto.findFirst({ where: { versione: { startsWith: f.mese! } }, orderBy: { versione: "desc" }, select: { versione: true } });
      if (!v) return [];
      return (await db.stdContratto.findMany({
        where: { versione: v.versione, station: ST(f), ...(f.cerca ? { OR: [{ cognome: like(f.cerca) }, { nome: like(f.cerca) }] } : {}) },
        orderBy: [{ station: "asc" }, { cognome: "asc" }],
      })).map((r) => ({ file_al: r.versione, station: r.station === "PIU_STATION" ? r.stationFile : r.station, persona: `${r.cognome} ${r.nome}`, mansione: r.mansione, orario: r.ftPt === "FT" ? "tempo pieno" : `${r.pctPt ?? ""}%`, ore_settimana: r.oreSettimana, inizio: r.dataInizio, prima_fine: r.primaFine, proroghe: r.numProroghe, fine: r.dataRealeFine, uscito: r.motivoCessazione, tipo: r.tipoContratto, costo_eur_ora: r.costoOrario, tariffa_file_eur_ora: r.tariffa }));
    },
    per: "station",
  },
  // ── presenze
  {
    id: "presenze_anomalie", titolo: "Anomalie del controllo presenze (richieste agli Ops)", pagina: "/presenze",
    descr: "Le anomalie trovate dai controlli tracking/Amazon/Zucchetti, con lo stato (aperta, risolta…). Filtri: station, mese, cerca (driver).",
    mesi: async () => distinti((await db.presenzeRichiesta.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.presenzeRichiesta.findMany({ where: { mese: f.mese!, station: ST(f), driver: like(f.cerca) }, orderBy: [{ station: "asc" }, { driver: "asc" }], take: 400 }))
      .map((r) => ({ station: r.station, driver: r.driver, tipo: r.tipo, periodo: r.periodo, anomalia: r.breve ?? r.testo.slice(0, 160), stato: r.stato, nota: r.nota })),
    per: "stato",
  },
  {
    id: "presenze_controlli", titolo: "Controlli presenze eseguiti", pagina: "/presenze",
    descr: "Controlli settimanali e di fine mese salvati: chi li ha fatti, quando, periodo, numero di alert. Filtri: station, mese (del periodo).",
    mesi: async () => ultimiMesiDa((await db.presenzeRun.findMany({ select: { periodoDa: true }, orderBy: { periodoDa: "desc" }, take: 300 })).map((r) => r.periodoDa)),
    righe: async (f) => (await db.presenzeRun.findMany({ where: { periodoDa: intervalloMese(f.mese!), ...(f.station ? { station: f.station } : {}) }, orderBy: { eseguitoIl: "desc" }, take: 100 }))
      .map((r) => ({ tipo: r.tipo, station: r.station ?? "tutte", dal: d(r.periodoDa), al: d(r.periodoA), eseguito_da: r.eseguitoDa, eseguito_il: d(r.eseguitoIl), alert: r.nAlert })),
  },
  {
    id: "ore_tracking", titolo: "Ore del tracking per persona (fine mese)", pagina: "/presenze",
    descr: "Ore di lavoro, straordinari, ferie, ROL, malattia dal tracking del mese, salvate con Presenze → Fine mese. Filtri: station, mese, cerca (nome).",
    mesi: async () => distinti((await db.trackingPersonaMese.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.trackingPersonaMese.findMany({ where: { mese: f.mese!, station: ST(f), nome: like(f.cerca) }, orderBy: [{ station: "asc" }, { nome: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, nome: r.nome, contratto: r.contratto, ore_lavoro: r.oreLavoro, ore_straord: r.oreStraord, ore_suppl: r.oreSuppl, gg_ferie: r.ggFerie, ore_rol: r.oreRol, ore_malattia: r.oreMalattia, ore_infortunio: r.oreInfortunio })),
    somma: ["ore_lavoro", "ore_straord", "gg_ferie"], per: "station",
  },
  // ── costi
  {
    id: "costi_stima", titolo: "Stima del costo del personale (ultima salvata del mese)", pagina: "/costi",
    descr: "Stima salvata in Costi (metà o fine mese) per popolazione (SIC/STD/GLS…), station e voce. Filtri: station, mese, cerca (voce).",
    mesi: async () => distinti((await db.stimaCosti.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => {
      const tutte = await db.stimaCosti.findMany({ where: { mese: f.mese!, station: ST(f), voce: like(f.cerca) }, orderBy: [{ creataIl: "desc" }] });
      const ultima = new Map<string, number>();
      for (const r of tutte) if (!ultima.has(r.popolazione)) ultima.set(r.popolazione, r.creataIl.getTime());
      return tutte.filter((r) => r.creataIl.getTime() === ultima.get(r.popolazione))
        .map((r) => ({ popolazione: r.popolazione, station: r.station, voce: r.voce, quantita: n(r.quantita), tariffa: n(r.tariffa), importo_eur: n(r.importo), salvata_il: d(r.creataIl) }));
    },
    somma: ["importo_eur"], per: "station",
  },
  {
    id: "costi_consuntivo", titolo: "Costi consuntivi per station (ADIT e altri)", pagina: "/costi",
    descr: "Costi veri caricati in Costi → Consuntivo, per DS (station) e voce. Filtri: station, mese.",
    mesi: async () => distinti((await db.costoConsuntivo.findMany({ distinct: ["anno", "mese"], select: { anno: true, mese: true } })).map((r) => meseDi(r.anno, r.mese))),
    righe: async (f) => { const [a, m] = f.mese!.split("-").map(Number); return (await db.costoConsuntivo.findMany({ where: { anno: a, mese: m, ds: ST(f) }, orderBy: [{ ds: "asc" }, { voce: "asc" }] })).map((r) => ({ station: r.ds, voce: r.voce, importo_eur: n(r.importo), fonte: r.fonte })); },
    somma: ["importo_eur"], per: "station",
  },
  {
    id: "payroll_amazon", titolo: "Report payroll Amazon (costo vero per station e componente)", pagina: "/costi/consuntivo",
    descr: "Report 'Costi del personale PS' (CDC Amazon) sommato per station e componente. Mese = mese paga. Filtri: station, mese.",
    mesi: async () => distinti((await db.payrollRiga.findMany({ distinct: ["mesePaga"], select: { mesePaga: true } })).map((r) => r.mesePaga)),
    righe: async (f) => (await db.payrollRiga.groupBy({ by: ["station", "componente"], where: { mesePaga: f.mese!, ...(f.station ? { station: f.station } : {}) }, _sum: { importo: true }, _count: { matr: true } }))
      .map((r) => ({ station: r.station ?? "senza station", componente: r.componente, importo_eur: n(r._sum.importo), righe: r._count.matr })).sort((a, b) => String(a.station).localeCompare(String(b.station))),
    somma: ["importo_eur"], per: "station",
  },
  {
    id: "payroll_gls", titolo: "Report payroll GLS per componente", pagina: "/costi/gls",
    descr: "Report 'Costi del personale PS' (CDC GLS) sommato per componente. Mese = mese paga. Filtri: mese.",
    mesi: async () => distinti((await db.payrollGlsRiga.findMany({ distinct: ["mesePaga"], select: { mesePaga: true } })).map((r) => r.mesePaga)),
    righe: async (f) => (await db.payrollGlsRiga.groupBy({ by: ["componente"], where: { mesePaga: f.mese! }, _sum: { importo: true }, _count: { matr: true } }))
      .map((r) => ({ componente: r.componente, importo_eur: n(r._sum.importo), righe: r._count.matr })),
    somma: ["importo_eur"],
  },
  // ── Amazon: fatture e forecast
  {
    id: "fatture_amazon", titolo: "Fatture e note di credito Amazon", pagina: "/fatture-amazon",
    descr: "Fatture importate: numero, DS, tipo, data, periodo, importo dovuto. Mese = mese della data fattura. Filtri: station (DS), mese, cerca (numero).",
    mesi: async () => ultimiMesiDa((await db.amazonInvoice.findMany({ select: { dataFattura: true }, orderBy: { dataFattura: "desc" }, take: 400 })).map((r) => r.dataFattura)),
    righe: async (f) => (await db.amazonInvoice.findMany({ where: { dataFattura: intervalloMese(f.mese!), ds: ST(f), numero: like(f.cerca) }, orderBy: [{ ds: "asc" }, { dataFattura: "asc" }] }))
      .map((r) => ({ numero: r.numero, ds: r.ds, tipo: r.tipo, data: d(r.dataFattura), dal: d(r.periodoDa), al: d(r.periodoA), importo_dovuto_eur: n(r.importoDovuto), righe: r.nRighe })),
    somma: ["importo_dovuto_eur"], per: "ds",
  },
  {
    id: "fatturato", titolo: "Fatturato Amazon per DS e classe di servizio", pagina: "/fatture-amazon/fatturato",
    descr: "Righe delle fatture sommate per DS e classe (rotte, km, rimborsi…), per il mese di competenza. Filtri: station (DS), mese.",
    mesi: async () => distinti((await db.amazonInvoiceLine.findMany({ distinct: ["anno", "mese"], select: { anno: true, mese: true } })).map((r) => meseDi(r.anno, r.mese))),
    righe: async (f) => { const [a, m] = f.mese!.split("-").map(Number); return (await db.amazonInvoiceLine.groupBy({ by: ["ds", "classe"], where: { anno: a, mese: m, ds: ST(f) }, _sum: { totale: true, quantita: true } })).map((r) => ({ ds: r.ds, classe: r.classe, quantita: r._sum.quantita, totale_eur: n(r._sum.totale) })).sort((x, y) => x.ds.localeCompare(y.ds)); },
    somma: ["totale_eur"], per: "ds",
  },
  {
    id: "forecast", titolo: "Forecast rotte Amazon (ultimo file caricato)", pagina: "/fatture-amazon/forecast",
    descr: "Rotte previste per station, settimana e tipo di servizio dall'ultimo forecast caricato (per linea ND e SD). Mese = mese delle date. Filtri: station, mese.",
    mesi: async () => ultimiMesiDa((await db.forecastRoute.findMany({ select: { data: true }, orderBy: { data: "desc" }, take: 2000 })).map((r) => r.data)),
    righe: async (f) => {
      // l'ultimo file di ogni linea (ND e SD) che copre il mese: i file vecchi restano in archivio ma non si sommano
      const files = await db.forecastFile.findMany({ where: { righe: { some: { data: intervalloMese(f.mese!) } } }, orderBy: { caricatoIl: "desc" }, select: { id: true, linea: true } });
      const ultimi = [...new Map(files.reverse().map((x) => [x.linea, x.id])).values()];
      const where = { data: intervalloMese(f.mese!), station: ST(f), fileId: { in: ultimi } };
      return (await db.forecastRoute.groupBy({ by: ["station", "week", "serviceType"], where, _sum: { routes: true } }))
        .map((r) => ({ station: r.station, settimana: r.week, servizio: r.serviceType, rotte: r._sum.routes })).sort((x, y) => x.station.localeCompare(y.station) || x.settimana - y.settimana);
    },
    somma: ["rotte"], per: "station",
  },
  // ── spese dei mezzi
  {
    id: "carburante_q8", titolo: "Rifornimenti Q8 per station (o per targa)", pagina: "/carburante-telepass",
    descr: "Rifornimenti con le fuel card Q8: senza 'cerca' somma per station (litri, euro, rifornimenti); con 'cerca' = targa o carta mostra i singoli rifornimenti. Filtri: station, mese, cerca.",
    mesi: async () => distinti((await db.q8Transazione.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => {
      if (f.cerca) return (await db.q8Transazione.findMany({ where: { mese: f.mese!, station: ST(f), OR: [{ targaQ8: like(f.cerca) }, { identificativo: like(f.cerca) }] }, orderBy: [{ giorno: "asc" }, { ora: "asc" }], take: 300 }))
        .map((r) => ({ giorno: r.giorno, ora: r.ora, station: r.station, targa: r.targaQ8, prodotto: r.prodotto, litri: r.litri, importo_eur: r.importo, impianto: r.citta, km: r.km }));
      return (await db.q8Transazione.groupBy({ by: ["station"], where: { mese: f.mese!, station: ST(f) }, _sum: { litri: true, importo: true }, _count: { id: true } }))
        .map((r) => ({ station: r.station ?? "senza station", rifornimenti: r._count.id, litri: r._sum.litri, importo_eur: r._sum.importo }));
    },
    somma: ["litri", "importo_eur"],
  },
  {
    id: "telepass_q8_mese", titolo: "Totali Telepass e Q8 elaborati del mese per station", pagina: "/carburante-telepass",
    descr: "Totali per station dell'ultima elaborazione Telepass e Q8 del mese (quella da cui esce l'Excel). Filtri: station, mese.",
    mesi: async () => distinti([...(await db.telepassRun.findMany({ select: { anno: true, mese: true } })), ...(await db.q8Run.findMany({ select: { anno: true, mese: true } }))].map((r) => meseDi(r.anno, r.mese))),
    righe: async (f) => {
      const [a, m] = f.mese!.split("-").map(Number);
      const tp = await db.telepassRun.findFirst({ where: { anno: a, mese: m }, orderBy: { eseguitoIl: "desc" } });
      const q8 = await db.q8Run.findFirst({ where: { anno: a, mese: m }, orderBy: { eseguitoIl: "desc" } });
      const tot = (j: unknown) => Object.fromEntries(Object.entries((j ?? {}) as Record<string, unknown>).map(([s, v]) => [s, Math.abs(typeof v === "number" ? v : Object.values((v ?? {}) as Record<string, unknown>).reduce<number>((x, y) => x + (typeof y === "number" ? y : 0), 0))]));
      const t = tot(tp?.totaliJson), q = tot(q8?.totaliJson);
      return [...new Set([...Object.keys(t), ...Object.keys(q)])].filter((s) => !f.station || s === f.station).sort()
        .map((s) => ({ station: s, telepass_eur: t[s] ?? null, q8_eur: q[s] ?? null, file_telepass: tp?.nomeFile ?? null, file_q8: q8?.nomeFile ?? null }));
    },
    somma: ["telepass_eur", "q8_eur"],
  },
  {
    id: "rmpp", titolo: "Soste e rimozioni RMPP per targa", pagina: "/carburante-telepass",
    descr: "Rapporti RMPP del mese: targa, station, classe, entrata e uscita, importo dovuto. Filtri: station, mese, cerca (targa).",
    mesi: async () => distinti((await db.rmppRiga.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.rmppRiga.findMany({ where: { mese: f.mese!, station: ST(f), targa: like(f.cerca) }, orderBy: [{ ordine: "asc" }] }))
      .map((r) => ({ data: r.data, rapporto: r.rapporto, targa: r.targa, station: r.station, classe: r.classe, entrata: `${r.entrata} ${r.oraEntrata}`, uscita: `${r.uscita} ${r.oraUscita}`, dovuto_eur: n(r.dovuto) })),
    somma: ["dovuto_eur"], per: "station",
  },
  {
    id: "ztl", titolo: "Permessi ZTL (Rimini, Cesena)", pagina: "/carburante-telepass",
    descr: "Permessi ZTL caricati: targa, ZTL, dal–al, importo. Filtri: cerca (targa). Il mese filtra la data di richiesta.",
    righe: async (f) => (await db.ztlPermesso.findMany({ where: { targa: like(f.cerca), ...(f.mese ? { richiesta: { startsWith: f.mese } } : {}) }, orderBy: [{ richiesta: "desc" }], take: 300 }))
      .map((r) => ({ ztl: r.ztl, targa: r.targa, richiesta: r.richiesta, dal: r.dal, al: r.al, importo_eur: n(r.importo) })),
    somma: ["importo_eur"],
  },
  // ── flotta
  {
    id: "danni", titolo: "Danni ai mezzi", pagina: "/vehicles",
    descr: "Danni registrati: targa, station, data, tipo, responsabilità, costo stimato, chiuso sì/no. Mese = mese della data. Filtri: station, mese, cerca (targa).",
    mesi: async () => ultimiMesiDa((await db.damage.findMany({ select: { data: true }, orderBy: { data: "desc" }, take: 500 })).map((r) => r.data)),
    righe: async (f) => (await db.damage.findMany({ where: { data: intervalloMese(f.mese!), vehicle: { ...(f.station ? { station: { code: f.station } } : {}), ...(f.cerca ? { targa: like(f.cerca.toUpperCase()) } : {}) } }, include: { vehicle: { select: { targa: true, station: { select: { code: true } } } } }, orderBy: { data: "asc" } }))
      .map((r) => ({ data: d(r.data), targa: r.vehicle.targa, station: r.vehicle.station.code, tipo: r.tipo, descrizione: r.descrizione, responsabilita: r.responsabilita, costo_stimato_eur: n(r.costoStimato), chiuso: r.chiuso ? "sì" : "no" })),
    somma: ["costo_stimato_eur"], per: "station",
  },
  {
    id: "manutenzioni", titolo: "Interventi in officina (tagliandi, riparazioni)", pagina: "/officine",
    descr: "Interventi registrati: targa, station, data, tipo, officina, km, costo. Mese = mese dell'intervento. Filtri: station, mese, cerca (targa).",
    mesi: async () => ultimiMesiDa((await db.serviceRecord.findMany({ select: { data: true }, orderBy: { data: "desc" }, take: 500 })).map((r) => r.data)),
    righe: async (f) => (await db.serviceRecord.findMany({ where: { data: intervalloMese(f.mese!), vehicle: { ...(f.station ? { station: { code: f.station } } : {}), ...(f.cerca ? { targa: like(f.cerca.toUpperCase()) } : {}) } }, include: { vehicle: { select: { targa: true, station: { select: { code: true } } } } }, orderBy: { data: "asc" } }))
      .map((r) => ({ data: d(r.data), targa: r.vehicle.targa, station: r.vehicle.station.code, tipo: r.tipo, officina: r.officina, km: r.kmIntervento, costo_eur: n(r.costo), descrizione: r.descrizione })),
    somma: ["costo_eur"], per: "station",
  },
  {
    id: "scadenze_mezzi", titolo: "Scadenze dei mezzi nel mese (revisione, tagliando, fine contratto)", pagina: "/vehicles",
    descr: "Mezzi non dismessi con revisione, tagliando o fine contratto nel mese indicato (senza mese: il mese in corso). Filtri: station, mese.",
    righe: async (f) => {
      const m = f.mese ?? new Date().toISOString().slice(0, 7), r0 = intervalloMese(m);
      const vs = await db.vehicle.findMany({ where: { stato: { not: "DISMESSO" }, ...(f.station ? { station: { code: f.station } } : {}), OR: [{ prossimaRevisione: r0 }, { prossimoTagliandoData: r0 }, { contrattoDataFine: r0 }] }, select: { targa: true, modello: true, leasingCompany: true, prossimaRevisione: true, prossimoTagliandoData: true, contrattoDataFine: true, station: { select: { code: true } } }, orderBy: { targa: "asc" } });
      const dentro = (x: Date | null) => !!x && x >= r0.gte && x < r0.lt;
      return vs.map((v) => ({ targa: v.targa, station: v.station.code, modello: v.modello, noleggiatore: v.leasingCompany, revisione: dentro(v.prossimaRevisione) ? d(v.prossimaRevisione) : null, tagliando: dentro(v.prossimoTagliandoData) ? d(v.prossimoTagliandoData) : null, fine_contratto: dentro(v.contrattoDataFine) ? d(v.contrattoDataFine) : null }));
    },
    per: "station",
  },
  {
    id: "sostitutivi", titolo: "Pratiche mezzi sostitutivi (fermo in officina)", pagina: "/vehicles",
    descr: "Pratiche di sostituzione: targa, motivo, ingresso in officina, centro, stato, giorni scoperti, storno. Filtri: station, cerca (targa). Senza mese: le pratiche non chiuse.",
    righe: async (f) => (await db.replacementCase.findMany({
      where: { ...(f.mese ? { dataIngressoOfficina: intervalloMese(f.mese) } : { stato: { not: "CHIUSA" as const } }), vehicle: { ...(f.station ? { station: { code: f.station } } : {}), ...(f.cerca ? { targa: like(f.cerca.toUpperCase()) } : {}) } },
      include: { vehicle: { select: { targa: true, station: { select: { code: true } } } } }, orderBy: { dataIngressoOfficina: "desc" }, take: 200,
    })).map((r) => ({ targa: r.vehicle.targa, station: r.vehicle.station.code, motivo: r.motivo, ingresso_officina: d(r.dataIngressoOfficina), centro: r.centroConvenzionato, stato: r.stato, giorni_scoperti: r.giorniScoperti, storno_eur: n(r.importoStorno) })),
  },
  {
    id: "furgoni_in_arrivo", titolo: "Ordini di furgoni ai noleggiatori", pagina: "/orders",
    descr: "Ordini: fornitore, appalto, riferimento, targa, stato del fornitore, consegna prevista, modello, punto di ritiro. Filtri: cerca (targa, fornitore o modello).",
    righe: async (f) => (await db.fleetOrder.findMany({ where: f.cerca ? { OR: [{ targa: like(f.cerca) }, { fornitore: like(f.cerca) }, { modello: like(f.cerca) }] } : {}, orderBy: [{ previstaConsegna: "asc" }], take: 200 }))
      .map((r) => ({ fornitore: r.fornitore, appalto: r.appalto, ordine: r.refOrdine, targa: r.targa, stato: r.statoFornitore, consegna_prevista: d(r.previstaConsegna), ritiro: d(r.dataRitiro), modello: [r.marchio, r.modello].filter(Boolean).join(" ") || null, punto_ritiro: r.puntoRitiro })),
    per: "stato",
  },
  {
    id: "costo_flotta", titolo: "Costo della flotta per mese (canoni per noleggiatore)", pagina: "/dashboard",
    descr: "Canoni del mese per appalto (Amazon, GLS…) e compagnia di noleggio, con il numero di mezzi. Filtri: mese.",
    mesi: async () => distinti((await db.flottaCostoMese.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.flottaCostoMese.findMany({ where: { mese: f.mese! }, orderBy: [{ appalto: "asc" }, { compagnia: "asc" }] }))
      .map((r) => ({ appalto: r.appalto, compagnia: r.compagnia, mezzi: r.mezzi, canone_eur: n(r.canone), fonte: r.fonte })),
    somma: ["mezzi", "canone_eur"], per: "appalto",
  },
  {
    id: "telematica_km", titolo: "Chilometri e uso dei furgoni (telematica)", pagina: "/telematica/mese",
    descr: "Dalla telematica: senza 'cerca' somma per targa del mese (km, giorni di uso, litri); con 'cerca' = targa mostra giorno per giorno (km, ore di guida, autista). Filtri: mese, cerca.",
    mesi: async () => distinti((await db.telematicaGiorno.findMany({ select: { giorno: true }, orderBy: { giorno: "desc" }, take: 3000 })).map((r) => r.giorno.slice(0, 7))),
    righe: async (f) => {
      if (f.cerca) return (await db.telematicaGiorno.findMany({ where: { giorno: { startsWith: f.mese! }, targa: like(f.cerca.toUpperCase()) }, orderBy: { giorno: "asc" } }))
        .map((r) => ({ giorno: r.giorno, targa: r.targa, km: Math.round(r.km), ore_guida: +(r.guidaSec / 3600).toFixed(1), soste: r.soste, litri: r.litri, autista: r.autista }));
      return (await db.telematicaGiorno.groupBy({ by: ["targa"], where: { giorno: { startsWith: f.mese! }, km: { gte: 1 } }, _sum: { km: true, litri: true }, _count: { giorno: true } }))
        .map((r) => ({ targa: r.targa, km: Math.round(r._sum.km ?? 0), giorni_usato: r._count.giorno, litri: r._sum.litri })).sort((a, b) => b.km - a.km);
    },
    somma: ["km", "giorni_usato"],
  },
  // ── strumenti
  {
    id: "telefoni", titolo: "Telefoni aziendali", pagina: "/telefoni",
    descr: "Telefoni: station, tag, modello, assegnatario, situazione (come nella pagina: ASSEGNATO, ROTAZIONE, SCORTA, ATTIVO, DISMESSO; 'a mano' se corretta dalla pagina), stato scritto nel file, numero. Filtri: station, cerca (assegnatario, numero o tag).",
    righe: async (f) => { const man = await manuali("TEL"); return (await db.telefono.findMany({ where: { station: ST(f), ...(f.cerca ? { OR: [{ assegnatario: like(f.cerca) }, { numero: like(f.cerca) }, { tag: like(f.cerca) }] } : {}) }, select: { imei: true, station: true, tag: true, modello: true, assegnatario: true, stato: true, note: true, numero: true, inWind: true, statoWind: true }, orderBy: [{ station: "asc" }, { tag: "asc" }], take: 300 }))
      .map((r) => ({ station: r.station, tag: r.tag, modello: r.modello, assegnatario: r.assegnatario, situazione: man.get(r.imei) ? `${man.get(r.imei)} (a mano)` : situazioneConWind(r), stato_nel_file: r.stato, numero: r.numero, stato_wind: r.statoWind })); },
    per: "station",
  },
  {
    id: "sim", titolo: "SIM aziendali (senza PIN e PUK)", pagina: "/telefoni",
    descr: "SIM: numero, station, tag, assegnatario, situazione (come nella pagina; 'a mano' se corretta), stato scritto nel file, piano. PIN e PUK non sono mai visibili qui. Filtri: station, cerca (assegnatario, numero o tag).",
    righe: async (f) => { const man = await manuali("SIM"); return (await db.sim.findMany({ where: { station: ST(f), ...(f.cerca ? { OR: [{ assegnatario: like(f.cerca) }, { numero: like(f.cerca) }, { tag: like(f.cerca) }] } : {}) }, select: { numero: true, station: true, tag: true, assegnatario: true, stato: true, note: true, piano: true, inWind: true, statoWind: true }, orderBy: [{ station: "asc" }, { numero: "asc" }], take: 300 }))
      .map((r) => ({ numero: r.numero, station: r.station, tag: r.tag, assegnatario: r.assegnatario, situazione: man.get(r.numero) ? `${man.get(r.numero)} (a mano)` : situazioneConWind(r), stato_nel_file: r.stato, piano: r.piano, stato_wind: r.statoWind })); },
    per: "station",
  },
  {
    id: "dpi_giacenze", titolo: "Giacenze di divise e DPI (ultimo inventario per station)", pagina: "/divise-dpi",
    descr: "Ultimo inventario compilato di ogni station: articolo e quantità. Filtri: station, cerca (articolo, es. GIACCA o 42).",
    righe: async (f) => {
      const inv = await db.dpiInventario.findMany({ where: { station: ST(f) }, orderBy: { data: "desc" } });
      const ultimo = new Map<string, (typeof inv)[number]>();
      for (const r of inv) if (!ultimo.has(r.station)) ultimo.set(r.station, r);
      return [...ultimo.values()].flatMap((r) => Object.entries((r.quantita ?? {}) as Record<string, number>)
        .filter(([art]) => !f.cerca || art.toLowerCase().includes(f.cerca.toLowerCase()))
        .map(([art, q]) => ({ station: r.station, inventario_del: r.data, articolo: art, quantita: Number(q) })));
    },
    somma: ["quantita"], per: "station",
  },
  {
    id: "dpi_ordini", titolo: "Ordini di divise e DPI", pagina: "/divise-dpi",
    descr: "Ordini ai fornitori: numero, data, destinazione, fornitore, stato, arrivo, pezzi. Filtri: cerca (numero o fornitore).",
    righe: async (f) => (await db.dpiOrdine.findMany({ where: f.cerca ? { OR: [{ numero: like(f.cerca) }, { fornitore: like(f.cerca) }] } : {}, orderBy: { data: "desc" }, take: 100 }))
      .map((r) => ({ numero: r.numero, data: r.data, destinazione: r.destinazione, fornitore: r.fornitore, stato: r.stato, arrivato_il: r.arrivatoIl, pezzi: ((r.righe ?? []) as { qta?: number }[]).reduce((a, x) => a + (x.qta ?? 0), 0) })),
    somma: ["pezzi"],
  },
  {
    id: "compliance", titolo: "Documenti del Compliance Tool del mese", pagina: "/compliance",
    descr: "Documenti da caricare sul portale Compliance Tool: entità, area, documento, stato, scadenze, chi l'ha caricato. Filtri: mese, cerca (documento o entità).",
    mesi: async () => distinti((await db.complianceRiga.findMany({ distinct: ["anno", "mese"], select: { anno: true, mese: true } })).map((r) => meseDi(r.anno, r.mese))),
    righe: async (f) => { const [a, m] = f.mese!.split("-").map(Number); return (await db.complianceRiga.findMany({ where: { anno: a, mese: m, ...(f.cerca ? { template: { OR: [{ documento: like(f.cerca) }, { entita: like(f.cerca) }] } } : {}) }, include: { template: { select: { entita: true, area: true, documento: true } } }, orderBy: { scadenzaPortale: "asc" } }))
      .map((r) => ({ entita: r.template.entita, area: r.template.area, documento: r.template.documento, stato: r.stato, scadenza_portale: d(r.scadenzaPortale), scadenza_interna: d(r.scadenzaInterna), caricato_da: r.caricatoDa, caricato_il: d(r.caricatoIl), motivo_rifiuto: r.motivoRifiuto })); },
    per: "stato",
  },
];

/** Le viste che questo utente può leggere (stessa regola delle pagine). */
export const vistePer = (user: SessionUser) => VISTE.filter((v) => puoAprire(user, v.pagina));
