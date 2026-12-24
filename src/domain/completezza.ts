/**
 * Registro di completezza (prompt «sito intelligente», fase 1, titolare 15/12/2026): per ogni tipo di dato, station e mese
 * il sito dice se il dato c'è, se è atteso (non ancora dovuto), se manca (scadenza passata), chi lo deve dare e quali conti
 * restano bloccati. Regole pure, senza database: le letture stanno in src/lib/completezza.ts.
 *
 * Stati (titolare: «sì ai tre stati atteso/mancante/c'è»):
 * - ok: c'è;
 * - parziale: dato a giorni, arrivato fino a un giorno ma in regola con la scadenza (le fatture del 10/12 non sono in ritardo il 15/12);
 * - utile: giallo «atteso ma utile», solo il tracking del mese in corso dal giorno 20 (serve alle stime di metà mese);
 * - atteso: grigio, non ancora dovuto;
 * - mancante: rosso, scadenza passata. È un punto cieco;
 * - prima: il sito non raccoglieva ancora questo dato (mesi prima del primo caricamento): non è un buco.
 */
export type StatoCella = "ok" | "parziale" | "utile" | "atteso" | "mancante" | "prima";
export type Cella = { stato: StatoCella; finoAl: string | null; scadenza: string; nota: string };

export type IdDominio = "presenze-sic" | "presenze-std" | "presenze-gls" | "buste-sic" | "buste-std" | "fatturato" | "portale" | "carburante" | "pedaggi" | "telematica" | "consuntivo" | "adit" | "payroll" | "harmony" | "incentivi" | "certificati";

export type Dominio = {
  id: IdDominio; nome: string; gruppo: "Persone" | "Soldi" | "Mezzi";
  /** chi lo deve dare: solo il ruolo; il nome si scrive in configurazione (completezza.responsabili) */
  ruolo: string;
  /** i conti che restano bloccati o stimati quando il dato non c'è */
  blocca: string[];
  href: string;
  /** mese = un file per mese; giorno = dati giorno per giorno */
  tipo: "mese" | "giorno";
  /** dati a giorni: quanti giorni dopo un giorno il dato è dovuto */
  ritardo?: number;
  /** dati a mese: il giorno entro cui il mese è dovuto */
  scadenza?: (mese: string) => string;
  /** cosa vuol dire il mese della colonna per questo dato */
  mese: string;
  /** regola della scadenza in una riga, per la "i" */
  regola: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const meseDi = (giorno: string) => giorno.slice(0, 7);
export const ultimoGiorno = (mese: string) => { const [a, m] = mese.split("-").map(Number); return `${mese}-${pad(new Date(Date.UTC(a, m, 0)).getUTCDate())}`; };
export const meseSpostato = (mese: string, n: number) => { const [a, m] = mese.split("-").map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
export const giornoSpostato = (giorno: string, n: number) => { const d = new Date(`${giorno}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const giornoDel = (mese: string, g: number) => `${mese}-${pad(g)}`;
export const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const gma = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * I tipi di dato del registro. Scadenze decise dal titolare il 15/12/2026, tutte confermate: tracking entro il 5 del mese dopo,
 * buste entro il 27 del mese dopo, ADIT entro 5 settimane, fatture entro 7 giorni, Q8 entro il 7 del mese dopo, Telepass entro
 * la fine del mese dopo, consuntivo entro la fine del secondo mese dopo, payroll entro il 10 del secondo mese dopo, portale 3 giorni, telematica 2.
 */
export const DOMINI: Dominio[] = [
  { id: "presenze-sic", nome: "Presenze SIC (tracking)", gruppo: "Persone", ruolo: "Operations della station, poi Fine mese in Presenze", href: "/presenze/fine-mese", tipo: "mese",
    mese: "mese di lavoro", scadenza: (m) => giornoDel(meseSpostato(m, 1), 5), regola: "entro il 5 del mese dopo; dal 20 del mese in corso è giallo, perché serve alla stima di metà mese",
    blocca: ["stima del costo SIC del mese (Costi)", "personale del mese nel Conto economico e nel Cruscotto", "saldi di ferie e permessi prima della busta"] },
  { id: "presenze-std", nome: "Presenze STD (tracking)", gruppo: "Persone", ruolo: "Operations della station, poi Fine mese in Presenze", href: "/presenze/fine-mese", tipo: "mese",
    mese: "mese di lavoro", scadenza: (m) => giornoDel(meseSpostato(m, 1), 5), regola: "entro il 5 del mese dopo; dal 20 del mese in corso è giallo, perché serve alla stima di metà mese",
    blocca: ["stima del costo STD del mese (Costi)", "confronto con le ore pagate da Adecco", "personale del mese nel Conto economico e nel Cruscotto"] },
  { id: "presenze-gls", nome: "Presenze GLS (Castel Maggiore)", gruppo: "Persone", ruolo: "Chi segue GLS, in Costi GLS", href: "/costi/gls", tipo: "mese",
    mese: "mese di lavoro (costi GLS salvati nel mese dopo)", scadenza: (m) => giornoDel(meseSpostato(m, 1), 5), regola: "entro il 5 del mese dopo, come il tracking: c'è quando in Costi GLS sono salvati i costi del mese dopo, che si fanno dalle presenze di questo",
    blocca: ["costi GLS del mese dopo", "fattura open book GLS stimata", "GLS nel Conto economico"] },
  { id: "buste-sic", nome: "Buste paga SIC", gruppo: "Persone", ruolo: "Sessione di Claude, dai PDF del titolare", href: "/personale-buste/archivio?vista=persone", tipo: "mese",
    mese: "mese della busta", scadenza: (m) => giornoDel(meseSpostato(m, 1), 27), regola: "entro il 27 del mese dopo",
    blocca: ["costo per rotta dei SIC", "controlli sulle buste", "saldi di ferie, ROL ed ex festività", "case dei lavoratori per la telematica (DER2 e GLS)"] },
  { id: "buste-std", nome: "Buste paga STD", gruppo: "Persone", ruolo: "Sessione di Claude, dai PDF dell'agenzia", href: "/personale-buste/archivio?vista=persone", tipo: "mese",
    mese: "mese della busta", scadenza: (m) => giornoDel(meseSpostato(m, 1), 27), regola: "entro il 27 del mese dopo, come i SIC",
    blocca: ["saldi di ferie e permessi degli STD", "controlli sulle buste STD"] },
  // registro dei certificati di malattia: il titolare carica un file nuovo una volta a settimana. Scadenza decisa da lui il
  // 22/12/2026 («porta la soglia a 8 giorni»; prima 4): è la stessa soglia oltre cui «chi è in malattia oggi» non si può più dire
  { id: "certificati", nome: "Certificati di malattia", gruppo: "Persone", ruolo: "Titolare (file «Malattie» dell'azienda)", href: "/personale-assenze/certificati#carica", tipo: "giorno", ritardo: 8,
    mese: "giorni di rilascio dei certificati", regola: "ogni giorno entro 8 giorni: il file arriva una volta a settimana",
    blocca: ["chi è in malattia oggi (Persone per le rotte)", "tracking contro certificati, prima di Fine mese", "controllo della carenza di malattia con i certificati"] },
  { id: "fatturato", nome: "Fatture Amazon", gruppo: "Soldi", ruolo: "Ufficio (Importa PDF) o giro del portale", href: "/fatture-amazon/importa", tipo: "giorno", ritardo: 7,
    mese: "giorni di servizio del mese", regola: "ogni giorno entro 7 giorni",
    blocca: ["fatturato e rotte (Cruscotto, Fatturato)", "ricavi del Conto economico", "rimborso carburante", "ricavo per pacco"] },
  { id: "portale", nome: "Portale Amazon (pacchi e rotte)", gruppo: "Soldi", ruolo: "Giro del portale delle 14", href: "/portale-amazon", tipo: "giorno", ritardo: 3,
    mese: "giorni del mese", regola: "ogni giorno entro 3 giorni (il giro si fa ogni giorno alle 14)",
    blocca: ["costo, ricavo e margine per pacco", "DNR dei driver", "rotte contro forecast"] },
  // Harmony (titolare 16/12/2026, fase 1: ZIP settimanale caricato a mano). Scadenza confermata dal titolare il 16/12/2026: 7 giorni, perché
  // lo ZIP è settimanale e il portale lo tiene 4 settimane. Si segue solo per le station di cui è già arrivato almeno un file.
  { id: "harmony", nome: "Harmony (rotte e km pagati)", gruppo: "Soldi", ruolo: "Chi fa il giro del portale (ZIP settimanale di Harmony)", href: "/portale-amazon#harmony", tipo: "giorno", ritardo: 7,
    mese: "giorni del mese", regola: "ogni giorno entro 7 giorni (lo ZIP è settimanale); solo le station di cui è già arrivato un file",
    blocca: ["km pagati da Amazon per rotta", "rotte pagate prima della fattura"] },
  // Incentivi Peak (kit del 16/12/2026): la fattura «Incentivo stagionale» arriva 2 settimane dopo la settimana servita (FAQ D15) e
  // il kit la dà mancante una settimana dopo: un giorno è dovuto entro 27 giorni (domenica + 6 + 14 + 7). Solo i mesi del P2.
  { id: "incentivi", nome: "Fatture incentivo Peak", gruppo: "Soldi", ruolo: "Ufficio (Importa PDF) o giro del portale", href: "/incentivi-peak#verifica", tipo: "giorno", ritardo: 27,
    mese: "giorni di servizio del Peak", regola: "ogni settimana di servizio entro 3 settimane dalla fine (fattura 2 settimane dopo + 1 di tolleranza); solo nei mesi del P2",
    blocca: ["verifica degli incentivi Peak (pagato contro calcolato)", "scadenza dei ricorsi"] },
  { id: "carburante", nome: "Carburante Q8", gruppo: "Mezzi", ruolo: "Ufficio (export Q8)", href: "/carburante-telepass/q8", tipo: "giorno",
    // il file Q8 arriva una volta al mese: tutto il mese entro il 7 del mese dopo (titolare 15/12/2026: «un rosso permanente non è un allarme»)
    scadenza: (m) => giornoDel(meseSpostato(m, 1), 7),
    mese: "giorni del mese", regola: "tutto il mese entro il 7 del mese dopo (il file arriva una volta al mese)",
    blocca: ["carburante lordo e netto per rotta (Cruscotto)", "carburante nel Conto economico", "Carburante e km"] },
  { id: "pedaggi", nome: "Telepass (pedaggi e Area C)", gruppo: "Mezzi", ruolo: "Ufficio (CSV Telepass)", href: "/carburante-telepass/telepass", tipo: "mese",
    mese: "mese dei passaggi", scadenza: (m) => ultimoGiorno(meseSpostato(m, 1)), regola: "entro la fine del mese dopo",
    blocca: ["pedaggi e parcheggi nel Conto economico", "Rimborsi"] },
  { id: "telematica", nome: "Telematica dei furgoni", gruppo: "Mezzi", ruolo: "Automatica, ogni notte", href: "/telematica/mese#scarico", tipo: "giorno", ritardo: 2,
    mese: "giorni del mese", regola: "ogni giorno entro 2 giorni: si scarica da sola",
    blocca: ["furgoni la notte a casa", "giornata di consegna", "km e rifornimenti visti dai furgoni"] },
  { id: "consuntivo", nome: "Consuntivo contabile", gruppo: "Soldi", ruolo: "Titolare (file della contabilità)", href: "/fatture-amazon/rimborsi/consuntivo", tipo: "mese",
    mese: "mese contabile", scadenza: (m) => ultimoGiorno(meseSpostato(m, 2)), regola: "entro la fine del secondo mese dopo",
    blocca: ["costi veri del personale e dei furgoni per rotta (Cruscotto): dove manca vale la stima", "Rimborsi con i costi registrati"] },
  { id: "adit", nome: "ADIT (fattura Adecco)", gruppo: "Soldi", ruolo: "Titolare (mail di Adecco)", href: "/costi/consuntivo", tipo: "mese",
    mese: "mese di competenza", scadenza: (m) => giornoSpostato(ultimoGiorno(m), 35), regola: "entro 5 settimane dalla fine del mese",
    blocca: ["costo vero degli STD (Costo del personale → Consuntivo)", "costo per pacco degli STD"] },
  { id: "payroll", nome: "Payroll Amazon (Costi del personale PS)", gruppo: "Soldi", ruolo: "Titolare (report payroll)", href: "/costi/consuntivo", tipo: "mese",
    mese: "mese di paga", scadenza: (m) => giornoDel(meseSpostato(m, 2), 10), regola: "entro il 10 del secondo mese dopo",
    blocca: ["costo vero dei SIC", "costo della malattia", "costo per rotta nei mesi senza busta"] },
];

export const DOMINIO = Object.fromEntries(DOMINI.map((d) => [d.id, d])) as Record<IdDominio, Dominio>;

/** Dato a mese: c'è, atteso (con il giallo del tracking dal 20), mancante. `fileCaricato` = file del tracking già caricato in Presenze. */
export function cellaMese(d: Dominio, mese: string, oggi: string, presente: boolean, opz: { inizio?: string | null; fileCaricato?: boolean } = {}): Cella {
  const scadenza = d.scadenza!(mese);
  if (presente) return { stato: "ok", finoAl: null, scadenza, nota: "c'è" };
  if (opz.inizio && mese < opz.inizio) return { stato: "prima", finoAl: null, scadenza, nota: "il sito non raccoglieva ancora questo dato" };
  if (oggi > scadenza) return { stato: "mancante", finoAl: null, scadenza, nota: `manca: doveva arrivare entro il ${gma(scadenza)}` };
  const tracking = d.id === "presenze-sic" || d.id === "presenze-std";
  if (tracking && mese === meseDi(oggi) && Number(oggi.slice(8, 10)) >= 20) {
    return opz.fileCaricato
      ? { stato: "parziale", finoAl: null, scadenza, nota: `file del tracking caricato in Presenze; il Fine mese si fa entro il ${gma(scadenza)}` }
      : { stato: "utile", finoAl: null, scadenza, nota: `atteso entro il ${gma(scadenza)}, ma già utile per la stima di metà mese` };
  }
  return { stato: "atteso", finoAl: null, scadenza, nota: `atteso entro il ${gma(scadenza)}` };
}

/**
 * Dato a giorni: ogni giorno è dovuto `ritardo` giorni dopo. `finoAl` = ultimo giorno del mese con dati (null = nessuno).
 * `dopo` = ci sono già dati dei mesi seguenti: il mese è chiuso anche se l'ultimo giorno non ha righe (nessun rifornimento il 31).
 */
export function cellaGiorni(d: Dominio, mese: string, oggi: string, finoAl: string | null, opz: { inizio?: string | null; dopo?: boolean } = {}): Cella {
  const fine = ultimoGiorno(mese);
  // dati a giorni con una scadenza per tutto il mese (Q8): prima della scadenza non è dovuto nessun giorno, dopo tutti
  const dovutoFino = d.scadenza ? (oggi > d.scadenza(mese) ? fine : giornoSpostato(`${mese}-01`, -1)) : [fine, giornoSpostato(oggi, -(d.ritardo ?? 0))].sort()[0];
  const scadenza = d.scadenza ? d.scadenza(mese) : giornoSpostato(fine, d.ritardo ?? 0);
  if (finoAl && (finoAl >= fine || opz.dopo)) return { stato: "ok", finoAl, scadenza, nota: finoAl >= fine ? "c'è tutto il mese" : `c'è: ultimo giorno con righe il ${gma(finoAl)}, poi ci sono già i mesi dopo` };
  if (opz.inizio && fine < opz.inizio) return { stato: "prima", finoAl, scadenza, nota: "il sito non raccoglieva ancora questo dato" };
  if (dovutoFino < `${mese}-01`) {
    if (d.scadenza) return finoAl ? { stato: "parziale", finoAl, scadenza, nota: `fino al ${gma(finoAl)}: in regola, il mese intero è dovuto entro il ${gma(scadenza)}` } : { stato: "atteso", finoAl, scadenza, nota: `atteso entro il ${gma(scadenza)}` };
    return { stato: "atteso", finoAl, scadenza, nota: `il primo giorno è dovuto il ${gma(giornoSpostato(`${mese}-01`, d.ritardo ?? 0))}` };
  }
  if (finoAl && finoAl >= dovutoFino) return { stato: "parziale", finoAl, scadenza, nota: `fino al ${gma(finoAl)}: in regola (ogni giorno entro ${d.ritardo} giorni)` };
  const dal = finoAl ? giornoSpostato(finoAl, 1) : `${mese}-01`;
  return { stato: "mancante", finoAl, scadenza, nota: `manca dal ${gma(dal)}: i giorni fino al ${gma(dovutoFino)} dovevano già esserci` };
}

/** Il peggiore tra più celle, per i riepiloghi: mancante > utile > atteso > parziale > ok > prima. */
export function cellaPeggiore(celle: Cella[]): StatoCella {
  const ordine: StatoCella[] = ["mancante", "utile", "atteso", "parziale", "ok", "prima"];
  return ordine.find((s) => celle.some((c) => c.stato === s)) ?? "ok";
}

export const ETICHETTA_CELLA: Record<StatoCella, string> = { ok: "c'è", parziale: "in regola", utile: "atteso, utile", atteso: "atteso", mancante: "manca", prima: "—" };

/**
 * Responsabili dalla configurazione: righe «id: nome» (completezza.responsabili). Nel codice solo i ruoli (regola del titolare).
 * Le righe con un id che non esiste si ignorano.
 */
export function responsabili(righe: string[]): Partial<Record<IdDominio, string>> {
  const out: Partial<Record<IdDominio, string>> = {};
  for (const r of righe) {
    const i = r.indexOf(":");
    if (i < 0) continue;
    const id = r.slice(0, i).trim() as IdDominio, nome = r.slice(i + 1).trim();
    if (DOMINIO[id] && nome) out[id] = nome;
  }
  return out;
}

/** `mai` = il sito non ha mai ricevuto questo dato: manca da sempre, non da un mese preciso. */
/** I dati la cui pagina sa aprirsi sul mese che manca (`?mese=`): senza, un buco del mese scorso aprirebbe il mese in corso. */
const APRE_IL_MESE = new Set<IdDominio>(["telematica", "presenze-sic", "presenze-std"]);
/** Dove si rimedia a un dato che manca, sul mese che manca se la pagina lo legge. */
export function hrefBuco(id: IdDominio, mese?: string | null): string {
  const { href } = DOMINIO[id];
  if (!mese || !APRE_IL_MESE.has(id)) return href;
  const [pagina, ancora] = href.split("#");
  return `${pagina}?mese=${mese}${ancora ? `#${ancora}` : ""}`;
}

export type RigaRegistro = { dominio: IdDominio; station: string; celle: Record<string, Cella>; mancaDal: string | null; mai: boolean };

/** Punti ciechi: righe (dato × station) con almeno un mese mancante. Zero problemi solo se zero punti ciechi. */
export const puntiCiechi = (righe: RigaRegistro[]) => righe.filter((r) => Object.values(r.celle).some((c) => c.stato === "mancante"));

/**
 * Una frase per mese, per la testa del Conto economico e del Cruscotto: cosa non è completo in quel mese, dato per dato
 * («Fatture Amazon fino al 10/12, in regola · Presenze SIC attese entro il 05/01/2027 · Telepass: manca»). Vuota se è tutto completo.
 */
export function fraseMese(righe: RigaRegistro[], mese: string, domini: IdDominio[]): { testo: string; dominio: IdDominio; stato: StatoCella }[] {
  const out: { testo: string; dominio: IdDominio; stato: StatoCella }[] = [];
  for (const id of domini) {
    const celle = righe.filter((r) => r.dominio === id).map((r) => ({ st: r.station, c: r.celle[mese] })).filter((x) => x.c);
    if (!celle.length) continue;
    const peggio = cellaPeggiore(celle.map((x) => x.c));
    if (peggio === "ok" || peggio === "prima") continue;
    const d = DOMINIO[id];
    const quali = (s: StatoCella) => celle.filter((x) => x.c.stato === s).map((x) => x.st);
    const stazioni = (xs: string[]) => (xs.length === celle.length ? "" : ` (${xs.join(", ")})`);
    if (peggio === "mancante") {
      const fino = celle.filter((x) => x.c.stato === "mancante").map((x) => x.c.finoAl).filter((x): x is string => !!x).sort()[0];
      out.push({ dominio: id, stato: peggio, testo: d.tipo === "giorno" && fino ? `${d.nome} fino al ${gm(fino)}, in ritardo${stazioni(quali("mancante"))}` : `${d.nome}: manca${stazioni(quali("mancante"))}` });
    }
    else if (peggio === "utile" || peggio === "atteso") out.push({ dominio: id, stato: peggio, testo: `${d.nome}: atteso entro il ${gma(celle[0].c.scadenza)}` });
    else {
      const fino = celle.map((x) => x.c.finoAl).filter((x): x is string => !!x).sort()[0];
      out.push({ dominio: id, stato: peggio, testo: d.tipo === "giorno" && fino ? `${d.nome} fino al ${gm(fino)}` : `${d.nome}: parziale` });
    }
  }
  return out;
}

/**
 * La riga chiusa degli avvisi di un mese, sotto i numeri (Conto economico, Rimborsi): dice subito cosa manca, il resto si apre.
 * Prima quello che manca oltre la scadenza (rosso), al massimo tre voci. `altro` = cose del conto che il registro non conosce.
 * `frasi` null = il registro non si legge: non vuol dire che il mese è completo. Niente riga (null) se non c'è niente da dire.
 */
export function rigaAvvisi(nomeMese: string, frasi: { testo: string; stato: StatoCella }[] | null, altro: string[] = []): { testo: string; rosso: boolean } | null {
  const rosso = !!frasi?.some((f) => f.stato === "mancante"), extra = altro.join(" · ");
  if (!frasi) return { testo: `Non riesco a leggere se ${nomeMese} è completo: riprova tra poco${extra ? `. Intanto: ${extra}` : ""}.`, rosso };
  if (!frasi.length) return extra ? { testo: `${nomeMese}: ${extra}.`, rosso } : null;
  const inOrdine = [...frasi.filter((f) => f.stato === "mancante"), ...frasi.filter((f) => f.stato !== "mancante")].map((f) => f.testo);
  const resto = inOrdine.length - 3;
  return { testo: `${nomeMese} non è completo: ${inOrdine.slice(0, 3).join(" · ")}${resto > 0 ? ` e ${resto === 1 ? "un altro dato" : `altri ${resto} dati`}` : ""}${extra ? ` · ${extra}` : ""}.`, rosso };
}
