/**
 * Sintesi di Presenze Amazon → Impostazioni delle presenze (titolare 18/12/2026: prima i numeri, il resto si apre). Regola pura, senza letture:
 * conta quello che la pagina ha già letto (referenti, dispatcher e addetti ai mezzi, giustificativi).
 */
export type SintesiConfigurazione = {
  /** station con un nome da salutare */ conReferente: number; /** station senza nome: il messaggio dice solo «Ciao» */ senzaReferente: string[];
  dispatcherAttivi: number; dispatcherSpenti: number; mezziAttivi: number; mezziSpenti: number;
  giustificativiAttivi: number; giustificativiSpenti: number;
};

export function sintesiConfigurazione(
  stations: readonly string[],
  referenti: { station: string; nome: string }[],
  persone: { ruolo: string; attivo: boolean }[],
  giustificativi: { attivo: boolean }[],
): SintesiConfigurazione {
  const conNome = new Set(referenti.filter((r) => r.nome.trim()).map((r) => r.station));
  // chi non è «MEZZI» è un dispatcher, come nella tabella della pagina
  const conta = (mezzi: boolean, attivo: boolean) => persone.filter((p) => (p.ruolo === "MEZZI") === mezzi && p.attivo === attivo).length;
  const attivi = giustificativi.filter((g) => g.attivo).length;
  return {
    conReferente: stations.filter((s) => conNome.has(s)).length, senzaReferente: stations.filter((s) => !conNome.has(s)),
    dispatcherAttivi: conta(false, true), dispatcherSpenti: conta(false, false), mezziAttivi: conta(true, true), mezziSpenti: conta(true, false),
    giustificativiAttivi: attivi, giustificativiSpenti: giustificativi.length - attivi,
  };
}
