/**
 * Promemoria della stima costi dei mezzi (titolare 24/12/2026: «sì»): ogni mese, il primo giorno dell'ultima settimana, il
 * sito ricorda che è ora di mandarla. Regola pura, senza database.
 */
import { festiviAnno } from "@/domain/costi/festivi";
import { MESI_NOMI } from "@/lib/mesi";

const giorno = (mese: string, g: number) => `${mese}-${String(g).padStart(2, "0")}`;
const settimana = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/**
 * Il lunedì dell'ultima settimana del mese. Se il mese finisce di lunedì o di martedì quella settimana è troppo corta e vale
 * il lunedì prima; se il lunedì è festa vale il primo giorno di lavoro dopo.
 */
export function giornoPromemoriaStima(mese: string): string {
  const [a, m] = mese.split("-").map(Number);
  let g = new Date(Date.UTC(a, m, 0)).getUTCDate() - 2;
  while (settimana(giorno(mese, g)) !== 1) g--;
  const feste = new Set(festiviAnno(a).filter((f) => f.station === "TUTTE").map((f) => f.data));
  while (feste.has(giorno(mese, g))) g++;
  return giorno(mese, g);
}

/** Il promemoria da mandare oggi, o null se è presto. Vale fino a fine mese: se quel giorno il sito non l'ha mandato lo recupera. */
export function promemoriaStima(oggi: string, ultimaLista: string | null): { titolo: string; testo: string; href: string } | null {
  const mese = oggi.slice(0, 7);
  if (oggi < giornoPromemoriaStima(mese)) return null;
  const nome = MESI_NOMI[Number(mese.slice(5)) - 1].toLowerCase();
  const lista = ultimaLista ? `L'ultima Lista Targhe caricata è del ${ultimaLista.slice(8, 10)}/${ultimaLista.slice(5, 7)}: se ne hai una più nuova caricala prima.` : "Prima controlla che la Lista Targhe sia aggiornata.";
  return { titolo: `È ora di mandare la stima costi dei mezzi di ${nome}`, testo: `Apri la pagina, premi «Copia per la mail» e incollala. ${lista}`, href: "/vehicles/costi" };
}
