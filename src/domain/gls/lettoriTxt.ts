/**
 * Lettori delle tre stampe di testo di GLS E3 usate dal controllo giornaliero (docs/gls/SPECIFICA.md, punto 2; copia in
 * TypeScript di docs/gls/riferimento/lettori_txt.py, stessi numeri sui file veri):
 *   CONSEGNE         «Stampa PDX Autista»          una riga per spedizione in consegna, con esito e ora
 *   RITIRI_ORARIO    «Stampa Ritiri del Giorno»    una riga per ritiro, con zona, esito e ora
 *   RITIRI_PANNELLO  «Stampa Pannello di Gestione» una riga per palmare (PDA) e zona, con i totali dei ritiri
 * Tre attenzioni che valgono per tutte:
 *  - **le colonne si tagliano sui byte**, non sui caratteri: una parte dei file è UTF-8, e lì una lettera accentata occupa
 *    due byte e sposta le colonne di una posizione se si conta a caratteri;
 *  - dentro le stampe ci sono righe del sistema GLS che non c'entrano («mv: cannot stat…»): si saltano e si contano;
 *  - un valore «???» è un numero più largo della colonna: diventa null (mancante), non zero.
 * **Nomi e indirizzi dei destinatari non escono da qui**: i lettori non li estraggono nemmeno. Puro.
 */
import { localitaDi } from "@/domain/gls/localita";
import { motivoConsegna, motivoRitiro, vuoleGiacenza, vuoleNap } from "@/domain/gls/motivi";

export type TipoTxt = "MANDATO" | "CONSEGNE" | "RITIRI_ORARIO" | "RITIRI_PANNELLO" | "RITIRI_ALTRA_STAMPA";

/** Il tipo di stampa dalle prime righe del testo (mai dal nome del file). null = non è una stampa che il sito conosce. */
export function classificaTesto(testo: string): TipoTxt | null {
  const testa = testo.slice(0, 3000);
  if (testa.includes("MANDATO DI PAGAMENTO")) return "MANDATO";
  if (testa.includes("Stampa PDX Autista")) return "CONSEGNE";
  // la stampa giusta è quella di tutti i ritiri del giorno; esiste anche quella di un solo autista o di una sola zona, con altre colonne
  if (testa.includes("Stampa Ritiri del Giorno")) return testa.includes("N.Ritiro       Rag. Sociale") ? "RITIRI_ORARIO" : "RITIRI_ALTRA_STAMPA";
  if (testa.includes("Stampa Pannello di Gestione")) return "RITIRI_PANNELLO";
  return null;
}

/** I file nascono in Windows-1252; una parte è stata risalvata in UTF-8. */
export function decodificaGls(bytes: Uint8Array): { testo: string; codifica: "utf-8" | "cp1252" } {
  const b = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  try { return { testo: new TextDecoder("utf-8", { fatal: true }).decode(b), codifica: "utf-8" }; }
  catch { return { testo: new TextDecoder("windows-1252").decode(b), codifica: "cp1252" }; }
}

/** Le righe del file in byte (senza il salto pagina) e la funzione che decodifica un pezzo di riga. */
function righeByte(bytes: Uint8Array): { righe: Uint8Array[]; dec: (b: Uint8Array) => string } {
  const b = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  const { codifica } = decodificaGls(b);
  const d = new TextDecoder(codifica === "utf-8" ? "utf-8" : "windows-1252");
  const righe: Uint8Array[] = [];
  let da = 0;
  const chiudi = (a: number) => { const r = b.subarray(da, a); righe.push(r.includes(0x0c) ? r.filter((x) => x !== 0x0c) : r); };
  for (let i = 0; i < b.length; i++) {
    if (b[i] === 0x0a) { chiudi(i); da = i + 1; }
    else if (b[i] === 0x0d) { chiudi(i); if (b[i + 1] === 0x0a) i++; da = i + 1; }
  }
  chiudi(b.length);
  return { righe, dec: (x) => d.decode(x) };
}

/** Le colonne che si possono lasciare in chiaro e com'è fatto quello che contengono. Una colonna nuova non si aggiunge senza guardare cosa porta. */
const CHIARE_RITIRI: Partial<Record<(typeof R_NOMI)[number], RegExp>> = { n_ritiro: /^[A-Z][A-Z0-9]\d{10}[A-Z][A-Z0-9]$/i, zona: /^([A-Z]{1,3}\d?)?$/i, esito_sn: /^[SN]?$/, cod: /^(\d{2})?$/, data_esito: /^(\d\d\/\d\d\/\d\d)?$/, ora_esito: /^(\d{4})?$/, spedizione: /^([A-Z]{1,2}\d{9,10}[A-Z0-9]{0,2})?$/i };
const CHIARE_CONSEGNE: Partial<Record<keyof typeof C_POS, RegExp>> = { sig: /^[A-Z][A-Z0-9]$/i, sped: /^\d{7,9}$/, firmato: /^[SN*]?$/, ora: /^(\d\d:\d\d)?$/ };
/**
 * Le righe chieste (da 1) come sono nel file, ma **senza i dati delle persone**: di ogni riga resta solo quello che serve a
 * ritrovarla e a leggerne l'esito; tutto il resto diventa asterischi. È l'estratto da allegare a una contestazione. Se una sola
 * colonna non ha la forma attesa la riga è spostata (succede con gli accenti risalvati): resta in chiaro solo il numero.
 */
export function righeCoperte(bytes: Uint8Array, tipo: "CONSEGNE" | "RITIRI_ORARIO", quali: readonly number[]): { riga: number; testo: string }[] {
  const { righe, dec } = righeByte(bytes), cons = tipo === "CONSEGNE", sp = spans(cons ? C_TRATTINI : R_TRATTINI);
  const colonne = (cons ? Object.entries(CHIARE_CONSEGNE).map(([k, re]) => [C_POS[k as keyof typeof C_POS], re]) : Object.entries(CHIARE_RITIRI).map(([k, re]) => [sp[R_NOMI.indexOf(k as (typeof R_NOMI)[number])], re])) as [readonly [number, number], RegExp][];
  return quali.flatMap((n) => {
    const lb = righe[n - 1];
    if (!lb) return [];
    const testo = (p: readonly [number, number]) => dec(lb.subarray(p[0], p[1])).trim(), buone = colonne.every(([p, re]) => re.test(testo(p)));
    const chiare = buone ? colonne.map(([p]) => p) : colonne.filter(([p, re], i) => i < (cons ? 2 : 1) && re.test(testo(p))).map(([p]) => p);
    // l'esito di una consegna non fatta è una frase fissa di GLS; in una fatta c'è il nome di chi ha firmato, e resta coperto
    if (cons && buone && testo(C_POS.firmato) === "N" && !["altro", "senzaEsito"].includes(motivoConsegna(testo(C_POS.esito)))) chiare.push(C_POS.esito);
    // una colonna coperta è tutta di asterischi: così non si capisce nemmeno quanto è lungo un nome
    const libera = (i: number) => chiare.some(([a, z]) => i >= a && i < z), col = sp.map(([a, z]) => [a, z, lb.subarray(a, z).some((b, i) => b !== 0x20 && !libera(a + i))] as const);
    return [{ riga: n, testo: dec(lb.map((b, i) => (libera(i) ? b : col.find(([a, z]) => i >= a && i < z)?.[2] ?? b !== 0x20 ? 0x2a : 0x20))).trimEnd() }];
  });
}

const RE_SISTEMA = /^\s*((mv|chmod|cp|rm|ls): |\*\* Impossibile visualizzare)/;
const spans = (trattini: string): [number, number][] => [...trattini.matchAll(/-+/g)].map((m) => [m.index!, m.index! + m[0].length]);
/** «27/11/26» → «2026-11-27» */
const data2 = (s: string) => { const [g, m, a] = s.split("/"); return `20${a}-${m}-${g}`; };
const minuti = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(-2));

// ------------------------------------------------------------------------------------------------ CONSEGNE
const RE_C_AUT = /^\s*Autista:\s+(\d+)\s+(.*?)\s+Consegne del:\s+(\d{2}\/\d{2}\/\d{2})\s*$/;
const RE_C_STAMPA = /^\s*Data:\s+(\d{2}\/\d{2}\/\d{2})\s/;
const RE_C_RIGA = /^.{3} [ \d]{9} /;
const RE_C_TOT = /^\s*Totale (.+?)\.*:\s+(\d+)\s*$/;
const RE_C_INCASSI = /^\s*(Totale da Incassare|Totale\s+Incassato|Differenza):\s+(-?[\d.]+,\d{2})\s*$/;
const C_TRATTINI = "--- --------- ----------- -------------------- -------------------- ----------- - ------ ---- ----------------------------------------";
// posizioni in byte (da 0, fine esclusa): sigla e numero della spedizione, firmato (S/N), numero della giacenza se è stata aperta, esito, ora
const C_POS = { sig: [0, 3], sped: [4, 13], firmato: [80, 81], giacenza: [82, 88], esito: [94, 129], ora: [129, 134] } as const;
const C_TOTALI: Record<string, "tot_in_consegna" | "tot_consegnate" | null> = {
  "PDX": null, "PDX Palmare": null, "Sped. in Consegna": "tot_in_consegna", "Consegnate": "tot_consegnate", "Non Consegnate": null, "Shop": null, "Senza Esito": null, "Trasmesse via SMS": null,
};

export type RigaConsegna = { /** riga del file, da 1: è quella che si vede aprendo l'originale */ riga: number; data: string; pda: number; spedizione: string; firmato: string; consegnata: boolean; /** lasciata al GLS Point (conta come consegnata) */ point: boolean; /** perché non è stata consegnata (`src/domain/gls/motivi.ts`); null = consegnata */ motivo: string | null; /** la giacenza è stata aperta: nella stampa c'è il suo numero */ inGiacenza: boolean; /** l'esito vuole la giacenza e il numero non c'è */ daAprire: boolean; /** minuti dall'inizio del giorno, null se l'ora manca o non è valida */ ora: number | null };
export type BloccoConsegne = { pda: number; data: string; n_righe: number; tot_in_consegna?: number; tot_consegnate?: number };
export type Consegne = { tipo: "CONSEGNE"; data: string | null; stampato_il: string | null; righe: RigaConsegna[]; blocchi: BloccoConsegne[]; avvisi: string[]; anomalie: { ore_non_valide: number; righe_di_sistema: number } };

/** Una riga per spedizione; un blocco per autista con i totali scritti nel file. Lancia un errore se le colonne non sono quelle attese. */
export function leggiConsegne(bytes: Uint8Array): Consegne {
  const { righe: LB, dec } = righeByte(bytes);
  const out: Consegne = { tipo: "CONSEGNE", data: null, stampato_il: null, righe: [], blocchi: [], avvisi: [], anomalie: { ore_non_valide: 0, righe_di_sistema: 0 } };
  let blocco: BloccoConsegne | null = null;
  const date = new Set<string>();
  LB.forEach((lb, i) => {
    const l = dec(lb), s = l.trim();
    if (!s) return;
    if (RE_SISTEMA.test(l)) { out.anomalie.righe_di_sistema++; return; }
    let m = RE_C_AUT.exec(l);
    if (m) {
      const pda = Number(m[1]), d = data2(m[3]);
      date.add(d);
      // un autista continua su più pagine: stesso blocco se stesso PDA e stessa data
      if (!blocco || blocco.pda !== pda || blocco.data !== d) { blocco = { pda, data: d, n_righe: 0 }; out.blocchi.push(blocco); }
      return;
    }
    m = RE_C_STAMPA.exec(l);
    if (m) { out.stampato_il = data2(m[1]); return; } // il giorno della stampa, NON quello delle consegne
    if (s.startsWith("---")) { if (s !== C_TRATTINI) throw new Error(`riga ${i + 1}: le colonne non sono quelle della stampa delle consegne`); return; }
    if (s.startsWith("Stampa PDX Autista") || s.startsWith("Sig  N. Sped.")) return;
    if (RE_C_INCASSI.test(l)) return;
    m = RE_C_TOT.exec(l);
    if (m) {
      const nome = m[1].trim();
      if (!(nome in C_TOTALI)) out.avvisi.push(`riga ${i + 1}: totale sconosciuto «${nome}»`);
      else { const k = C_TOTALI[nome]; if (k && blocco) blocco[k] = Number(m[2]); }
      return;
    }
    if (RE_C_RIGA.test(l) && blocco) {
      const f = (k: keyof typeof C_POS) => dec(lb.subarray(C_POS[k][0], C_POS[k][1]));
      let ora = f("ora").trim();
      if (ora && !(/^\d{2}:\d{2}$/.test(ora) && ora.slice(0, 2) < "24" && ora.slice(3) < "60")) { out.anomalie.ore_non_valide++; ora = ""; } // es. «:» senza cifre: la riga resta, senza ora
      const firmato = f("firmato");
      if (!["S", "N", "*", " ", ""].includes(firmato)) throw new Error(`riga ${i + 1}: nella colonna «S» c'è «${firmato}»`);
      const esito = f("esito"), puntoGls = esito.toUpperCase().includes("GLS POINT"), consegnata = firmato === "S" || puntoGls, inGiacenza = !!f("giacenza").trim();
      out.righe.push({ riga: i + 1, data: blocco.data, pda: blocco.pda, spedizione: `${f("sig").trim()} ${f("sped").trim()}`, firmato: firmato.trim(), consegnata, point: puntoGls, motivo: consegnata ? null : motivoConsegna(esito), inGiacenza, daAprire: !consegnata && !inGiacenza && vuoleGiacenza(esito), ora: ora ? minuti(ora) : null });
      blocco.n_righe++;
      return;
    }
    out.avvisi.push(`riga ${i + 1}: non riconosciuta`);
  });
  if (date.size !== 1) out.avvisi.push(`nel file ci sono ${date.size} date diverse`);
  out.data = date.size ? [...date].sort()[0] : null;
  return out;
}

export type ControlliLettore = { ok: boolean; /** un testo per ogni controllo non superato */ falliti: string[]; /** cose da sapere, che non bloccano */ note: string[] };
const elencoPda = (xs: number[]) => (xs.length <= 6 ? xs.join(", ") : `${xs.slice(0, 6).join(", ")} e altri ${xs.length - 6}`);

/** C1: righe lette per autista = «Totale Sped. in Consegna» del file. C2: righe con S = «Totale Consegnate». */
export function controlliConsegne(o: Consegne): ControlliLettore {
  const e1 = o.blocchi.filter((b) => b.tot_in_consegna !== undefined && b.tot_in_consegna !== b.n_righe).map((b) => b.pda);
  const firmate = new Map<number, number>();
  for (const r of o.righe) firmate.set(r.pda, (firmate.get(r.pda) ?? 0) + (r.firmato === "S" ? 1 : 0));
  const e2 = o.blocchi.filter((b) => b.tot_consegnate !== undefined && (firmate.get(b.pda) ?? 0) !== b.tot_consegnate).map((b) => b.pda);
  const falliti: string[] = [];
  if (!o.data) falliti.push("Nel file non trovo la data delle consegne.");
  if (e1.length) falliti.push(`Le righe lette non sono quante il file dice in «Totale Sped. in Consegna» per ${e1.length === 1 ? "il palmare" : "i palmari"} ${elencoPda(e1)}.`);
  if (e2.length) falliti.push(`Le consegnate lette non sono quante il file dice in «Totale Consegnate» per ${e2.length === 1 ? "il palmare" : "i palmari"} ${elencoPda(e2)}.`);
  if (o.avvisi.length) falliti.push(`${o.avvisi.length} ${o.avvisi.length === 1 ? "riga che non so leggere" : "righe che non so leggere"} (${o.avvisi.slice(0, 3).join("; ")}).`);
  const note: string[] = [];
  if (o.anomalie.righe_di_sistema) note.push(`${o.anomalie.righe_di_sistema} ${o.anomalie.righe_di_sistema === 1 ? "riga del sistema GLS saltata" : "righe del sistema GLS saltate"}`);
  if (o.anomalie.ore_non_valide) note.push(`${o.anomalie.ore_non_valide} ${o.anomalie.ore_non_valide === 1 ? "ora illeggibile" : "ore illeggibili"}`);
  return { ok: !falliti.length, falliti, note };
}

// ------------------------------------------------------------------------------------------------ RITIRI_ORARIO
const RE_R_PERIODO = /^\s*Dal:\s+(\d{2}\/\d{2}\/\d{2})\s+Al:\s+(\d{2}\/\d{2}\/\d{2})/;
const R_TRATTINI = "-------------- ----------------- ----------------- ------------- ------------------ ---- ------- - --- --------------- -------- -------- ----------- ---------------- ---";
const R_NOMI = ["n_ritiro", "ragione_sociale", "indirizzo", "localita", "richiedente", "zona", "intras", "esito_sn", "cod", "motivazione", "data_esito", "ora_esito", "ddt", "spedizione", "nc"] as const;
const RE_R_TOT = /^\s*(\d+)\s+Ritiri Totali\s*$/;

export type RigaRitiro = { /** riga del file, da 1 */ riga: number; /** la spedizione nata da quel ritiro, se la stampa la porta */ spedizione: string | null; n_ritiro: string; zona: string; /** il paese o la frazione, solo se è in zona nostra (elenco chiuso) */ localita: string | null; fatto: boolean; /** perché non è stato fatto; null = fatto */ motivo: string | null; /** GLS vuole il foglio firmato (NAP) */ nap: boolean; data_esito: string | null; /** minuti dall'inizio del giorno */ ora: number | null };
export type RitiriOrario = { tipo: "RITIRI_ORARIO"; data: string | null; dal: string | null; al: string | null; righe: RigaRitiro[]; avvisi: string[]; totale_dichiarato: number | null; anomalie: { ore_non_valide: number; righe_di_sistema: number; righe_ripetute: number } };

/** Una riga per ritiro. Le righe di continuazione (solo la colonna Spedizione) appartengono al ritiro prima. */
export function leggiRitiriOrario(bytes: Uint8Array): RitiriOrario {
  const { righe: LB, dec } = righeByte(bytes);
  const out: RitiriOrario = { tipo: "RITIRI_ORARIO", data: null, dal: null, al: null, righe: [], avvisi: [], totale_dichiarato: null, anomalie: { ore_non_valide: 0, righe_di_sistema: 0, righe_ripetute: 0 } };
  const sp = spans(R_TRATTINI);
  const pos = Object.fromEntries(R_NOMI.map((k, i) => [k, sp[i]])) as Record<(typeof R_NOMI)[number], [number, number]>;
  LB.forEach((lb, i) => {
    const l = dec(lb), s = l.trim();
    if (!s) return;
    if (RE_SISTEMA.test(l)) { out.anomalie.righe_di_sistema++; return; }
    let m = RE_R_PERIODO.exec(l);
    if (m) {
      const dal = data2(m[1]), al = data2(m[2]);
      if (out.dal && (out.dal !== dal || out.al !== al)) out.avvisi.push(`riga ${i + 1}: periodo diverso`);
      out.dal = dal; out.al = al;
      return;
    }
    if (s.startsWith("---")) { if (s !== R_TRATTINI) throw new Error(`riga ${i + 1}: le colonne non sono quelle della stampa dei ritiri`); return; }
    if (s.startsWith("Stampa Ritiri del Giorno") || s.startsWith("N.Ritiro") || s.startsWith("Data     Ora")) return;
    m = RE_R_TOT.exec(l);
    if (m) { out.totale_dichiarato = Number(m[1]); return; } // ultima riga del file: «721   Ritiri Totali»
    const f = (k: (typeof R_NOMI)[number]) => dec(lb.subarray(pos[k][0], pos[k][1])).trim();
    if (/^\S{14}( |$)/.test(l) && !l.startsWith("-")) {
      let ora = f("ora_esito");
      if (ora && !(/^\d{4}$/.test(ora) && ora.slice(0, 2) < "24" && ora.slice(2) < "60")) { out.anomalie.ore_non_valide++; ora = ""; } // es. «..90»
      const n = f("n_ritiro"), de = f("data_esito");
      // dopo un messaggio di sistema la stampa ripete la riga dello stesso ritiro: è lo stesso ritiro, non uno nuovo
      if (out.righe.length && out.righe[out.righe.length - 1].n_ritiro === n) { out.anomalie.righe_ripetute++; return; }
      out.righe.push({ riga: i + 1, spedizione: f("spedizione") || null, n_ritiro: n, zona: f("zona").toUpperCase(), localita: localitaDi(f("localita")), fatto: f("esito_sn") === "S", motivo: f("esito_sn") === "S" ? null : motivoRitiro(f("esito_sn"), f("cod")), nap: vuoleNap(f("esito_sn"), f("cod")), data_esito: /^\d{2}\/\d{2}\/\d{2}$/.test(de) ? data2(de) : null, ora: ora ? minuti(ora) : null });
      return;
    }
    if (dec(lb.subarray(0, pos.spedizione[0])).trim() === "" && f("spedizione") && out.righe.length) return; // un'altra spedizione dello stesso ritiro
    out.avvisi.push(`riga ${i + 1}: non riconosciuta`);
  });
  out.data = out.dal;
  if (out.dal !== out.al) out.avvisi.push(`il file copre più giorni: ${out.dal}..${out.al}`);
  return out;
}

export function controlliRitiriOrario(o: RitiriOrario): ControlliLettore {
  const falliti: string[] = [];
  if (!o.data) falliti.push("Nel file non trovo il giorno dei ritiri.");
  if (o.totale_dichiarato !== null && o.totale_dichiarato !== o.righe.length) falliti.push(`Ho letto ${o.righe.length} ritiri, ma il file dice «${o.totale_dichiarato} Ritiri Totali».`);
  if (o.avvisi.length) falliti.push(`${o.avvisi.length} ${o.avvisi.length === 1 ? "riga che non so leggere" : "righe che non so leggere"} (${o.avvisi.slice(0, 3).join("; ")}).`);
  const note: string[] = [];
  const a = o.anomalie;
  if (a.righe_di_sistema) note.push(`${a.righe_di_sistema} ${a.righe_di_sistema === 1 ? "riga del sistema GLS saltata" : "righe del sistema GLS saltate"}`);
  if (a.righe_ripetute) note.push(`${a.righe_ripetute} ${a.righe_ripetute === 1 ? "riga ripetuta dalla stampa" : "righe ripetute dalla stampa"}`);
  if (a.ore_non_valide) note.push(`${a.ore_non_valide} ${a.ore_non_valide === 1 ? "ora illeggibile" : "ore illeggibili"}`);
  if (o.totale_dichiarato === null) note.push("manca la riga «Ritiri Totali»: il conto delle righe non si può controllare");
  return { ok: !falliti.length, falliti, note };
}

// ------------------------------------------------------------------------------------------------ RITIRI_PANNELLO
const RE_P_DATA = /^\s*Data:\s+(\d{2}\/\d{2}\/\d{2})\s+Da PDA:/;
const P_TRATTINI = "---- ---------- ---- --- --- --- --- --- ---- --- --- ------- ------- --------";
const P_NOMI = ["pda", "autista", "zona", "rit", "tra", "con", "eff", "non", "col", "ban", "fs", "peso", "vol", "cubo"] as const;

/** `rit` = ritiri affidati, `eff` = fatti, `non` = non fatti. `pda` null = zona non ancora assegnata a un autista. */
export type RigaPannello = { pda: number | null; zona: string; rit: number | null; eff: number | null; non: number | null };
export type RitiriPannello = { tipo: "RITIRI_PANNELLO"; data: string | null; righe: RigaPannello[]; avvisi: string[]; anomalie: { valori_illeggibili: number; righe_di_sistema: number } };

export function leggiRitiriPannello(bytes: Uint8Array): RitiriPannello {
  const { righe: LB, dec } = righeByte(bytes);
  const out: RitiriPannello = { tipo: "RITIRI_PANNELLO", data: null, righe: [], avvisi: [], anomalie: { valori_illeggibili: 0, righe_di_sistema: 0 } };
  const sp = spans(P_TRATTINI);
  const pos = Object.fromEntries(P_NOMI.map((k, i) => [k, sp[i]])) as Record<(typeof P_NOMI)[number], [number, number]>;
  const date = new Set<string>();
  // un numero più largo della colonna è stampato «???»: è un dato mancante, non zero (e si conta)
  const intero = (t: string) => { if (!t) return 0; if (/^\d+$/.test(t)) return Number(t); out.anomalie.valori_illeggibili++; return null; };
  const decimale = (t: string) => { if (t && !/^-?[\d.]+,\d+$/.test(t)) out.anomalie.valori_illeggibili++; };
  LB.forEach((lb, i) => {
    const l = dec(lb), s = l.trim();
    if (!s) return;
    if (RE_SISTEMA.test(l)) { out.anomalie.righe_di_sistema++; return; }
    const m = RE_P_DATA.exec(l);
    if (m) { date.add(data2(m[1])); return; }
    if (s.startsWith("---")) { if (s !== P_TRATTINI) throw new Error(`riga ${i + 1}: le colonne non sono quelle del pannello dei ritiri`); return; }
    if (["Stampa Pannello di Gestione", "Da Zona:", "Solo Sede:", "Da Trasmettere:", "PDA Autista"].some((x) => s.startsWith(x))) return;
    const f = (k: (typeof P_NOMI)[number]) => dec(lb.subarray(pos[k][0], pos[k][1])).trim();
    const pda = f("pda"), rit = f("rit");
    if ((/^\d+$/.test(pda) || pda === "") && f("zona") && (/^\d+$/.test(rit) || rit === "" || /^\?+$/.test(rit))) {
      // tutti i numeri della riga si leggono (anche quelli che il sito non salva), così «???» si conta come nel lettore di riferimento
      const v = Object.fromEntries((["rit", "tra", "con", "eff", "non", "col", "ban"] as const).map((k) => [k, intero(f(k))]));
      decimale(f("peso")); decimale(f("vol")); decimale(f("cubo"));
      out.righe.push({ pda: pda ? Number(pda) : null, zona: f("zona").toUpperCase(), rit: v.rit, eff: v.eff, non: v.non });
      return;
    }
    out.avvisi.push(`riga ${i + 1}: non riconosciuta`);
  });
  if (date.size !== 1) out.avvisi.push(`nel file ci sono ${date.size} date`);
  out.data = date.size ? [...date].sort()[0] : null;
  return out;
}

export function controlliRitiriPannello(o: RitiriPannello): ControlliLettore {
  const falliti: string[] = [];
  if (!o.data) falliti.push("Nel file non trovo la data del pannello.");
  if (o.avvisi.length) falliti.push(`${o.avvisi.length} ${o.avvisi.length === 1 ? "riga che non so leggere" : "righe che non so leggere"} (${o.avvisi.slice(0, 3).join("; ")}).`);
  const note: string[] = [];
  const a = o.anomalie;
  if (a.righe_di_sistema) note.push(`${a.righe_di_sistema} ${a.righe_di_sistema === 1 ? "riga del sistema GLS saltata" : "righe del sistema GLS saltate"}`);
  if (a.valori_illeggibili) note.push(`${a.valori_illeggibili} ${a.valori_illeggibili === 1 ? "numero stampato «???»: resta mancante" : "numeri stampati «???»: restano mancanti"}`);
  return { ok: !falliti.length, falliti, note };
}

// ------------------------------------------------------------------------------------------------ quello che si salva
/** Per giorno e palmare: quanti esiti, quante consegnate, gli orari (primo, metà, 95%) e i conteggi per mezz'ora. Niente destinatari. */
export type ConsegneGiornoPda = { data: string; pda: number; esiti: number; consegnate: number; conOra: number; prima: number | null; meta: number | null; fine95: number | null; fasce: Record<string, number>; /** quante lasciate al GLS Point */ point: number; /** le non consegnate, per motivo */ motivi: Record<string, number> };

/** Conteggi per mezz'ora: chiave = minuti dall'inizio del giorno (540 = dalle 9:00 alle 9:29). */
export function fasceMezzora(ore: readonly number[]): Record<string, number> {
  const c: Record<string, number> = {};
  for (const m of ore) { const k = String(Math.floor(m / 30) * 30); c[k] = (c[k] ?? 0) + 1; }
  return c;
}
/**
 * Gli orari di una giornata di consegne. «Fine» è l'ora in cui ha chiuso il 95% degli esiti, non l'ultimo: uno o due esiti
 * vengono chiusi in sede dopo il rientro e farebbero sembrare la giornata più lunga di quanto è.
 */
export function orariEsiti(ore: readonly number[]): { prima: number | null; meta: number | null; fine95: number | null } {
  if (!ore.length) return { prima: null, meta: null, fine95: null };
  const o = [...ore].sort((a, b) => a - b), n = o.length;
  return { prima: o[0], meta: o[Math.floor((n - 1) / 2)], fine95: o[Math.max(0, Math.ceil((95 * n) / 100) - 1)] };
}

export function consegnePerPda(o: Consegne): ConsegneGiornoPda[] {
  const per = new Map<string, { data: string; pda: number; esiti: number; consegnate: number; ore: number[]; point: number; motivi: Record<string, number> }>();
  for (const r of o.righe) {
    const k = `${r.data}|${r.pda}`;
    const x = per.get(k) ?? { data: r.data, pda: r.pda, esiti: 0, consegnate: 0, ore: [], point: 0, motivi: {} };
    x.esiti++; if (r.consegnata) x.consegnate++; if (r.point) x.point++; if (r.motivo) x.motivi[r.motivo] = (x.motivi[r.motivo] ?? 0) + 1; if (r.ora !== null) x.ore.push(r.ora);
    per.set(k, x);
  }
  return [...per.values()].map((x) => ({ data: x.data, pda: x.pda, esiti: x.esiti, consegnate: x.consegnate, conOra: x.ore.length, ...orariEsiti(x.ore), fasce: fasceMezzora(x.ore), point: x.point, motivi: x.motivi }));
}

/** Per giorno e zona: quanti ritiri, quanti fatti, e le ore degli esiti chiusi quel giorno (in minuti). La zona si lega al palmare con il pannello. */
export type RitiriGiornoZona = { data: string; zona: string; ritiri: number; fatti: number; ore: number[]; /** i non fatti, per motivo */ motivi: Record<string, number>; /** quanti ritiri in ogni paese o frazione */ localita: Record<string, number> };
export function ritiriPerZona(o: RitiriOrario): RitiriGiornoZona[] {
  if (!o.data) return [];
  const per = new Map<string, RitiriGiornoZona>();
  for (const r of o.righe) {
    const x = per.get(r.zona) ?? { data: o.data, zona: r.zona, ritiri: 0, fatti: 0, ore: [], motivi: {}, localita: {} };
    x.ritiri++; if (r.localita) x.localita[r.localita] = (x.localita[r.localita] ?? 0) + 1; if (r.fatto) x.fatti++; if (r.motivo) x.motivi[r.motivo] = (x.motivi[r.motivo] ?? 0) + 1;
    if (r.ora !== null && r.data_esito === o.data) x.ore.push(r.ora);
    per.set(r.zona, x);
  }
  return [...per.values()].map((x) => ({ ...x, ore: x.ore.sort((a, b) => a - b) }));
}
