/**
 * File di forecast letti da una pagina e mai salvati (richiesta #8 del sito, 18/12/2026: un PROF_52_next trascinato,
 * rimasto all'anteprima senza «Conferma e salva», e tutti lo credevano caricato). Ogni file trascinato va nell'archivio
 * condiviso; il forecast salvato ha la stessa impronta (sha256): un file che è nell'archivio ma non tra i forecast è
 * rimasto a metà. Non conta più quando dopo di lui è stato salvato un altro file della stessa linea, o dopo `giorni` giorni.
 */
import { lineaDaNome } from "./mappa";

export type FileTrascinato = { hash: string; nome: string; quando: string; da: string };
export type FileSalvato = { sha256: string; linea: string; caricatoIl: string };
export type NonSalvato = FileTrascinato & { linea: "ND" | "SD" | null };

export const GIORNI_NON_SALVATI = 21;

/** `quando`, `caricatoIl` e `adesso` sono istanti ISO. Dal più recente; lo stesso file trascinato più volte conta una volta. */
export function forecastNonSalvati(trascinati: FileTrascinato[], salvati: FileSalvato[], adesso: string, giorni = GIORNI_NON_SALVATI): NonSalvato[] {
  const impronte = new Set(salvati.map((s) => s.sha256));
  const limite = new Date(new Date(adesso).getTime() - giorni * 86_400_000).toISOString();
  const visti = new Set<string>();
  const out: NonSalvato[] = [];
  for (const t of [...trascinati].sort((a, b) => b.quando.localeCompare(a.quando))) {
    if (visti.has(t.hash)) continue;
    visti.add(t.hash);
    if (impronte.has(t.hash) || t.quando < limite) continue;
    const linea = lineaDaNome(t.nome);
    // superato: dopo di lui è stato salvato un altro forecast della stessa linea (senza linea nel nome: uno qualsiasi)
    if (salvati.some((s) => s.caricatoIl > t.quando && (linea === null || s.linea === linea))) continue;
    out.push({ ...t, linea });
  }
  return out;
}

/** Minuti di attesa prima del promemoria a orario: chi sta guardando il confronto non va disturbato. */
export const MINUTI_PRIMA_DEL_PROMEMORIA = 30;

/** Il segno che tiene insieme avviso e file: sta nell'indirizzo dell'avviso, così lo stesso file non si ricorda due volte alla stessa persona. */
export const segnoFile = (hash: string) => `file=${hash}`;

/** Titolo e testo dell'avviso. Il titolo si può cambiare: a non ripetersi ci pensa `segnoFile`. Il nome del file sta nel testo, perché in testa a ogni pagina sembrava un errore. `tuo` = lo legge chi ha trascinato il file; gli altri (il titolare) leggono chi è stato. */
export function avvisoNonSalvato(f: { nome: string; da: string }, tuo: boolean, quando: string): { titolo: string; testo: string } {
  return {
    titolo: "Un file delle rotte previste aspetta di essere salvato",
    testo: `${tuo ? "Hai trascinato" : `${f.da} ha trascinato`} ${f.nome} il ${quando}, ma nessuno ha premuto «Conferma e salva»: il sito usa ancora le rotte previste di prima. `
      + "Aprilo, guarda cosa cambia e salvalo. Se non serviva, premi «Ho letto».",
  };
}
