/**
 * Documenti nostri, caricati davvero sul portale, mostrati nei corsi accanto ai fac-simile.
 * Stanno nel database come i fac-simile (tabella ComplianceFacSimile), non nel repo: qui c'è solo l'elenco dei nomi.
 * Si scelgono solo documenti senza dati dei lavoratori (niente cedolini, TRC, elenchi del personale, bonifici),
 * e senza riferimenti alle persone che li hanno preparati.
 */
export const ESEMPI_NOSTRI: { file: string; nome: string }[] = [
  { file: "nostro_DM10_definitivo.pdf", nome: "DM10 virtuale con il Numero di Pratica" },
  { file: "nostro_DM10_provvisorio.pdf", nome: "DM10 virtuale provvisorio (pratica da generare)" },
  { file: "nostro_UNIEMENS.pdf", nome: "Ricevuta UNIEMENS" },
  { file: "nostro_F24_INPS.pdf", nome: "Quietanza F24 INPS IRPEF" },
  { file: "nostro_Cassetto_Previdenziale.pdf", nome: "Cassetto Previdenziale INPS" },
  { file: "nostro_Riepilogo_LUL.pdf", nome: "Riepilogo LUL (cedolone)" },
  { file: "nostro_INAIL.pdf", nome: "INAIL: denuncia trimestrale e Anagrafica Aziende" },
];
