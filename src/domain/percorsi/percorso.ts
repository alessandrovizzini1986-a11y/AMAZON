import { percorsoMenu } from "@/components/navModel";
import type { GiornoFile } from "@/domain/gls/fileGls";
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";
import type { OreSalvate } from "@/domain/presenze/oreSalvate";
import { giornoScritto } from "@/domain/presenze/scadenzeOperations";
import { meseScritto } from "@/lib/mesi";
import type { StatoElaborazione } from "@/domain/telepass/elaborazione";
import { DESTINATARI, INVIO, NON_SO, type FoglioMeta, type Invii, type StatoLavoro } from "./lavori";

/**
 * Percorsi a binario dei moduli: lo stato di ogni passo si calcola dai dati veri.
 * Il primo passo obbligatorio non fatto è "ora", i successivi "dopo"; i facoltativi
 * non bloccano. Nessun passo si inventa: se un dato non è noto al sito, il passo non c'è.
 * Il titolo dice cosa fare e comincia con un verbo: scritto al participio («Costi GLS salvati») sembrava già fatto.
 */
export type StatoPasso = "fatto" | "ora" | "dopo" | "facoltativo";
export type PassoDef = {
  id: string; titolo: string; href?: string; fatto: boolean; facoltativo?: boolean; nota?: string;
  /** qualcosa che resta aperto senza fermare il percorso («3 richieste ancora aperte»): si legge anche quando è tutto fatto */
  resta?: string;
};
/** `facoltativo` resta scritto anche quando il passo è fatto: non entra mai nel conto «N di M passi» */
export type Passo = Omit<PassoDef, "fatto"> & { stato: StatoPasso };
export type Percorso = {
  id: string; titolo: string; passi: Passo[];
  /** quello che il sito non sa di questo lavoro, in una frase: finché c'è, il lavoro non è mai «tutto fatto», nemmeno con tutti i passi a posto */
  nonSo?: string;
};

export function stati(passi: PassoDef[]): Passo[] {
  let trovato = false;
  return passi.map(({ fatto, ...p }) => {
    if (fatto) return { ...p, stato: "fatto" as const };
    if (p.facoltativo) return { ...p, stato: "facoltativo" as const };
    if (!trovato) { trovato = true; return { ...p, stato: "ora" as const }; }
    return { ...p, stato: "dopo" as const };
  });
}

export const prossimo = (p: Percorso) => p.passi.find((x) => x.stato === "ora") ?? null;
/** Tutto fatto: nessun passo da fare e niente che il sito non sappia. */
export const completato = (p: Percorso) => !p.nonSo && p.passi.every((x) => x.stato === "fatto" || x.stato === "facoltativo");
/** Cosa resta aperto in un percorso, in ordine di passo. */
export const cosaResta = (p: Percorso) => p.passi.flatMap((x) => (x.resta ? [x.resta] : []));

const it = (m: string) => m.split("-").reverse().join("/");
const ggmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** da una data con l'ora al giorno di Roma, GG/MM/AAAA */
const giornoRoma = (il: string) => it(new Date(il).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }));
const elenco = (xs: readonly string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const giorniTra = (da: string, a: string) => Math.round((Date.parse(a) - Date.parse(da)) / 864e5);
/** «mancano 3 su 14: DER1 dipendenti, DLO4 dipendenti e DLO4 somministrati»; se sono tante, le prime tre e quante altre. */
function mancanoSu(chiavi: readonly string[], su: number): string | undefined {
  const mancano = chiavi.map((k) => k.replace(/ SIC$/, " dipendenti").replace(/ STD$/, " somministrati"));
  const n = mancano.length;
  if (!n) return undefined;
  const quali = n === su ? "" : n > 4 ? `: ${mancano.slice(0, 3).join(", ")} e altri ${n - 3}` : `: ${elenco(mancano)}`;
  return `${n === 1 ? "manca" : "mancano"} ${n} su ${su}${quali}`;
}

/**
 * I passi che una pagina propone sotto il suo esito («e adesso?», `PassoDopo`): titolo e indirizzo sono scritti qui una volta
 * sola e li usano anche i percorsi in testa alle pagine, così le due guide non possono dire cose diverse.
 */
export const PASSO = {
  verifica: (mese?: string) => ({ titolo: "Fai la Verifica tracking", href: `/presenze/verifica${mese ? `?mese=${mese}` : ""}` }),
  /** senza mese quando è ancora aperto: la pagina del Fine mese si apre sempre sul mese scorso */
  fineMese: (mese?: string) => ({ titolo: `Fai il controllo di fine mese ${mese ? `di ${meseScritto(mese)} ` : ""}con Zucchetti`, href: "/presenze/fine-mese" }),
  stimaCosti: (mese: string) => ({ titolo: `Calcola e salva la stima dei somministrati di ${meseScritto(mese)}`, href: `/costi/fine-mese?mese=${mese}` }),
};
export type PassoSotto = { titolo: string; href: string };

/** Il giro del portale Amazon di oggi: un passo solo. `fattoAlle` = «14:32», null se oggi nessuno l'ha ancora fatto. */
export function percorsoGiro(x: { orario: string; fattoAlle: string | null }): Percorso {
  return {
    id: "giro-portale", titolo: `Giro del portale di oggi${x.fattoAlle ? `, fatto alle ${x.fattoAlle}` : ` (dalle ${x.orario})`}`,
    passi: stati([{ id: "giro", titolo: "Fai il giro del portale: entra in logistics.amazon.it e premi il preferito", href: "/portale-amazon", fatto: !!x.fattoAlle }]),
  };
}

/**
 * I file che GLS dà ogni giorno, solo per gli ultimi giorni in cui sono attesi (anche a cavallo di due mesi): lo storico che
 * manca non deve tenere aperto il lavoro di tutti i giorni. Le caselle sono quelle della pagina File GLS: un file segnato
 * «non c'è» e le stampe del sabato non mancano.
 */
export function percorsoFileGls(giorni: readonly GiornoFile[]): Percorso {
  const conBuchi = giorni.filter((g) => g.manca.length).map((g) => g.giorno).sort(), file = giorni.reduce((t, g) => t + g.manca.length, 0);
  const primo = conBuchi[0], ultimo = conBuchi[conBuchi.length - 1];
  return {
    id: "file-gls", titolo: `File GLS degli ultimi ${giorni.length} giorni di lavoro`,
    passi: stati([{
      id: "file", titolo: "Carica i file che mancano, o segna quelli che non ci sono", href: ultimo ? `/gls/file?mese=${ultimo.slice(0, 7)}#manca` : "/gls/file", fatto: file === 0,
      nota: !file ? undefined : `${file === 1 ? "manca 1 file" : `mancano ${file} file`}${primo === ultimo ? `, del ${ggmm(primo)}` : `, dal ${ggmm(primo)} al ${ggmm(ultimo)}`}`,
    }]),
  };
}

/** Il controllo di ogni mattina di GLS (titolare 27/12/2026): le giornate con i file completi che nessuno ha ancora chiuso. I file che mancano sono già nel lavoro qui sopra. */
export function percorsoMattinaGls(x: { aperte: readonly string[] }): Percorso {
  const xs = [...x.aperte].sort(), primo = xs[0];
  return {
    id: "mattina-gls", titolo: "Controllo di ogni mattina di GLS",
    passi: stati([{ id: "chiudi", titolo: primo ? `Controlla e chiudi il ${ggmm(primo)}` : "Controlla e chiudi le giornate con i file completi", href: primo ? `/gls/mattina?giorno=${primo}` : "/gls/mattina", fatto: !xs.length, nota: xs.length > 1 ? `${xs.length === 2 ? "e un altro" : `e altri ${xs.length - 1}`}, fino al ${ggmm(xs[xs.length - 1])}` : undefined }]),
  };
}

/**
 * Il mese di GLS appena chiuso, in fila: Zucchetti, presenze, mandato, costi, payroll (titolare 24/12/2026). Un passo a null
 * non è di questa persona: la sua pagina non la apre, e il titolo nomina solo la parte che vede. Uno di cui il sito non sa se
 * è fatto (`NON_SO`) non è un passo ma si dice in `nonSo`, così il mese non risulta mai «tutto fatto». Il mandato è un lavoro
 * di ogni giorno: qui conta solo che copra tutto il mese. Null = nessun passo da mostrare.
 */
export function percorsoGls(x: {
  mese: string; zucchetti: StatoLavoro | null; verifica: StatoLavoro | null;
  /** i giorni attesi del mese senza mandato (le regole di File GLS) e la pagina in cui questa persona lo carica */ mandato: { mancano: readonly string[]; href: string } | null;
  /** i costi salvati nel conto economico: il giorno dell'ultima volta (null se mai) e se la busta era stimata */ costi: { il: string | null; bustaStimata: boolean } | null;
  /** il payroll di GLS è già sul sito? E la pagina in cui questa persona lo carica */ payroll: { fatto: boolean; href: string } | null;
}): Percorso | null {
  const m = meseScritto(x.mese), g = x.mandato ? [...x.mandato.mancano].sort() : [];
  const passi: PassoDef[] = [
    ...(x.zucchetti && x.zucchetti !== NON_SO ? [{ id: "zucchetti", titolo: `Compila lo Zucchetti di GLS di ${m}`, href: "/presenze/gls/zucchetti", ...x.zucchetti }] : []),
    ...(x.verifica && x.verifica !== NON_SO ? [{ id: "verifica", titolo: `Verifica le presenze GLS di ${m}`, href: "/presenze/gls", ...x.verifica }] : []),
    ...(x.mandato ? [{ id: "mandato", titolo: `Completa i mandati di ${m}`, href: x.mandato.href, fatto: !g.length, nota: !g.length ? undefined : g.length === 1 ? `manca il ${ggmm(g[0])}` : `mancano ${g.length} giorni, dal ${ggmm(g[0])} al ${ggmm(g[g.length - 1])}` }] : []),
    ...(x.costi ? [{ id: "costi", titolo: `Salva i costi GLS di ${m}`, href: `/costi/gls?mese=${x.mese}`, fatto: !!x.costi.il, nota: x.costi.il ? `il ${it(x.costi.il)}` : undefined, resta: x.costi.il && x.costi.bustaStimata && x.payroll?.fatto ? `i costi GLS di ${m} hanno la busta stimata: adesso le paghe ci sono, vanno salvati di nuovo` : undefined }] : []),
    ...(x.payroll ? [{ id: "payroll", titolo: `Carica le paghe GLS di ${m} (payroll), quando arrivano`, href: x.payroll.href, fatto: x.payroll.fatto, facoltativo: true }] : []),
  ];
  if (!passi.length) return null;
  const parti = [...(x.zucchetti || x.verifica ? ["presenze"] : []), ...(x.mandato ? ["mandato"] : []), ...(x.costi ? ["costi"] : [])], nome = elenco(parti);
  const ignoti = [...(x.zucchetti === NON_SO ? ["se lo Zucchetti è stato compilato"] : []), ...(x.verifica === NON_SO ? ["se le presenze sono state verificate"] : [])];
  return {
    id: "gls-mese", titolo: `${parti.length === 3 ? "GLS," : `${nome[0].toUpperCase()}${nome.slice(1)} GLS di`} ${m}`, passi: stati(passi),
    ...(ignoti.length ? { nonSo: `Non so ${elenco(ignoti)}.` } : {}),
  };
}

/**
 * La stima di metà mese, i quattro passi del vademecum. Si vede solo quando è il momento (`metaMeseAperta`) e finché non è
 * fatta: è fatta quando qualcuno ha scaricato un foglio che arriva alla domenica prima del terzo lunedì. Se a quel foglio
 * mancavano dei file il lavoro è fatto lo stesso, ma la fascia resta e lo dice. Null = non c'è.
 */
export function percorsoMetaMese(x: {
  /** da `metaMeseAperta` */ mese: string; lunedi: string; finoA: string; stations: readonly string[];
  /** `verificheSalvate` fino a quella domenica */ verifiche: { stations: readonly string[]; ultima: string | null; finoA: string };
  /** quando è stato caricato l'ultimo file presenze GLS di quel mese; null = non c'è */ presenzeGls: string | null;
  /** l'ultimo file presenze GLS che nel nome non dice nessun mese: quale sia lo vede solo la pagina, aprendolo */ presenzeSenzaMese?: string | null;
  fogli: readonly FoglioMeta[];
}): Percorso | null {
  const serve = Number(x.finoA.slice(8)), ultimo = [...x.fogli].sort((a, b) => a.il.localeCompare(b.il)).at(-1);
  const buoni = x.fogli.filter((f) => f.giorno >= serve).sort((a, b) => a.il.localeCompare(b.il)), buono = buoni.at(-1);
  if (buoni.some((f) => !f.mancano)) return null;
  const pagina = `/costi/meta-mese?mese=${x.mese}`, ilFoglio = "Scarica il foglio e copialo nel file Stima Costi";
  const id = "meta-mese", titolo = `Stima di metà mese, ${giornoScritto(x.lunedi)}`;
  // scaricato, ma senza qualche file: non c'è più niente da fare per forza, e quello che manca resta detto
  if (buono) return { id, titolo, passi: stati([{ id: "foglio", titolo: ilFoglio, href: pagina, fatto: true, nota: `scaricato il ${ggmm(buono.il)}`, resta: `al foglio scaricato il ${ggmm(buono.il)} ${buono.mancano === 1 ? "mancava 1 file" : `mancavano ${buono.mancano} file`} tra tracking e presenze GLS` }]) };
  const gls = x.presenzeGls, ignoto = x.presenzeSenzaMese ?? null, glsFatto = !!gls && gls > x.finoA;
  const notaGls = gls && glsFatto ? `caricate il ${it(gls)}`
    : ignoto && (!gls || ignoto > x.finoA) ? `c'è un file del ${ggmm(ignoto)} che nel nome non dice il mese: lo controlla la pagina quando la apri`
    : gls ? `le ultime sono del ${ggmm(gls)}: servono fino al ${ggmm(x.finoA)}` : "non le trovo tra i file che puoi aprire";
  return {
    id, titolo,
    passi: stati([
      { id: "verifica", titolo: `${PASSO.verifica().titolo} di ${meseScritto(x.mese)}`, href: PASSO.verifica(x.mese).href, fatto: x.stations.every((s) => x.verifiche.stations.includes(s)), nota: notaVerifica(x.stations, x.verifiche, x.mese) },
      // un file caricato prima di quella domenica non può arrivarci: serve quello nuovo
      { id: "presenze-gls", titolo: `Carica le presenze GLS di ${meseScritto(x.mese)} (file Delivery)`, href: pagina, fatto: glsFatto, nota: notaGls },
      { id: "stima", titolo: `Calcola la stima fino al ${ggmm(x.finoA)}`, href: pagina, fatto: false, nota: ultimo ? `il foglio scaricato il ${ggmm(ultimo.il)} arriva al ${ultimo.giorno}` : undefined },
      { id: "foglio", titolo: ilFoglio, href: pagina, fatto: false },
    ]),
  };
}

/** Costi, giorno di chiusura del mese M. `mogVersione` = data del file MOG più recente (AAAA-MM-GG). */
export function percorsoCostiFineMese(x: { mese: string; oggi: string; anagraficaEtaMesi: number | null; aditMesePrec: boolean; mogVersione: string | null; stimaStd: boolean; stimaSic: boolean }): Percorso {
  return {
    id: "costi-fine-mese", titolo: `Chiusura dei costi di ${meseScritto(x.mese)}`,
    passi: stati([
      { id: "anagrafica", titolo: "Controlla che il file dei costi delle persone (CDL) non abbia più di 3 mesi", href: "/costi/parametri#anagrafica", fatto: x.anagraficaEtaMesi !== null && x.anagraficaEtaMesi <= 3, nota: x.anagraficaEtaMesi === null ? "manca" : x.anagraficaEtaMesi > 3 ? `ha ${x.anagraficaEtaMesi} mesi: chiedi a HR quello nuovo` : undefined },
      { id: "adit", titolo: "Carica la fattura dell'agenzia (ADIT) del mese prima", href: "/costi/consuntivo#carica", fatto: x.aditMesePrec },
      { id: "mog", titolo: "Carica il file MOG nuovo di Adecco", href: "/costi/parametri#mog", facoltativo: true, fatto: !!x.mogVersione && giorniTra(x.mogVersione, x.oggi) < GIORNI_FILE_MOG, nota: x.mogVersione ? `del ${it(x.mogVersione)}` : "nessun file caricato" },
      { id: "stima-std", ...PASSO.stimaCosti(x.mese), fatto: x.stimaStd },
      { id: "stima-sic", titolo: "Salva la stima dei dipendenti (busta del 27)", href: `/costi/fine-mese?mese=${x.mese}`, fatto: x.stimaSic },
      { id: "teams", titolo: "Manda il testo in Teams e scarica l'Excel", href: `/costi/fine-mese?mese=${x.mese}`, fatto: false, facoltativo: true },
    ]),
  };
}

/** Costi, consuntivo del mese M (ADIT di M e paga del 27 di M+1). */
export function percorsoConsuntivo(x: { mese: string; aditMese: boolean; reportOre: boolean; payrollMeseSucc: boolean; ricStd: boolean; ricSic: boolean }): Percorso {
  return {
    id: "costi-consuntivo", titolo: `Consuntivo di ${meseScritto(x.mese)}`,
    passi: stati([
      { id: "adit", titolo: `Carica la fattura dell'agenzia (ADIT) di ${meseScritto(x.mese)}: arriva circa 5 settimane dopo`, href: "/costi/consuntivo#carica", fatto: x.aditMese },
      { id: "report-ore", titolo: `Carica il Report ore lavorate di Adecco di ${meseScritto(x.mese)} (arriva con la stessa mail)`, href: "/costi/consuntivo#carica", fatto: x.reportOre, facoltativo: true },
      { id: "ric-std", titolo: "Guarda e salva il confronto dei somministrati", href: `/costi/consuntivo?mese=${x.mese}`, fatto: x.ricStd },
      { id: "payroll", titolo: "Carica le paghe del mese dopo (file «Costi del personale PS»), dopo il 27", href: "/costi/consuntivo#carica", fatto: x.payrollMeseSucc },
      { id: "ric-sic", titolo: "Guarda e salva il confronto dei dipendenti", href: `/costi/consuntivo?mese=${x.mese}`, fatto: x.ricSic },
      { id: "parametri", titolo: "Aggiorna i coefficienti (solo con l'ok del titolare)", href: `/costi/consuntivo?mese=${x.mese}`, fatto: false, facoltativo: true },
    ]),
  };
}

/**
 * Fatture Amazon della settimana: le porta il giro del portale, a mano si caricano solo quelle che mancano. Le righe restano
 * sul sito; copiarle nel proprio Excel è facoltativo, e il sito sa quante aspettano ancora (`inAttesa`).
 */
export function percorsoFatture(x: { importateSettimana: number; ultima: string | null; inAttesa: number }): Percorso {
  const n = x.inAttesa;
  return {
    id: "fatture-lunedi", titolo: "Fatture della settimana",
    passi: stati([
      { id: "importa", titolo: "Porta sul sito le fatture nuove", href: "/fatture-amazon/importa", fatto: x.importateSettimana > 0, nota: x.ultima ? `ultima fattura del ${it(x.ultima)}` : undefined },
      { id: "file", titolo: "Copia le righe nel tuo Excel", href: "/fatture-amazon/importa", fatto: n === 0, facoltativo: true, resta: n ? `${n} ${n === 1 ? "fattura" : "fatture"} da copiare nel tuo Excel` : undefined },
    ]),
  };
}

/** Quali station non hanno ancora la verifica che serve, e fino a che giorno; se ci sono tutte, quando è stata fatta l'ultima. */
function notaVerifica(stations: readonly string[], v: { stations: readonly string[]; ultima: string | null; finoA: string }, mese: string): string | undefined {
  // prima della prima domenica del mese non c'è un giorno da nominare
  const senza = stations.filter((s) => !v.stations.includes(s)), fino = v.finoA.startsWith(mese) ? ` fino al ${ggmm(v.finoA)}` : "";
  if (senza.length === stations.length) return `nessuna station ancora verificata per intero${fino}`;
  if (senza.length) return `manca${senza.length > 1 ? "no" : ""} ${elenco(senza)}${fino}`;
  return v.ultima ? `l'ultima il ${it(v.ultima)}` : undefined;
}

/** Di quale mese parlano i file e la verifica: il mese scorso finché il suo Fine mese non è salvato tutto, poi quello in corso. */
export const meseDelleVerifiche = (x: { oreSalvate: OreSalvate; zucchettiSalvato: boolean; meseScorso: string; meseInCorso: string }) =>
  x.zucchettiSalvato && !x.oreSalvate.mancano.length ? x.meseInCorso : x.meseScorso;

/**
 * Presenze: gli stessi passi delle schede (file, verifica, fine mese). Il fine mese sono due fatti diversi: le ore salvate
 * (14 combinazioni, come il semaforo e i solleciti) e il controllo con Zucchetti salvato. La verifica è fatta solo se quelle
 * salvate, messe insieme, coprono tutte le station fino al giorno che serve (`verificheSalvate`): quella di un operations vale per le sue. Il controllo settimanale
 * non è un passo: serve a guardare i giorni uno per uno, e le risposte delle station stanno solo nella verifica (titolare 24/12/2026).
 */
export function percorsoPresenze(x: {
  /** il mese di cui si guardano i file e la verifica (`meseDelleVerifiche`) */ mese: string; stations: readonly string[];
  /** tracking che i controlli possono leggere dal sito */ file: readonly { station: string | null; tipo: string | null }[];
  /** le verifiche salvate del mese che contano (`verificheSalvate`) */ verifiche: { stations: readonly string[]; ultima: string | null; finoA: string };
  /** richieste della verifica ancora aperte, mese per mese: anche quelle del mese scorso, quando il Fine mese è già salvato */ richiesteAperte: readonly { mese: string; n: number }[];
  /** il mese scorso, quello del Fine mese */ meseFine: string; oreSalvate: OreSalvate; zucchettiSalvato: boolean;
  /** le due spunte «tracking mandati» del mese scorso: facoltative, il sito non manda niente. Senza, i due passi non ci sono */ invii?: Invii;
}): Percorso {
  const ci = new Set(x.file.map((f) => `${f.station} ${f.tipo}`)), attesi = x.stations.flatMap((s) => [`${s} SIC`, `${s} STD`]);
  const senzaFile = attesi.filter((k) => !ci.has(k)), senzaVerifica = x.stations.filter((s) => !x.verifiche.stations.includes(s));
  const invii = x.invii, aperte = x.richiesteAperte.filter((r) => r.n > 0).sort((a, b) => a.mese.localeCompare(b.mese));
  return {
    id: "presenze", titolo: "Presenze Amazon",
    passi: stati([
      { id: "archivio", titolo: `Carica i tracking di ${meseScritto(x.mese)}`, href: `/presenze/archivio?mese=${x.mese}`, fatto: !senzaFile.length, nota: mancanoSu(senzaFile, attesi.length) },
      {
        id: "verifica", titolo: `${PASSO.verifica().titolo} di ${meseScritto(x.mese)}`, href: PASSO.verifica(x.mese).href, fatto: !senzaVerifica.length,
        nota: notaVerifica(x.stations, x.verifiche, x.mese),
        resta: aperte.length ? aperte.map((r) => `${r.n} ${r.n === 1 ? "richiesta" : "richieste"} di ${meseScritto(r.mese)} ancora ${r.n === 1 ? "aperta" : "aperte"} nella verifica`).join(", ") : undefined,
      },
      { id: "ore", titolo: `Salva le ore di ${meseScritto(x.meseFine)}`, href: PASSO.fineMese().href, fatto: !x.oreSalvate.mancano.length, nota: mancanoSu(x.oreSalvate.mancano, x.oreSalvate.su) },
      { id: "fine-mese", ...PASSO.fineMese(x.meseFine), fatto: x.zucchettiSalvato, nota: x.zucchettiSalvato ? "salvato" : "è fatto quando premi «Salva il controllo»" },
      ...(invii ? DESTINATARI.map((d) => ({ id: `invio-${d.toLowerCase()}`, titolo: INVIO[d].passo, href: `/presenze/fine-mese?mese=${x.meseFine}#invio`, facoltativo: true, fatto: !!invii[d], nota: invii[d] ? `segnato il ${giornoRoma(invii[d]!.il)}${invii[d]!.da ? ` da ${invii[d]!.da}` : ""}` : undefined })) : []),
    ]),
  };
}

/** Da quanti giorni un'anagrafica Telepass o fuel card conta come aggiornata. */
const GIORNI_ANAGRAFICHE = 35;

/**
 * Telepass e carburante del mese M. Le due anagrafiche si caricano solo quando arriva una mail di cambi: facoltative.
 * Un'elaborazione salvata prima della fine del mese non è fatta: la stessa regola di «Stato del mese» (`statoElaborazione`).
 */
export function percorsoTelepass(x: { mese: string; oggi: string; anagrafiche: { telepass: string | null; fuelcard: string | null }; telepass: StatoElaborazione; q8: StatoElaborazione; /** le anomalie dell'ultima elaborazione, le stesse di «Stato del mese» */ anomalie?: { telepass: number; q8: number } }): Percorso {
  const { telepass, fuelcard } = x.anagrafiche, fresca = (d: string | null) => !!d && giorniTra(d, x.oggi) <= GIORNI_ANAGRAFICHE;
  const quando = (d: string | null) => (d ? `del ${it(d)}` : "mai caricata");
  const aperte = (e: StatoElaborazione, n: number | undefined, di: string) => (e.stato === "FATTO" && n ? `${n} ${n === 1 ? "caso" : "casi"} da guardare nel file di ${di}` : undefined);
  const presto = (e: StatoElaborazione) => (e.stato === "PRIMA" ? `caricato il ${e.il}, prima della fine del mese: va rifatto` : null), doveQ8 = `sta in ${percorsoMenu("/carburante-telepass/q8")}`;
  return {
    id: "telepass", titolo: `Telepass e gasolio di ${meseScritto(x.mese)}`,
    passi: stati([
      { id: "anagrafiche", titolo: "Aggiorna Fuel card e Telepass, solo se una mail dice che qualcosa è cambiato", href: "/carburante-telepass/anagrafiche", fatto: fresca(telepass) && fresca(fuelcard), facoltativo: true, nota: `Telepass ${quando(telepass)}, fuel card ${quando(fuelcard)}` },
      { id: "telepass", titolo: `Carica il file di Telepass di ${meseScritto(x.mese)} e salvalo`, href: "/carburante-telepass/telepass", fatto: x.telepass.stato === "FATTO", nota: presto(x.telepass) ?? undefined, resta: aperte(x.telepass, x.anomalie?.telepass, "Telepass") },
      { id: "q8", titolo: `Carica il file di Q8 di ${meseScritto(x.mese)} e salvalo`, href: "/carburante-telepass/q8", fatto: x.q8.stato === "FATTO", nota: [presto(x.q8), doveQ8].filter(Boolean).join("; "), resta: aperte(x.q8, x.anomalie?.q8, "Q8") },
    ]),
  };
}

export type DaFare = { id: string; titolo: string; completo: boolean; fatti: number; obbligatori: number; prossimo: Passo | null; /** cosa resta aperto senza fermare il lavoro */ resta: string[]; /** quello che il sito non sa: senza un prossimo passo il lavoro non è né aperto né fatto */ nonSo: string | null };

/** Riepilogo per la Home: per ogni percorso quanti passi obbligatori sono fatti e il prossimo; prima quelli da fare. */
export function daFare(percorsi: Percorso[]): DaFare[] {
  return percorsi
    .map((p) => {
      const obb = p.passi.filter((x) => !x.facoltativo);
      return { id: p.id, titolo: p.titolo, completo: completato(p), fatti: obb.filter((x) => x.stato === "fatto").length, obbligatori: obb.length, prossimo: prossimo(p), resta: cosaResta(p), nonSo: p.nonSo ?? null };
    })
    .sort((a, b) => Number(a.completo) - Number(b.completo));
}
