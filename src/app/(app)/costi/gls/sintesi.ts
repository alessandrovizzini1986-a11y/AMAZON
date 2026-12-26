import { bustaStimata } from "@/domain/gls/costo";
import { aMese, meseScritto } from "@/lib/mesi";

/**
 * Cosa succede alla parte GLS del payroll trascinato in Costo del personale GLS: si conserva da sola solo se il nome del file dice il mese
 * della pagina. Se il nome non dice il mese, o ne dice un altro, lo decide chi carica (`domandaPayrollGls`). La pagina lo
 * dice sempre, e se non l'ha conservato dice perché; se ne ha sostituito uno dice di quale mese.
 */

export function esitoPayrollGls(x: {
  /** righe di GLS nel file */
  righe: number; dipendenti: number;
  /** il mese scritto nel nome del file, null se non c'è */
  meseFile: string | null; mesePagina: string; puoSalvare: boolean;
  /** per il mese della pagina ce n'era già uno conservato */
  cera: boolean;
}): { conserva: boolean; /** il mese lo deve dire chi carica */ chiedi: boolean; frase: string } {
  const no = (frase: string, chiedi = false) => ({ conserva: false, chiedi, frase });
  if (!x.righe) return no("Non ho conservato niente: nel file non c'è nessuna riga di GLS.");
  if (!x.puoSalvare) return no("Non l'ho conservato: lo uso per i conti di questa pagina, ma lo può conservare solo chi calcola i costi.");
  if (!x.meseFile) return no("Non l'ho conservato: nel nome del file non c'è il mese.", true);
  if (x.meseFile !== x.mesePagina) return no(`Non l'ho conservato: il nome del file dice ${meseScritto(x.meseFile)}, mentre la pagina era su ${meseScritto(x.mesePagina)}.`, true);
  return { conserva: true, chiedi: false, frase: `Paghe GLS di ${meseScritto(x.mesePagina)} salvate ✓ ${x.dipendenti} ${x.dipendenti === 1 ? "dipendente" : "dipendenti"}.${x.cera ? " Il file ha preso il posto di quello che c'era già." : ""}` };
}

/**
 * La domanda per un payroll letto e non conservato: di quale mese è lo dice chi carica. Vale sempre il mese della pagina di
 * adesso: chi lo cambia in cima trova la domanda già sul mese giusto, senza trascinare di nuovo il file.
 */
export function domandaPayrollGls(x: { nome: string; meseFile: string | null; mesePagina: string; /** per quel mese ce n'è già uno */ cera: boolean }): { domanda: string; bottone: string } {
  const m = meseScritto(x.mesePagina), am = aMese(x.mesePagina);
  const chiede = x.meseFile && x.meseFile !== x.mesePagina
    ? `Nel nome di «${x.nome}» c'è scritto ${meseScritto(x.meseFile)}, ma la pagina è su ${m}. Sono davvero le paghe pagate ${am}?`
    : `«${x.nome}» sono le paghe pagate ${am}?`;
  return { domanda: `${chiede} Se sì le salvo per ${m}${x.cera ? ", al posto di quelle che ci sono già" : ""}. Se sono di un altro mese, sceglilo in cima alla pagina e poi conferma qui.`, bottone: `Sì, salvale per ${m}` };
}

/**
 * La riga in testa a Costo del personale GLS: i costi del mese sono già salvati? Nessun totale fatto qui (le voci salvate non sono tutto il
 * costo di GLS): quello è nel Conto economico. `salvati` null = non ci sono, undefined = il sito non è riuscito a leggerlo.
 */
export function fraseCostiGls(x: {
  mese: string;
  salvati: { il: string; da: string | null; /** la fonte della busta scritta al salvataggio («payroll 11/2026» o «stima busta dalle presenze») */ nota: string | null } | null | undefined;
  /** nel Conto economico quel mese c'è già la contabilità di GLS */ contabilita: boolean;
}): { salvati: boolean | null; frase: string } {
  const m = meseScritto(x.mese), cont = x.contabilita ? " In «Quanto ci resta» per questo mese vale comunque la contabilità." : "";
  if (x.salvati === undefined) return { salvati: null, frase: `Non riesco a leggere se i costi di GLS di ${m} sono già salvati: ricarica la pagina.` };
  if (!x.salvati) return { salvati: false, frase: `No, i costi di GLS di ${m} non sono ancora salvati.${cont}` };
  const d = new Date(x.salvati.il), f = (o: Intl.DateTimeFormatOptions) => d.toLocaleString("it-IT", { ...o, timeZone: "Europe/Rome" });
  const busta = !x.salvati.nota ? "" : bustaStimata(x.salvati.nota) ? ", con la busta stimata" : ", con la busta vera";
  return { salvati: true, frase: `Sì, i costi di GLS di ${m} sono già salvati: il ${f({ day: "2-digit", month: "2-digit", year: "numeric" })} alle ${f({ hour: "2-digit", minute: "2-digit" })}${x.salvati.da ? ` da ${x.salvati.da}` : ""}${busta}.${cont}` };
}

/** Il file presenze aperto si ferma prima della fine del mese (`presenzeFermeAl`): la frase, per il semaforo e accanto a «Salva». Vuota se arriva in fondo. */
export function frasePresenzeFerme(mese: string, fermeAl: string | null): string {
  if (fermeAl === null) return "";
  return `Il file delle presenze di ${meseScritto(mese)} ${fermeAl ? `arriva solo al ${fermeAl.slice(8, 10)}/${fermeAl.slice(5, 7)}` : "non ha ancora ore lavorate"}: i costi escono più bassi del vero. Trascina quello completo.`;
}

/** Il payroll con cui si aprono i conti di un mese: quello conservato per quel mese, o niente. Quello del mese di prima non resta mai. */
export const payrollConservato = <R,>(salvato: { righe: R[]; dipendenti: number } | null): { nome: string; righe: R[]; dipendenti: number } | null =>
  (salvato ? { nome: "già conservato nel sito", ...salvato } : null);
