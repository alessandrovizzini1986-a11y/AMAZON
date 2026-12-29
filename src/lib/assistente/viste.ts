import { datiForfait, datiRottaStd, datiTrattenute, datiAnomalie, datiAssenze, datiCarenza } from "@/lib/personale/controlliBuste";
import { ASSENZE_NON_RETRIBUITE } from "@/domain/personale/controlliBuste";
import { totaliPerVoce } from "@/domain/personale/cedolino";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { eta } from "@/domain/personale/schedaHr";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { datiCruscotto } from "@/lib/cruscotto";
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
  /** per i dati che guardano avanti (il forecast): senza mese chiesto vale il mese in corso, se c'è, non l'ultimo */
  predefinito?: "mese-in-corso";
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
  // ── solo il titolare (super admin): archivio completo delle buste, anagrafica HR, contabilità, cruscotto
  {
    id: "cedolini", titolo: "Cedolini: uno per persona e mese (competenze, trattenute, netto)", pagina: "/personale-buste",
    descr: "Tutti i cedolini SIC e STD in archivio, gli stessi di Persone → Buste paga → Cedolini (mese = mese della busta): station, gruppo, nome, codice, qualifica, livello, date di assunzione e cessazione, ore e giorni lavorati, totale competenze, trattenute, netto. Filtri: station, mese, cerca (nome o codice). Per le righe di un cedolino usa cedolino_voci.",
    mesi: async () => distinti((await db.bustaCedolino.findMany({ distinct: ["meseBusta"], select: { meseBusta: true } })).map((r) => r.meseBusta)),
    righe: async (f) => (await db.bustaCedolino.findMany({
      where: { meseBusta: f.mese!, station: ST(f), ...(f.cerca ? { OR: [{ nome: like(f.cerca) }, { codice: like(f.cerca) }] } : {}) },
      select: { station: true, gruppo: true, nome: true, codice: true, qualifica: true, livello: true, dataAssunzione: true, dataCessazione: true, oreLav: true, ggLav: true, totCompetenze: true, totTrattenute: true, netto: true, daControllare: true },
      orderBy: [{ station: "asc" }, { nome: "asc" }],
    })).map((r) => ({ station: r.station, gruppo: r.gruppo, nome: r.nome, codice: r.codice, qualifica: r.qualifica, livello: r.livello, assunto_il: r.dataAssunzione, cessato_il: r.dataCessazione, ore_lavorate: r.oreLav, gg_lavorati: r.ggLav, competenze_eur: r.totCompetenze, trattenute_eur: r.totTrattenute, netto_eur: r.netto, da_controllare: r.daControllare ? "sì" : "" })),
    somma: ["competenze_eur", "trattenute_eur", "netto_eur"], per: "station",
  },
  {
    id: "cedolino_voci", titolo: "Cedolini: le voci, riga per riga", pagina: "/personale-buste",
    descr: "Con cerca (nome o codice della persona): tutte le righe dei suoi cedolini del mese (sezione, codice voce, descrizione, ore o giorni, importo unitario, competenza, trattenuta, nota con i periodi di malattia) più ratei e calendario in una riga di riepilogo. Senza cerca: il totale di ogni voce su tutti i cedolini del mese (persone, quantità, competenze, trattenute). Filtri: station, mese, cerca.",
    mesi: async () => distinti((await db.bustaCedolino.findMany({ distinct: ["meseBusta"], select: { meseBusta: true } })).map((r) => r.meseBusta)),
    righe: async (f) => {
      type V = { sezione: string; codice: string; descrizione: string; quantita?: number; unitario?: number; competenza?: number; trattenuta?: number; nota?: string; esclusa?: string };
      const ced = await db.bustaCedolino.findMany({ where: { meseBusta: f.mese!, station: ST(f), ...(f.cerca ? { OR: [{ nome: like(f.cerca) }, { codice: like(f.cerca) }] } : {}) }, select: { id: true, nome: true, station: true, gruppo: true, voci: true, ratei: true, calendario: true }, take: f.cerca ? 12 : 2000 });
      if (f.cerca) return ced.flatMap((c) => [
        ...(c.voci as unknown as V[]).map((v) => ({ persona: c.nome, station: c.station, sezione: v.sezione, voce: v.codice, descrizione: v.descrizione, ore_o_giorni: v.quantita ?? null, importo_unitario: v.unitario ?? null, competenza_eur: v.esclusa ? null : v.competenza ?? null, trattenuta_eur: v.esclusa ? null : v.trattenuta ?? null, nota: [v.nota, v.esclusa ? `fuori dai totali (${v.esclusa})` : ""].filter(Boolean).join(" ") })),
        { persona: c.nome, station: c.station, sezione: "RATEI E CALENDARIO", voce: "", descrizione: `ratei ${JSON.stringify(c.ratei)}`, ore_o_giorni: null, importo_unitario: null, competenza_eur: null, trattenuta_eur: null, nota: `giustificativi del mese di lavoro: ${JSON.stringify(((c.calendario as { riepilogo?: unknown } | null)?.riepilogo) ?? [])}` },
      ]);
      return totaliPerVoce(ced.map((c) => ({ id: c.id, voci: c.voci as unknown as V[] }))).map((v) => ({ sezione: v.sezione, voce: v.codice, descrizione: v.descrizione, persone: v.persone, ore_o_giorni: v.quantita, competenza_eur: v.competenze, trattenuta_eur: v.trattenute }));
    },
    somma: ["competenza_eur", "trattenuta_eur"], per: "sezione",
  },
  {
    id: "controllo_forfait", titolo: "Controllo dello straordinario a forfait (dall'archivio buste)", pagina: "/personale-buste",
    descr: "Per chi ha la voce di straordinario a forfait in busta: mese per mese forfait pagato, straordinari e supplementari pagati in più (non dovrebbero esserci) e maggiorazioni. Tutto l'anno in corso. Filtri: station, cerca (nome).",
    righe: async (f) => (await datiForfait(new Date().getFullYear())).righe.filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.nome.toLowerCase().includes(f.cerca.toLowerCase())))
      .map((r) => ({ busta: r.mese, station: r.station, nome: r.nome, forfait_eur: r.forfait, straordinari_pagati_eur: r.straordinari, ore_straordinario: r.oreStraordinari, supplementari_pagati_eur: r.supplementari, maggiorazioni_eur: r.maggiorazioni, da_contestare: r.straordinari + r.supplementari > 0 ? "sì" : "" })),
    somma: ["forfait_eur", "straordinari_pagati_eur", "supplementari_pagati_eur", "maggiorazioni_eur"], per: "station",
  },
  {
    id: "costo_rotta_std", titolo: "Costo per rotta dei somministrati STD, per persona", pagina: "/personale-buste",
    descr: "Per ogni somministrato: mesi contati, lordo delle buste, costo dell'agenzia attribuito (dal consuntivo contabile, in proporzione alla busta), giorni lavorati e costo per rotta. Dal più caro. Filtri: station, cerca (nome).",
    righe: async (f) => (await datiRottaStd(new Date().getFullYear())).righe.filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.nome.toLowerCase().includes(f.cerca.toLowerCase())))
      .map((r) => ({ station: r.station, nome: r.nome, mesi: r.mesi, lordo_buste_eur: r.competenze, costo_attribuito_eur: r.costo, giorni_lavorati: r.giorni, costo_per_rotta_eur: r.costoRotta })),
    somma: ["lordo_buste_eur", "costo_attribuito_eur", "giorni_lavorati"], per: "station",
  },
  {
    id: "trattenute_persona", titolo: "Multe, danni e trattenute in busta per persona, tutto l'anno", pagina: "/personale-buste",
    descr: "Per persona (SIC e STD) il totale dell'anno di multe stradali, danni e disciplinari, cessioni e pignoramenti, sindacali, anticipi e altre trattenute, con le voci. Filtri: station, cerca (nome, oppure SIC o STD).",
    righe: async (f) => (await datiTrattenute(new Date().getFullYear())).filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.gruppo === f.cerca.toUpperCase() || r.nome.toLowerCase().includes(f.cerca.toLowerCase())))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, nome: r.nome, multe_eur: r.T_MULTE, danni_disciplinari_eur: r.T_DANNI_DISCIPLINARI, cessioni_pignoramenti_eur: r.T_TERZI, sindacali_eur: r.T_SINDACALI, altre_eur: r.T_ANTICIPI_ALTRE, totale_eur: r.totale, voci: r.voci.join("; ") })),
    somma: ["multe_eur", "danni_disciplinari_eur", "cessioni_pignoramenti_eur", "sindacali_eur", "altre_eur", "totale_eur"], per: "station",
  },
  {
    id: "assenze_non_retribuite", titolo: "Sospensioni, permessi non retribuiti e altre assenze senza paga: sono state trattenute?", pagina: "/personale-buste",
    descr: "Per ogni SIC e tipo di assenza senza paga (sospensione, permesso non retribuito, assenza ingiustificata, aspettativa, sciopero), sull'anno: ore e giorni in calendario, euro trattenuti in busta, stima da recuperare e segnale (mai trattenuta, trattenuta bassa). Filtri: station, cerca (nome).",
    righe: async (f) => (await datiAssenze(new Date().getFullYear())).filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.nome.toLowerCase().includes(f.cerca.toLowerCase())))
      .map((r) => ({ station: r.station, nome: r.nome, assenza: ASSENZE_NON_RETRIBUITE[r.famiglia].nome, giorni: r.giorni, ore: r.ore, trattenuto_eur: r.trattenuto, stima_da_recuperare_eur: r.mancante, segnale: r.segnale, buste_con_assenza: r.mesiCalendario.join(", "), buste_con_trattenuta: r.mesiTrattenuta.join(", ") })),
    somma: ["trattenuto_eur", "stima_da_recuperare_eur"], per: "station",
  },
  {
    id: "buste_da_guardare", titolo: "Buste da guardare: netto a zero, cessati, trasferte", pagina: "/personale-buste",
    descr: "Segnali dalle buste in archivio (non errori certi): netto zero o negativo, busta emessa oltre un mese dopo la cessazione, più giorni di trasferta dei giorni lavorati. Filtri: station, cerca (nome).",
    righe: async (f) => { const a = await datiAnomalie(new Date().getFullYear());
      return ([["netto zero o negativo", a.netto], ["busta dopo la cessazione", a.cessati], ["trasferte più dei giorni lavorati", a.trasferte]] as const)
        .flatMap(([t, xs]) => xs.filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.nome.toLowerCase().includes(f.cerca.toLowerCase())))
          .map((r) => ({ controllo: t, mese_busta: r.mese, gruppo: r.gruppo, station: r.station, nome: r.nome, competenze_eur: r.competenze, netto_eur: r.netto, importo_voce_eur: r.importo, cessato_il: r.cessatoIl, giorni_trasferta: r.giorniA, giorni_lavorati: r.giorniB, nota: r.nota }))); },
    somma: ["importo_voce_eur"], per: "controllo",
  },
  {
    id: "carenza_malattia", titolo: "Carenza di malattia: eventi dell'anno e riduzione dell'art. 54 bis", pagina: "/personale-buste",
    descr: "Per ogni SIC: eventi di carenza dell'anno (dalle date scritte sulle voci delle buste), quanti la regola conta (cominciano a ridosso di un giorno non lavorativo, durano meno di 7 giorni, non sono continuazioni o ricadute), gli eventi dal quarto in poi con la percentuale dovuta e quella pagata. ATTENZIONE: la riduzione (CCNL Logistica art. 54 bis: 4° evento 75%, 5° 50%, 6° 25%, dal 7° niente) NON scatta da sola: serve una verifica in azienda con i sindacati del territorio, e i soldi trattenuti vanno redistribuiti (art. 38). Per questo oltre_la_regola_eur vale solo nelle station dove la riduzione è applicata (da_verificare = sì: una domanda per l'ufficio paghe, non un errore certo); nelle altre station pagare al 100% è corretto e varrebbe_eur dice solo quanto peserebbe attivarla. Non dire mai che sono soldi da recuperare. Filtri: station, cerca (nome).",
    righe: async (f) => (await datiCarenza(new Date().getFullYear())).filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.nome.toLowerCase().includes(f.cerca.toLowerCase())))
      .map((r) => ({ station: r.station, nome: r.nome, eventi: r.eventi, eventi_contati: r.aRidosso, eventi_dal_quarto: r.daRidurre.map((e) => `${e.inizio} dovuto ${e.percentuale}% pagato ${e.pagata}%`).join("; "), carenza_piena_eur: r.pagatoPieno, carenza_ridotta_eur: r.pagatoRidotto, oltre_la_regola_eur: r.inPiu, varrebbe_eur: r.potenziale, da_verificare: r.segnale ? "sì" : "" })),
    somma: ["carenza_piena_eur", "carenza_ridotta_eur", "oltre_la_regola_eur", "varrebbe_eur"], per: "station",
  },

  {
    id: "persone_per_mese", titolo: "Persone in busta ogni mese, per station (SIC e STD)", pagina: "/personale-buste",
    descr: "Recap dalle buste in archivio, tutti i mesi insieme: per mese, gruppo e station le persone con una busta, gli entrati e gli usciti nel mese e il totale di competenze e netto. Filtri: station, cerca (SIC o STD).",
    righe: async (f) => (await righeRecapBuste()).filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.gruppo === f.cerca.toUpperCase()))
      .sort((a, b) => a.mese.localeCompare(b.mese) || a.gruppo.localeCompare(b.gruppo) || a.station.localeCompare(b.station))
      .map((r) => ({ mese: r.mese, gruppo: r.gruppo, station: r.station, persone: r.teste, entrati: r.entrati, usciti: r.usciti, competenze_eur: Math.round(r.competenze), netto_eur: Math.round(r.netto) })),
    somma: ["persone", "entrati", "usciti", "competenze_eur"], per: "mese",
  },
  {
    id: "anagrafica_hr", titolo: "Scheda dei dipendenti: anagrafica HR completa (file Leogruppo)", pagina: "/personale-buste",
    descr: "Scheda completa di ogni dipendente dall'ultimo file HR (mese = versione): mansione, livello, contratto, part-time, assunzione, anzianità, cessazione, età, sesso, email e cellulare personali, sede, collocamento obbligatorio. Con cerca (cognome, nome o matricola) dà tutti i campi del file. Filtri: station, mese, cerca. Dati riservati al titolare.",
    mesi: async () => distinti((await db.organicoScheda.findMany({ distinct: ["versione"], select: { versione: true } })).map((r) => r.versione)),
    righe: async (f) => (await db.organicoScheda.findMany({ where: { versione: f.mese!, station: ST(f), ...(f.cerca ? { OR: [{ cognome: like(f.cerca) }, { nome: like(f.cerca) }, { matricola: like(f.cerca) }] } : {}) }, orderBy: [{ station: "asc" }, { cognome: "asc" }] }))
      .map((r) => {
        const x = r.dati as Record<string, string | number>; const g = (k: string) => (x[k] === undefined ? null : x[k]);
        const base = { station: r.station, persona: `${r.cognome} ${r.nome}`, matricola: r.matricola, mansione: g("Mansione: descrizione"), livello: g("Livello"), contratto: g("Tipo Contratto"), part_time: g("Tipo Part Time"), part_time_pct: g("% Part Time"), assunto_il: g("Data Assunzione"), cessato_il: g("Data Cessazione"), nato_il: g("Nascita: Data"), eta: eta(String(g("Nascita: Data") ?? ""), new Date().toISOString().slice(0, 10)), sesso: g("Nascita: Sesso"), email: g("Email Personale"), cellulare: g("Nr. Cellulare"), disabile_pct: g("Disabile: %") };
        return f.cerca ? { ...base, tutti_i_campi: JSON.stringify(x) } : base;
      }),
    per: "station",
  },
  {
    id: "consuntivo_contabile", titolo: "Consuntivo contabile: costi e ricavi per mese, station e gruppo di costo", pagina: "/cruscotto",
    descr: "Dal file della contabilità (FO per Valerio / Outsourcing SOLITO): per mese (AAAA-MM), cliente (Amazon o GLS), station e gruppo (RICAVI, PERSONALE_SIC, PERSONALE_STD, PERSONALE_ALTRO, STAFF, FURGONI, DANNI, CARBURANTE, PEDAGGI, PARCHEGGI, ALTRO) l'importo: costo = accantonato + effettivo, ricavi = fatturato. Con cerca (nome di un fornitore o di una tipologia, es. ALD, AUTOMEZZI) dà il dettaglio per fornitore. Filtri: station, mese, cerca.",
    mesi: async () => distinti((await db.consuntivoRiga.findMany({ distinct: ["anno", "mese"], select: { anno: true, mese: true } })).map((r) => meseDi(r.anno, r.mese))),
    righe: async (f) => {
      const [a, m] = f.mese!.split("-").map(Number);
      const rr = await db.consuntivoRiga.findMany({ where: { anno: a, mese: m, ds: ST(f), ...(f.cerca ? { OR: [{ fornitore: like(f.cerca) }, { tipologia: like(f.cerca) }] } : {}) } });
      const som = new Map<string, { cliente: string; station: string; gruppo: string; voce: string; importo: number }>();
      for (const r of rr) {
        const g = gruppoDi(r.categoria, r.tipologia, r.fornitore), voce = f.cerca ? `${r.tipologia} · ${r.fornitore}` : "";
        const k = `${r.cdc}|${r.ds}|${g}|${voce}`, x = som.get(k) ?? { cliente: r.cdc === "5565" ? "GLS" : "Amazon", station: r.ds || "non ripartito", gruppo: g, voce, importo: 0 };
        x.importo += g === "RICAVI" ? Number(r.fatturato) : Number(r.accantonato) + Number(r.effettivo); som.set(k, x);
      }
      return [...som.values()].map((x) => ({ cliente: x.cliente, station: x.station, gruppo: x.gruppo, ...(f.cerca ? { tipologia_e_fornitore: x.voce } : {}), importo_eur: Math.round(x.importo * 100) / 100 })).sort((p, q) => p.cliente.localeCompare(q.cliente) || p.station.localeCompare(q.station) || p.gruppo.localeCompare(q.gruppo));
    },
    somma: ["importo_eur"], per: "gruppo",
  },
  // ── costo per pacco (portale Amazon): stesse funzioni delle pagine /costo-pacco
  {
    id: "costo_pacco", titolo: "Costo per pacco Amazon per DS: costi, ricavo e margine per pacco, pacchi e rotte", pagina: "/costo-pacco",
    descr: "Gli stessi numeri di Amazon → Costo di un pacco Amazon, vista Mese: per ogni DS e il Totale del mese scelto pacchi spediti e consegnati (portale Amazon), rotte fatturate, pacchi a rotta, costi in euro con le voci (personale, mezzi, carburante, pedaggi, parcheggi, altri, le stesse di Soldi → Quanto ci resta), costo per pacco spedito e consegnato, ricavo per pacco (fatture), margine per pacco e stato del periodo (completo, periodo incompleto, costi incompleti, fatture da arrivare: ricavo, rotte e margine sono vuoti finché le fatture non coprono il mese). DLZ3 è in DLZ2, DVN5 e DVN6 in DVN1. Filtri: mese, station.",
    mesi: async () => { const { copertura } = await import("@/lib/costoPacco/dati"); const c = await copertura(); if (!c) return []; const out: string[] = []; for (let m = c.a.slice(0, 7); m >= c.da.slice(0, 7) && out.length < 18; ) { out.push(m); const [a, b] = m.split("-").map(Number); m = b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; } return out; },
    righe: async (f) => {
      const { vistaStazioni } = await import("@/lib/costoPacco/dati");
      const v = await vistaStazioni("mese", `${f.mese}-01`, `${f.mese}-31`);
      const r2 = (x: number | null) => (x == null ? null : Math.round(x * 100) / 100), r3 = (x: number | null) => (x == null ? null : Math.round(x * 1000) / 1000);
      return (v?.righe ?? []).filter((r) => r.periodo === f.mese && (!f.station || r.stazione === f.station || r.stazione === "TOTALE")).map((r) => ({
        mese: r.periodo, station: r.stazione === "TOTALE" ? "Totale" : r.stazione, spediti: r.spediti, consegnati: r.consegnati, rotte_fatturate: r.rotte, pacchi_a_rotta: r2(r.pacchiPerRotta),
        costi_eur: r2(r.costo), personale_eur: r2(r.costoPerCategoria.personale ?? 0), mezzi_eur: r2(r.costoPerCategoria.mezzi ?? 0), carburante_eur: r2(r.costoPerCategoria.carburante ?? 0), pedaggi_eur: r2(r.costoPerCategoria.pedaggi ?? 0), parcheggi_eur: r2(r.costoPerCategoria.parcheggi ?? 0), altri_eur: r2(r.costoPerCategoria.altri ?? 0),
        ricavi_eur: r.ricavoPerPacco == null ? null : r2(r.ricavo), costo_per_pacco_assegnato: r3(r.cppSpediti), costo_per_pacco_consegnato: r3(r.cppConsegnati), fatturato_per_pacco_spedito: r3(r.ricavoPerPacco), fatturato_per_pacco_consegnato: r.ricavoPerPacco == null || !r.consegnati ? null : r3(r.ricavo / r.consegnati), margine_per_pacco: r3(r.marginePerPacco), margine_pct_fatturato: r.ricavoPerPacco == null || !r.ricavo ? null : Math.round(((r.ricavo - r.costo) / r.ricavo) * 1000) / 10, costi_pct_fatturato: r.ricavoPerPacco == null || !r.ricavo ? null : Math.round((r.costo / r.ricavo) * 1000) / 10,
        stato: !r.completo ? "periodo incompleto" : !r.costiCompleti ? "costi incompleti" : !r.rotteComplete ? "fatture da arrivare" : "completo",
      }));
    },
  },
  {
    id: "costo_pacco_andamento", titolo: "Costo per pacco Amazon mese per mese (andamento dell'anno)", pagina: "/costo-pacco",
    descr: "Per ogni mese coperto dal portale Amazon: pacchi spediti, costi, costo per pacco, ricavo e margine per pacco e stato, del Totale delle DS o di una DS (filtro station). Per confrontare i mesi usa solo quelli con stato completo. Filtro: station.",
    righe: async (f) => {
      const { vistaStazioni, copertura } = await import("@/lib/costoPacco/dati");
      const c = await copertura(); if (!c) return [];
      const v = await vistaStazioni("mese", `${c.a.slice(0, 4)}-01-01`, c.a);
      const st = f.station ?? "TOTALE", r3 = (x: number | null) => (x == null ? null : Math.round(x * 1000) / 1000);
      return (v?.righe ?? []).filter((r) => r.stazione === st).map((r) => ({ mese: r.periodo, station: st === "TOTALE" ? "Totale" : st, spediti: r.spediti, costi_eur: Math.round(r.costo), costo_per_pacco: r3(r.cppSpediti), ricavo_per_pacco: r3(r.ricavoPerPacco), margine_per_pacco: r3(r.marginePerPacco), stato: !r.completo ? "periodo incompleto" : !r.costiCompleti ? "costi incompleti" : !r.rotteComplete ? "fatture da arrivare" : "completo" }));
    },
  },
  {
    id: "costo_pacco_driver", titolo: "Costo per pacco per driver Amazon: pacchi, DNR, costo della persona", pagina: "/costo-pacco/driver",
    descr: "Gli stessi numeri di Costo di un pacco Amazon → Driver, per il mese scelto: nome del driver nel portale, DS, persona collegata (SIC:codice busta o STD:matricola) e fonte del costo (SIC = payroll o buste; STD fattura = fattura Adecco ADIT; STD ore = ore del Report Adecco × tariffe), pacchi spediti e consegnati, DNR e DNR ogni mille, costo della persona, quota di furgoni e spese della DS (in proporzione ai pacchi), costo per pacco diretto (persona ÷ pacchi) e pieno (persona + furgoni e spese ÷ pacchi). Ordinati dal costo per pacco pieno più alto. Filtri: mese, station, cerca (nome del driver).",
    mesi: async () => distinti((await db.volumeDriverGiorno.findMany({ distinct: ["data"], select: { data: true }, orderBy: { data: "desc" }, take: 400 })).map((r) => r.data.slice(0, 7))),
    righe: async (f) => {
      const { vistaDriver } = await import("@/lib/costoPacco/dati");
      const v = await vistaDriver("mese", `${f.mese}-01`, `${f.mese}-31`);
      const r3 = (x: number | null) => (x == null ? null : Math.round(x * 1000) / 1000);
      const cerca = f.cerca?.toLowerCase();
      return (v?.righe ?? []).filter((r) => r.spediti > 0 && (!f.station || r.stazioni.includes(f.station)) && (!cerca || r.nome.toLowerCase().includes(cerca)))
        .sort((a, b) => (b.conCosto ? b.cppPieno ?? 0 : -1) - (a.conCosto ? a.cppPieno ?? 0 : -1))
        .map((r) => ({ mese: r.periodo, driver: r.nome, station: r.stazioni.join(", "), persona: r.persona ?? "non collegato", fonte_costo: r.fonteCosto ?? "—", spediti: r.spediti, consegnati: r.consegnati, dnr: r.dnr, dnr_per_mille: r.dnrPerMille == null ? null : Math.round(r.dnrPerMille * 100) / 100, costo_persona_eur: r.conCosto ? Math.round(r.costoDiretto * 100) / 100 : null, furgoni_e_spese_eur: Math.round(r.quotaStruttura * 100) / 100, costo_diretto_per_pacco: r.conCosto ? r3(r.cppDiretto) : null, costo_pieno_per_pacco: r.conCosto ? r3(r.cppPieno) : null }));
    },
    somma: ["spediti", "costo_persona_eur", "furgoni_e_spese_eur"], per: "station",
  },
  {
    id: "dnr_in_salita", titolo: "Autisti con più pacchi non ricevuti (DNR)", pagina: "/costo-pacco/driver",
    descr: "I driver del controllo «DNR in salita»: ultime 4 settimane assestate (fino a 14 giorni prima dell'ultimo giorno caricato dal portale), almeno 3 DNR e 500 consegnati, DNR ogni mille almeno doppio della media della DS e più alto delle 8 settimane prima. Colonne: driver, DS, consegnati, DNR, DNR ogni mille, 8 settimane prima, media della DS. Filtri: station, cerca (nome).",
    righe: async (f) => {
      const { driverDnrInSalita } = await import("@/lib/costoPacco/dati");
      const x = await driverDnrInSalita(); const cerca = f.cerca?.toLowerCase(); const r2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);
      return (x?.driver ?? []).filter((d) => (!f.station || d.stazione === f.station) && (!cerca || d.nome.toLowerCase().includes(cerca))).map((d) => ({ fino_al: x!.fine, driver: d.nome, station: d.stazione, consegnati: d.consegnatiRecenti, dnr: d.dnrRecenti, dnr_per_mille: r2(d.perMilleRecente), dnr_per_mille_8_settimane_prima: r2(d.perMillePrima), media_station_per_mille: r2(d.perMilleStation) }));
    },
  },
  {
    id: "portale_amazon", titolo: "Dati del portale Amazon caricati: copertura, ultimo caricamento, driver collegati", pagina: "/costo-pacco/qualita",
    descr: "Stato dei dati del portale Amazon (Costo di un pacco Amazon → Dati di Amazon: manca qualcosa?): per ogni codice station del portale il primo e l'ultimo giorno con pacchi, i giorni coperti e i pacchi spediti; in più una riga con l'ultimo caricamento (data e periodo) e quanti driver Amazon sono collegati a una persona del sito. Arriva dal giro del portale di ogni giorno (preferito «FleetDSP – Giro portale», pagina Amazon → Rotte fatte). Nessun filtro.",
    righe: async () => {
      const [st, imp, tot, coll] = await Promise.all([
        db.volumeStazioneGiorno.groupBy({ by: ["stazione"], _min: { data: true }, _max: { data: true }, _count: { _all: true }, _sum: { spediti: true } }),
        db.portaleImport.findFirst({ where: { completato: true }, orderBy: { creatoIl: "desc" }, select: { creatoIl: true, periodoDa: true, periodoA: true } }),
        db.transporterAmazon.count(), db.transporterAmazon.count({ where: { persona: { not: null } } }),
      ]);
      return [
        ...st.map((s) => ({ station: s.stazione, dal: s._min.data, al: s._max.data, giorni_con_dati: s._count._all, pacchi_spediti: s._sum.spediti ?? 0 })),
        { station: "Caricamento", dal: imp?.periodoDa ?? null, al: imp?.periodoA ?? null, giorni_con_dati: null, pacchi_spediti: null, ultimo_caricamento: imp ? d(imp.creatoIl) : null, driver_amazon: tot, driver_collegati: coll },
      ];
    },
  },
  {
    id: "km_pagati_rotta", titolo: "Km pagati da Amazon per rotta, per DS e mese", pagina: "/fatture-amazon/carburante",
    descr: "Dalle fatture Amazon: km rimborsati (righe FuelAllowance), euro del rimborso, rotte fatturate (regola di Fatturato), km pagati per rotta ed euro per km, per DS e mese dell'anno in corso. DVN5 e DVN6 sono in DVN1, DLZ3 in DLZ2. Filtro: station.",
    righe: async (f) => {
      const { kmPagatiRotta } = await import("@/lib/costoPacco/dati");
      const anno = new Date().toISOString().slice(0, 4);
      return (await kmPagatiRotta(`${anno}-01-01`, `${anno}-12-31`, "mese")).filter((x) => !f.station || x.ds === f.station).map((x) => ({ mese: x.chiave, station: x.ds, km_pagati: x.km, rimborso_eur: x.euroKm, rotte_fatturate: x.rotte, km_per_rotta: x.kmPerRotta == null ? null : Math.round(x.kmPerRotta * 10) / 10, euro_per_km: x.euroPerKm == null ? null : Math.round(x.euroPerKm * 10000) / 10000 }));
    },
    somma: ["km_pagati", "rimborso_eur", "rotte_fatturate"], per: "station",
  },
  {
    id: "tariffe_rotte", titolo: "Tariffe delle rotte Amazon (dalle fatture)", pagina: "/fatture-amazon/tariffe",
    descr: "Per ogni voce di rotta delle fatture Amazon: tariffa in vigore (il prezzo pagato dal maggior numero di station nelle ultime 4 settimane della voce), da quando, tariffa di prima, aumento in euro e in %, station che la ricevono, ultima fattura con la voce. Le voci più recenti prima. Usala per dire al titolare se le tariffe sono cambiate. Amazon ha scritto che dal 1° gennaio 2027 la rotta Standard Parcel da 7h48 vale 284,47 €, con il prezzo nuovo in fattura dalla settimana 3 e l'arretrato nella settimana 6: il controllo station per station è in fondo ai numeri di questa pagina, punto #aumento. Filtro: cerca (parte della voce, es. 9 Hours).",
    righe: async (f) => {
      const { tariffeCaricate } = await import("@/lib/fatture/tariffeSotto");
      return (await tariffeCaricate()).filter((x) => !f.cerca || x.descrizione.toLowerCase().includes(f.cerca.toLowerCase())).map((x) => ({ voce: x.descrizione, classe: x.classe, tariffa_eur: x.prezzo, dal: x.dal, prima_eur: x.prima, aumento_eur: x.prima == null ? null : Math.round((x.prezzo - x.prima) * 100) / 100, aumento_pct: x.prima ? Math.round(((x.prezzo - x.prima) / x.prima) * 1000) / 10 : null, station: x.station.join(", "), ultima_fattura_il: x.ultima }));
    },
  },
  {
    id: "rotte_da_contestare", titolo: "Rotte pagate meno della tariffa (da contestare)", pagina: "/fatture-amazon/contestare",
    descr: "Righe delle fatture Amazon con una rotta pagata meno di quanto la stessa voce è pagata alle altre station negli stessi giorni (oltre l'1%): station, numero fattura, voce, giorni, rotte, prezzo pagato, prezzo giusto, differenza, correzioni già arrivate, da recuperare. Filtro: station.",
    righe: async (f) => {
      const { rottePagateMenoCaricate } = await import("@/lib/fatture/tariffeSotto");
      return (await rottePagateMenoCaricate()).filter((x) => x.daRecuperare > 0 && (!f.station || x.ds === f.station)).map((x) => ({ station: x.ds, fattura: x.numero, voce: x.descrizione, dal: x.dal, al: x.al, giorni: x.giorni.join(", "), rotte: x.rotte, pagato_eur: x.pagato, giusto_eur: x.giusto, differenza_eur: x.differenza, corretto_eur: x.corretto, da_recuperare_eur: x.daRecuperare }));
    },
    somma: ["rotte", "da_recuperare_eur"], per: "station",
  },
  {
    id: "pacchi_per_furgone", titolo: "Pacchi per furgone (portale Amazon + telematica)", pagina: "/telematica/mese",
    descr: "Per ogni targa nel mese: km, giorni usati, pacchi spediti nei giorni in cui l'autista della telematica è un driver del portale Amazon con lo stesso nome, giorni abbinati e pacchi a km. Targhe senza abbinamenti hanno pacchi vuoti. Filtri: mese, station, cerca (targa).",
    mesi: async () => distinti((await db.telematicaScarico.findMany({ select: { giorno: true }, orderBy: { giorno: "desc" }, take: 400 })).map((r) => r.giorno.slice(0, 7))),
    righe: async (f) => {
      const { datiMese } = await import("@/lib/telematica/mese");
      const x = await datiMese(f.mese!);
      return x.riepilogo.filter((r) => (!f.station || r.station === f.station) && (!f.cerca || r.targa.includes(f.cerca.toUpperCase().replace(/\s/g, "")))).sort((a, b) => (b.pacchi ?? -1) - (a.pacchi ?? -1)).map((r) => ({ mese: f.mese, targa: r.targa, station: r.station, giorni_usati: r.giorniUsati, km: Math.round(r.km), pacchi: r.pacchi ?? null, giorni_con_pacchi: r.giorniConPacchi ?? null, pacchi_a_km: r.pacchiKm ?? null }));
    },
    somma: ["km", "pacchi"], per: "station",
  },
  {
    id: "cruscotto", titolo: "Cruscotto del titolare: capacità, fatturato, rotte e costi per rotta per station", pagina: "/cruscotto",
    descr: "Gli stessi numeri della pagina Cruscotto, una riga per station più il Totale: furgoni che possono uscire, rotta massima (il giorno più pieno da oggi in avanti, tre settimane; nel Totale è la somma delle station), persone SIC e STD, fatturato dell'ultimo mese completo e del mese in corso, rotte dell'anno, rotte del mese contro il forecast, costo per rotta di carburante (lordo = pagato a Q8; netto = meno il rimborso Amazon), furgoni e personale (SIC, STD, totale). Nessun filtro.",
    righe: async () => {
      const c = await datiCruscotto();
      return [...c.righe, c.totale].map((r) => ({
        station: r.ds, furgoni: r.flotta.totale, rotta_massima: r.rottaMax && !r.rottaMax.parziale ? r.rottaMax.valore : null, furgoni_liberi: r.furgoniLiberi, persone_sic: r.sic, persone_std: r.std,
        [`fatturato_${c.mesePrec ?? "mese_completo"}_eur`]: r.fattPrec, [`fatturato_${c.meseCorr ?? "mese_in_corso"}_fino_al_${c.taglioCorrMax ?? ""}_eur`]: r.fattCorr,
        rotte_anno: r.rotteYtd, rotte_mese_in_corso: r.rotteCorr, rotte_forecast: r.rotteForecast,
        carburante_lordo_per_rotta: r.carbLordo, carburante_netto_per_rotta: r.carbNetto, pagato_q8_eur: r.q8Ytd, rimborso_amazon_eur: r.rimborsoYtd,
        furgoni_per_rotta: r.mezziRotta, personale_sic_per_rotta: r.persSicRotta, personale_std_per_rotta: r.persStdRotta, personale_totale_per_rotta: r.persTotRotta,
        nota: `personale e furgoni per rotta sui mesi ${c.mesiPersonale.join(", ") || "—"} (gli stessi di «Quanto costa una rotta»)`,
      }));
    },
  },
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
    descr: "Controlli di fine mese salvati (e i settimanali fino al 24/12/2026: da allora le richieste alle station stanno solo in Persone → Presenze Amazon → Verifica tracking): chi li ha fatti, quando, periodo, numero di alert. Filtri: station, mese (del periodo).",
    mesi: async () => ultimiMesiDa((await db.presenzeRun.findMany({ select: { periodoDa: true }, orderBy: { periodoDa: "desc" }, take: 300 })).map((r) => r.periodoDa)),
    righe: async (f) => (await db.presenzeRun.findMany({ where: { periodoDa: intervalloMese(f.mese!), ...(f.station ? { station: f.station } : {}) }, orderBy: { eseguitoIl: "desc" }, take: 100 }))
      .map((r) => ({ tipo: r.tipo, station: r.station ?? "tutte", dal: d(r.periodoDa), al: d(r.periodoA), eseguito_da: r.eseguitoDa, eseguito_il: d(r.eseguitoIl), alert: r.nAlert })),
  },
  {
    id: "ore_tracking", titolo: "Ore del tracking per persona (fine mese)", pagina: "/presenze",
    descr: "Ore di lavoro, straordinari, ferie, ROL, malattia dal tracking del mese, salvate con Persone → Presenze Amazon → Fine mese. Filtri: station, mese, cerca (nome).",
    mesi: async () => distinti((await db.trackingPersonaMese.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.trackingPersonaMese.findMany({ where: { mese: f.mese!, station: ST(f), nome: like(f.cerca) }, orderBy: [{ station: "asc" }, { nome: "asc" }] }))
      .map((r) => ({ station: r.station, gruppo: r.gruppo, nome: r.nome, contratto: r.contratto, ore_lavoro: r.oreLavoro, ore_straord: r.oreStraord, ore_suppl: r.oreSuppl, gg_ferie: r.ggFerie, ore_rol: r.oreRol, ore_malattia: r.oreMalattia, ore_infortunio: r.oreInfortunio })),
    somma: ["ore_lavoro", "ore_straord", "gg_ferie"], per: "station",
  },
  // ── costi
  {
    id: "costi_stima", titolo: "Stima del costo del personale (ultima salvata del mese)", pagina: "/costi",
    descr: "Stima salvata in Soldi → Costo del personale Amazon (metà o fine mese) per popolazione (SIC/STD/GLS…), station e voce. Filtri: station, mese, cerca (voce).",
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
    descr: "Costi veri caricati in Soldi → Costo del personale Amazon → Consuntivo, per DS (station) e voce. Filtri: station, mese.",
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
    id: "forecast", titolo: "Forecast rotte Amazon in uso", pagina: "/fatture-amazon/forecast",
    descr: "Rotte previste per station, settimana e tipo di servizio dal forecast in uso: per ogni station, giorno e linea (ND = next day, SD = same day) vale il file con la versione più alta, come nelle pagine; la colonna file dice da quale file viene la riga. Mese = mese delle date; senza mese vale il mese in corso, e i mesi disponibili arrivano a circa tre mesi avanti. Una settimana a cavallo di due mesi è divisa tra i due. Per sapere quali file sono caricati usa forecast_file. Filtri: station, mese.",
    mesi: async () => (await import("@/lib/forecastVersioni")).mesiForecast().then((m) => m.slice(0, 18)),
    predefinito: "mese-in-corso",
    righe: async (f) => (await import("@/lib/forecastVersioni")).forecastInUsoMese(f.mese!, f.station),
    somma: ["rotte"], per: "station",
  },
  {
    id: "forecast_file", titolo: "File di forecast caricati nel sito", pagina: "/fatture-amazon/forecast",
    descr: "Un file per riga, dal più recente: nome, linea (ND o SD), quando è stato salvato, versione (domenica della settimana di emissione), prima e ultima data, righe e rotte. Stato «salvato» = è nel sito; «letto ma NON salvato» = qualcuno l'ha trascinato nella pagina ma non ha premuto Conferma e salva, quindi il sito non lo usa. Un file che non è in questo elenco non è nel sito. Nessun filtro.",
    righe: async () => {
      const [{ fileForecast }, { forecastLettiNonSalvati }] = await Promise.all([import("@/lib/forecastVersioni"), import("@/lib/forecast/nonSalvati")]);
      const [salvati, sospesi] = await Promise.all([fileForecast(), forecastLettiNonSalvati().catch(() => [])]);
      return [
        ...sospesi.map((x) => ({ file: x.nome, linea: x.linea, stato: "letto ma NON salvato", salvato_il: null, trascinato_il: d(new Date(x.quando)), versione: null, dal: null, al: null, righe: null, rotte: null })),
        ...salvati.slice(0, 40).map((x) => ({ file: x.nome, linea: x.linea, stato: "salvato", salvato_il: d(x.caricatoIl), trascinato_il: null, versione: x.versione, dal: x.dal, al: x.al, righe: x.righe, rotte: x.rotte })),
      ];
    },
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
      // il totale Telepass diviso in pedaggi, Area C e altro (null se l'elaborazione del mese è stata salvata prima che esistesse la divisione)
      const v = (tp?.vociJson ?? null) as Record<string, { pedaggi: number; areaC: number; altro: number }> | null;
      return [...new Set([...Object.keys(t), ...Object.keys(q)])].filter((s) => !f.station || s === f.station).sort()
        .map((s) => ({
          station: s, telepass_eur: t[s] ?? null,
          pedaggi_eur: v ? Math.abs(v[s]?.pedaggi ?? 0) : null, area_c_eur: v ? Math.abs(v[s]?.areaC ?? 0) : null, altro_eur: v ? Math.abs(v[s]?.altro ?? 0) : null,
          q8_eur: q[s] ?? null, file_telepass: tp?.nomeFile ?? null, file_q8: q8?.nomeFile ?? null,
        }));
    },
    somma: ["telepass_eur", "pedaggi_eur", "area_c_eur", "altro_eur", "q8_eur"],
  },
  {
    id: "telepass_area_c", titolo: "Accessi Area C Milano (Telepass) per targa o mese", pagina: "/carburante-telepass/area-c",
    descr: "Accessi all'Area C di Milano dalle elaborazioni Telepass salvate: ogni accesso vale 7,50 € e va a DLO4. Senza 'cerca' somma per targa (accessi, euro) nel mese; con 'cerca' = targa mostra i singoli accessi (giorno: l'Area C si paga una volta al giorno). Per il recap mese per mese chiedi più mesi. Filtri: mese, cerca.",
    mesi: async () => distinti((await db.telepassAreaCAccesso.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => {
      if (f.cerca) return (await db.telepassAreaCAccesso.findMany({ where: { mese: f.mese!, targa: like(f.cerca) }, orderBy: [{ data: "asc" }, { ora: "asc" }], take: 300 }))
        .map((r) => ({ data: r.data, ora: r.ora, targa: r.targa, station: r.station, importo_eur: n(r.importo) }));
      return (await db.telepassAreaCAccesso.groupBy({ by: ["targa"], where: { mese: f.mese! }, _sum: { importo: true }, _count: { idTransazione: true }, orderBy: { _count: { idTransazione: "desc" } } }))
        .map((r) => ({ targa: r.targa, accessi: r._count.idTransazione, importo_eur: n(r._sum.importo) }));
    },
    somma: ["accessi", "importo_eur"],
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
    id: "costo_flotta", titolo: "Costo della flotta per mese (canoni per noleggiatore)", pagina: "/vehicles/costi",
    descr: "Canoni del mese per appalto (Amazon, GLS) e compagnia di noleggio, con il numero di mezzi. Da dicembre 2026 ogni mezzo conta per i giorni in cui è stato a noleggio nel mese (canone ÷ giorni del mese × giorni a noleggio): chi arriva o è riconsegnato a metà mese paga solo i suoi giorni ('di_cui_in_parte' dice quanti), chi passa da GLS ad Amazon costa a ognuno per i suoi giorni. Fino a novembre 2026: canone intero di chi era in flotta. La tabella è in Mezzi → Stima costi dei mezzi e in fondo a Situazione per station; la vede l'ufficio. Filtri: mese.",
    mesi: async () => distinti((await db.flottaCostoMese.findMany({ distinct: ["mese"], select: { mese: true } })).map((r) => r.mese)),
    righe: async (f) => (await db.flottaCostoMese.findMany({ where: { mese: f.mese! }, orderBy: [{ appalto: "asc" }, { compagnia: "asc" }] }))
      .map((r) => ({ appalto: r.appalto, compagnia: r.compagnia, mezzi: r.mezzi, di_cui_in_parte: r.parziali, canone_eur: n(r.canone), fonte: r.fonte })),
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
    descr: "Documenti da caricare sul portale Compliance Tool (nel sito: Amazon → Documenti da mandare): entità, area, documento, stato, scadenze, chi l'ha caricato. Filtri: mese, cerca (documento o entità).",
    mesi: async () => distinti((await db.complianceRiga.findMany({ distinct: ["anno", "mese"], select: { anno: true, mese: true } })).map((r) => meseDi(r.anno, r.mese))),
    righe: async (f) => { const [a, m] = f.mese!.split("-").map(Number); return (await db.complianceRiga.findMany({ where: { anno: a, mese: m, ...(f.cerca ? { template: { OR: [{ documento: like(f.cerca) }, { entita: like(f.cerca) }] } } : {}) }, include: { template: { select: { entita: true, area: true, documento: true } } }, orderBy: { scadenzaPortale: "asc" } }))
      .map((r) => ({ entita: r.template.entita, area: r.template.area, documento: r.template.documento, stato: r.stato, scadenza_portale: d(r.scadenzaPortale), scadenza_interna: d(r.scadenzaInterna), caricato_da: r.caricatoDa, caricato_il: d(r.caricatoIl), motivo_rifiuto: r.motivoRifiuto })); },
    per: "stato",
  },
];

/** Le viste che questo utente può leggere (stessa regola delle pagine). */
export const vistePer = (user: SessionUser) => VISTE.filter((v) => puoAprire(user, v.pagina));
