/**
 * Dal testo "da dove arriva" di una spiegazione alle pagine del sito dove quel dato si può vedere all'origine.
 * Serve alla "i": chi si chiede "da dove viene?" clicca e ci arriva. Le regole sono parole chiave sul testo della
 * fonte, così valgono per tutte le spiegazioni già scritte senza toccarle una per una.
 */
export type Fonte = { href: string; nome: string };

/** [parole che riconoscono la fonte, pagina dove la si vede, nome del collegamento]. L'ordine è quello di comparsa. */
const REGOLE: [RegExp, string, string][] = [
  [/archivio buste|cedolin|\blul\b|buste paga|\bbust[ae]\b/i, "/personale-buste/archivio?vista=persone", "Cedolini"],
  [/fattur[ae] (di )?amazon|fuel allowance|file aggregato|registro delle fatture/i, "/fatture-amazon/registro", "Registro delle fatture Amazon"],
  [/portale amazon|estrattore/i, "/costo-pacco/qualita", "Dati del portale: tornano?"],
  [/costo per pacco|costo di un pacco(?! (di )?gls)/i, "/costo-pacco", "Costo di un pacco Amazon"],
  // con la maiuscola è il nome della pagina: «le rotte previste» in una frase possono venire da altro
  [/[Ff]orecast|FORECAST|Rotte previste/, "/fatture-amazon/forecast", "Rotte previste"],
  [/\bq8\b|fuel card|carte carburante/i, "/carburante-telepass/q8", "Spesa Q8 del mese"],
  [/area c\b/i, "/carburante-telepass/area-c", "Area C"],
  [/telepass/i, "/carburante-telepass/telepass", "Telepass"],
  [/consuntivo contabile|contabilit[àa]/i, "/fatture-amazon/rimborsi/consuntivo", "Consuntivo contabile"],
  [/payroll|costi del personale ps/i, "/costi/consuntivo", "Payroll (consuntivo dei costi)"],
  [/\badit\b|fattur[ae] dell.agenzia/i, "/costi/parametri", "ADIT e parametri dei costi"],
  // «tariffe» da sola non basta: quelle delle rotte Amazon stanno tra le fatture, quelle dell'agenzia e delle trasferte nei costi
  [/tariffe (delle rotte|amazon)/i, "/fatture-amazon/tariffe", "Tariffe delle rotte"],
  [/anagrafica (dei costi|cdl)|\bcdl\b|tariffe (std|dell.agenzia|dell.adit|dei costi)|costo del personale( amazon)? → parametri/i, "/costi/parametri", "Parametri e anagrafica dei costi"],
  [/query std|file dell.agenzia|somministrati/i, "/personale-buste?scheda=organico#std", "Organico e somministrati"],
  [/leogruppo|anagrafica hr|scheda dei dipendenti/i, "/personale-buste/anagrafica", "Scheda dei dipendenti"],
  [/organico/i, "/personale-buste?scheda=organico", "Organico e somministrati"],
  [/tracking|addetti alla consegna|presenze/i, "/presenze/archivio", "File delle presenze"],
  [/telematica|portal[ei] targa|flottaweb|dove sono i furgoni/i, "/telematica/giornata", "Giornata di consegna"],
  [/lista targhe|anagrafica dei veicoli|flotta del sito|mezzi del sito|elenco dei furgoni|canon/i, "/vehicles", "Elenco dei furgoni"],
  [/case dei lavoratori|notti a casa/i, "/telematica/furgoni-casa", "Furgoni la notte a casa"],
  [/log (giornaliero )?di gls|carica i file gls/i, "/gls/file", "Carica i file GLS"],
  [/compliance|documenti da mandare/i, "/compliance", "Documenti da mandare"],
  [/telefoni|\bsim\b|file wind/i, "/telefoni", "Telefoni e SIM"],
  [/centri autorizzati|ayvens/i, "/officine", "Officine"],
  [/stima (di |dei )?costi|stima salvata/i, "/costi", "Stime dei costi"],
  [/sezioni del sito che fanno ogni controllo|controll[oi] del sito|cosa non torna/i, "/controlli", "Tutti i controlli"],
];

/** Le pagine-fonte nominate in un testo, senza doppioni, al massimo `max`. La pagina in cui si è già non si propone. */
export function fontiDaTesto(testo: string, qui = "", max = 3): Fonte[] {
  const out: Fonte[] = [], percorso = qui.split(/[?#]/)[0];
  for (const [re, href, nome] of REGOLE) {
    // dipendenti e somministrati stanno nella stessa scheda: due collegamenti con lo stesso nome sarebbero uno in più
    if (!re.test(testo) || out.some((f) => f.href === href || f.nome === nome)) continue;
    if (percorso && href.split(/[?#]/)[0] === percorso) continue;
    out.push({ href, nome });
    if (out.length >= max) break;
  }
  return out;
}
