import { PASSO, type PassoSotto } from "@/domain/percorsi/percorso";
import { PAGINA_ZUCCHETTI } from "@/domain/presenze/operations";
import { meseDaControllare } from "@/domain/presenze/zucchettiOps";
import { domenicaOFestivo, festiviAnno } from "@/domain/costi/festivi";
import { meseSpostato } from "@/lib/mesi";
import { diversi, quante } from "@/domain/righeTotale";

/**
 * La risposta in testa alla Verifica tracking: quante righe del mese sono ancora aperte. Regola pura, dalle righe salvate che
 * la pagina legge già all'apertura. Con zero righe non si dice che la verifica «non è stata fatta»: il sito non lo sa (una
 * verifica senza errori non lascia righe).
 */
export type StatoRiga = "DA_FARE" | "RICHIESTA" | "OK" | "RISOLTA";
export type RispostaVerifica = {
  testo: string;
  /** no = c'è da chiedere o da correggere; attesa = si aspetta qualcuno; ok = tutto chiuso; vuoto = nessuna riga salvata */
  tono: "no" | "attesa" | "ok" | "vuoto";
  /** righe ancora aperte (da chiedere + chieste) */
  aperte: number;
};

export function rispostaVerifica(righe: readonly { stato: string }[], nomeMese: string, ops: boolean): RispostaVerifica {
  const conta = (s: StatoRiga) => righe.filter((r) => r.stato === s).length;
  const daFare = conta("DA_FARE"), inCorso = conta("RICHIESTA"), Mese = nomeMese.charAt(0).toUpperCase() + nomeMese.slice(1);
  const n = (q: number, uno: string, tanti: string) => `${q} ${q === 1 ? uno : tanti}`;
  if (!righe.length) return { testo: ops ? `Per ${nomeMese} non c'è nessun errore salvato.` : `Per ${nomeMese} non c'è nessuna richiesta salvata.`, tono: "vuoto", aperte: 0 };
  if (!daFare && !inCorso) return { testo: `${Mese}: niente di aperto, ${ops ? (righe.length === 1 ? "l'errore trovato è a posto" : `i ${righe.length} errori trovati sono tutti a posto`) : (righe.length === 1 ? "la richiesta è chiusa" : `le ${righe.length} richieste sono tutte chiuse`)}.`, tono: "ok", aperte: 0 };
  const attesa = ops ? n(inCorso, "a cui stai lavorando", "a cui stai lavorando") : n(inCorso, "aspetta risposta", "aspettano risposta");
  const testo = ops
    ? daFare ? `${Mese}: ${n(daFare, "errore da correggere", "errori da correggere")}${inCorso ? ` e ${attesa}` : ""}.` : `${Mese}: niente di nuovo da correggere, ${attesa}.`
    : daFare ? `${Mese}: ${n(daFare, "riga da chiedere", "righe da chiedere")} alle station${inCorso ? `, ${attesa}` : ""}.` : `${Mese}: niente da chiedere, ${n(inCorso, "riga aspetta risposta", "righe aspettano risposta")}.`;
  return { testo, tono: daFare ? "no" : "attesa", aperte: daFare + inCorso };
}

/**
 * A che punto è la verifica in questa pagina: non ancora fatta, in corso, fermata prima della fine (file che mancano o che
 * non si leggono), fatta ma con le righe non salvate, fatta da chi non può salvare, fatta e salvata.
 */
export type EsitoLavoro = "mai" | "in-corso" | "fermata" | "non-salvata" | "senza-permesso" | "salvata";
/** Cosa ha letto la verifica per una station. */
export type Letto = { station: string; sic: boolean; std: boolean; /** il confronto con i pacchi di Amazon è stato fatto */ amazon: boolean; /** ultimo giorno con i pacchi */ pacchiFinoAl: string | null };

const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const giorniTra = (da: string, a: string) => Math.round((Date.parse(a) - Date.parse(da)) / 86_400_000);

/**
 * I pacchi di Amazon si fermano prima della fine del periodo. Un giorno solo in fondo non conta (può essere una domenica o un
 * festivo in cui la station era chiusa), e nemmeno più giorni se sono tutti domeniche o feste nazionali (Natale).
 */
function pacchiCorti(l: Letto, finoA: string): boolean {
  if (!l.amazon || !l.pacchiFinoAl) return false;
  const n = giorniTra(l.pacchiFinoAl, finoA), feste = festiviAnno(Number(finoA.slice(0, 4))).filter((f) => f.descrizione.startsWith("Nazionale"));
  if (n < 2) return false;
  return Array.from({ length: n }, (_, i) => new Date(Date.parse(finoA) - i * 86_400_000).toISOString().slice(0, 10)).some((d) => !domenicaOFestivo(d, l.station, feste));
}

/** Le station controllate per intero: i due tracking e i pacchi di Amazon fino in fondo. Sono quelle di cui `buchiVerifica` non dice niente. */
export const stationIntere = (letti: readonly Letto[], finoA: string): string[] => letti.filter((l) => l.sic && l.std && l.amazon && !pacchiCorti(l, finoA)).map((l) => l.station);

/**
 * Cosa manca perché la verifica sia intera, tra le station attese: i tracking che non ci sono (anche tutti e due: quella
 * station altrimenti non sarebbe nominata da nessuna parte) e i pacchi di Amazon (`pacchiCorti`).
 */
export function buchiVerifica(attese: readonly string[], letti: readonly Letto[], finoA: string): string[] {
  const di = (st: string) => letti.find((l) => l.station === st);
  const quali = (f: (l: Letto | undefined) => boolean) => attese.filter((st) => f(di(st)));
  const niente = quali((l) => !l || (!l.sic && !l.std)), sic = quali((l) => !!l && !l.sic && l.std), std = quali((l) => !!l && l.sic && !l.std);
  const amazon = quali((l) => !!l && l.sic && l.std && !l.amazon);
  const corti = letti.filter((l) => attese.includes(l.station) && pacchiCorti(l, finoA));
  return [
    niente.length ? `mancano tutti e due i tracking di ${elenco(niente)}` : "",
    sic.length ? `manca il tracking dei dipendenti di ${elenco(sic)}` : "",
    std.length ? `manca il tracking dei somministrati di ${elenco(std)}` : "",
    amazon.length ? `il confronto con i pacchi di Amazon non si è potuto fare per ${elenco(amazon)}` : "",
    corti.length ? `i pacchi di Amazon arrivano solo fino al ${elenco(corti.map((l) => `${l.pacchiFinoAl!.slice(8)}/${l.pacchiFinoAl!.slice(5, 7)} per ${l.station}`))}` : "",
  ].filter(Boolean);
}

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/**
 * La risposta in testa, tenendo conto della verifica appena fatta. `finita` (il verde e il passo dopo) solo se non resta
 * niente di aperto e, quando una verifica è stata fatta qui, se è stata salvata e se ha controllato tutto. `nota` = quello
 * che non si è potuto controllare, quando ci sono comunque righe aperte da leggere per prime.
 */
export function chiusuraVerifica(x: { risposta: RispostaVerifica; righe: number; esito: EsitoLavoro; buchi: readonly string[]; nomeMese: string; ops: boolean; /** il giorno fino a cui si è controllato, e fin dove il mese andava controllato (solo se è finito) */ finoA?: string; fineMese?: string | null }): { risposta: RispostaVerifica; finita: boolean; nota: string | null } {
  const { risposta, esito } = x, prima = x.righe ? " Le righe qui sotto sono quelle salvate prima." : "";
  const attesa = (testo: string) => ({ risposta: { ...risposta, testo, tono: "attesa" as const }, finita: false, nota: null });
  if (esito === "non-salvata") return attesa(`Ho fatto il controllo ma non sono riuscito a salvare le righe: riprova.${prima}`);
  if (esito === "senza-permesso") return attesa(`Ho fatto il controllo, ma la tua utenza non può salvare quello che ha trovato.${prima}`);
  if (esito === "in-corso" || esito === "fermata") return { risposta, finita: false, nota: null };
  if (esito === "salvata" && x.buchi.length) {
    const manca = `${x.buchi.join("; ")}.`;
    return risposta.aperte ? { risposta, finita: false, nota: `Il controllo non è completo: ${manca}` }
      : attesa(`Dove ho potuto controllare non resta niente da ${x.ops ? "correggere" : "chiedere"}, ma il controllo non è completo: ${manca}`);
  }
  if (risposta.aperte) return { risposta, finita: false, nota: null };
  // nessuna verifica fatta qui: le righe chiuse sono quelle di una volta prima, magari di metà mese. Si dice, senza il verde e senza il passo dopo
  if (esito === "mai") return x.righe ? { risposta: { ...risposta, tono: "attesa" }, finita: false, nota: "Sono le righe già salvate. Per essere sicuro che non ci sia altro, fai la verifica." } : { risposta, finita: false, nota: null };
  // un mese finito controllato solo fino a metà non è un mese verificato
  if (x.finoA && x.fineMese && x.finoA < x.fineMese) return attesa(`Fino al ${gm(x.finoA)} non resta niente da ${x.ops ? "correggere" : "chiedere"}, ma ${x.nomeMese} è finito: rifai la verifica fino al ${gm(x.fineMese)}.`);
  if (!x.righe) return { risposta: { testo: `Verifica fatta${x.finoA ? ` fino al ${gm(x.finoA)}` : ""}: per ${x.nomeMese} ${x.ops ? "nessun errore da correggere" : "nessuna richiesta da fare"}.`, tono: "ok", aperte: 0 }, finita: true, nota: null };
  return { risposta, finita: true, nota: null };
}

/**
 * Il passo dopo la verifica di un mese. La pagina che si apre sceglie da sola il suo mese: a mese finito si propone solo se è
 * proprio quello (altrimenti il pulsante prometterebbe un mese e ne aprirebbe un altro); a mese aperto si dice che è per dopo.
 */
export function passoDopoVerifica(mese: string, oggi: string, ops: boolean): { quando: string; passo: PassoSotto } | null {
  const aperto = mese >= oggi.slice(0, 7), zucchetti = { titolo: "Controllo Zucchetti", href: PAGINA_ZUCCHETTI };
  if (aperto) return { quando: "Quando il mese è finito", passo: ops ? zucchetti : PASSO.fineMese() };
  if (mese !== (ops ? meseDaControllare(oggi) : meseSpostato(oggi.slice(0, 7), -1))) return null;
  return { quando: "Il passo dopo", passo: ops ? zucchetti : PASSO.fineMese(mese) };
}

/** La riga «Totale» dell'elenco: sempre delle righe che restano con i filtri scelti, comprese quelle oltre le prime 400. */
export function totaleElenco(righe: readonly { driver: string; stato: string }[], ops: boolean) {
  const conta = (s: StatoRiga) => righe.filter((r) => r.stato === s).length, daFare = conta("DA_FARE"), inCorso = conta("RICHIESTA");
  return {
    persone: quante(diversi(righe, (r) => r.driver), "persona", "persone"),
    righe: quante(righe.length, "riga", "righe"),
    aperte: daFare || inCorso ? [daFare ? `${daFare} da ${ops ? "correggere" : "chiedere"}` : "", inCorso ? `${inCorso} ${ops ? "in lavorazione" : inCorso === 1 ? "chiesta" : "chieste"}` : ""].filter(Boolean).join(", ") : "nessuna aperta in elenco",
  };
}
