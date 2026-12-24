/**
 * Cosa succede alla parte GLS del payroll trascinato in Costi GLS: si conserva da sola solo se il nome del file dice il mese
 * della pagina. Se il nome non dice il mese, o ne dice un altro, lo decide chi carica (`domandaPayrollGls`). La pagina lo
 * dice sempre, e se non l'ha conservato dice perché; se ne ha sostituito uno dice di quale mese.
 */
const it = (m: string) => m.split("-").reverse().join("/");

export function esitoPayrollGls(x: {
  /** righe di GLS nel file */
  righe: number; dipendenti: number;
  /** il mese scritto nel nome del file, null se non c'è */
  meseFile: string | null; mesePagina: string; puoSalvare: boolean;
  /** per il mese della pagina ce n'era già uno conservato */
  cera: boolean;
}): { conserva: boolean; /** il mese lo deve dire chi carica */ chiedi: boolean; frase: string } {
  const no = (frase: string, chiedi = false) => ({ conserva: false, chiedi, frase });
  if (!x.righe) return no("Non ho conservato niente: nel file non c'è nessuna riga di GLS (CDC 5565).");
  if (!x.puoSalvare) return no("Non l'ho conservato: lo uso per i conti di questa pagina, ma può conservarlo solo chi calcola i costi.");
  if (!x.meseFile) return no("Non l'ho conservato: nel nome del file non c'è il mese.", true);
  if (x.meseFile !== x.mesePagina) return no(`Non l'ho conservato: il nome del file dice ${it(x.meseFile)}, mentre la pagina era su ${it(x.mesePagina)}.`, true);
  return { conserva: true, chiedi: false, frase: `Payroll GLS di ${it(x.mesePagina)} conservato, ${x.dipendenti} ${x.dipendenti === 1 ? "dipendente" : "dipendenti"}: la prossima volta non serve ricaricarlo.${x.cera ? ` Ha preso il posto di quello di ${it(x.mesePagina)} che c'era già.` : ""}` };
}

/**
 * La domanda per un payroll letto e non conservato: di quale mese è lo dice chi carica. Vale sempre il mese della pagina di
 * adesso: chi lo cambia in cima trova la domanda già sul mese giusto, senza trascinare di nuovo il file.
 */
export function domandaPayrollGls(x: { nome: string; meseFile: string | null; mesePagina: string; /** per quel mese ce n'è già uno */ cera: boolean }): { domanda: string; bottone: string } {
  const m = it(x.mesePagina);
  const chiede = x.meseFile && x.meseFile !== x.mesePagina
    ? `Nel nome di «${x.nome}» c'è scritto ${it(x.meseFile)}, ma la pagina è su ${m}. È davvero il payroll pagato a ${m}?`
    : `«${x.nome}» è il payroll pagato a ${m}?`;
  return { domanda: `${chiede} Se sì lo conservo per ${m}${x.cera ? ", al posto di quello che c'è già" : ""}. Se è di un altro mese, scegli quel mese in cima alla pagina e poi conferma qui.`, bottone: `Sì, conservalo per ${m}` };
}
