import { controllaFile, parametriRicerca, Q8, righeDellaRicerca, type Periodo, type RichiestaQ8, type RispostaQ8 } from "@/domain/q8/giro";

/** Il file di un mese, già letto con le funzioni di «Carburante Q8 del mese». */
export type FileQ8 = { anno: number; mese: number; righeExport: number; tenute: number; totale: number; giorni: string[] };
export type EsitoMese =
  | { periodo: Periodo; stato: "salvato"; rifornimenti: number; nuovi: number; tolti: number; totale: number; ultimo: string | null }
  | { periodo: Periodo; stato: "fermo"; blocco: "login" | "captcha" | "muta" }
  | { periodo: Periodo; stato: "errore"; errore: string };

export type Dipendenze<T extends FileQ8> = {
  leggi: (r: RichiestaQ8) => Promise<RispostaQ8>;
  /** apre l'Excel e lo elabora; lancia un errore se non è un export Q8 */
  apri: (file: ArrayBuffer, nome: string) => Promise<T>;
  /** rifornimenti nostri già salvati per quel mese, o null se non ce ne sono */
  tenutePrima: (anno: number, mese: number) => number | null;
  salva: (file: T) => Promise<{ nuovi: number; tolti: number } | { errore: string }>;
  pausa?: (ms: number) => Promise<void>;
  dice?: (testo: string) => void;
};

/** Quante volte si chiede al portale se il file è pronto (una al secondo e mezzo circa). */
const MAX_ATTESE = 60;
const scritto = (p: Periodo) => `${String(p.mese).padStart(2, "0")}/${p.anno}`;

/**
 * Un mese: ricerca con le date, avvio dell'export, attesa, file, controllo e salvataggio. La ricerca va fatta subito prima
 * dell'export: il portale esporta l'ultima ricerca della sessione. Niente si salva se il file non è quello chiesto.
 */
export async function scaricaMese<T extends FileQ8>(periodo: Periodo, d: Dipendenze<T>): Promise<EsitoMese> {
  const pausa = d.pausa ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const fermo = (r: RispostaQ8): EsitoMese | null => r.blocco ? { periodo, stato: "fermo", blocco: r.blocco } : r.status === 0 && !r.errore ? { periodo, stato: "fermo", blocco: "muta" } : r.errore ? { periodo, stato: "errore", errore: r.errore } : null;

  d.dice?.(`Cerco i rifornimenti dal ${periodo.dal} al ${periodo.al}…`);
  const ric = await d.leggi({ percorso: Q8.ricerca, parametri: parametriRicerca(periodo) });
  const f1 = fermo(ric); if (f1) return f1;
  const trovate = righeDellaRicerca(ric.body);
  if (!trovate) return { periodo, stato: "errore", errore: "la ricerca sul portale ha dato una risposta che non conosco" };
  if (trovate.errore) return { periodo, stato: "errore", errore: `il portale dice: ${trovate.errore}` };
  if (trovate.righe.every((n) => n === 0)) return { periodo, stato: "errore", errore: "la ricerca sul portale non ha trovato nessun rifornimento" };

  d.dice?.("Chiedo il file al portale…");
  const avvio = await d.leggi({ percorso: Q8.avvio, parametri: { fmt: "EXCEL" } });
  const f2 = fermo(avvio); if (f2) return f2;
  const id = String((avvio.body as { id?: unknown } | undefined)?.id ?? "");
  if (!/^[\w-]{1,80}$/.test(id)) return { periodo, stato: "errore", errore: "il portale non ha avviato l'export" };

  let pronto = false;
  for (let i = 0; i < MAX_ATTESE && !pronto; i++) {
    const st = await d.leggi({ percorso: Q8.stato + id });
    const f3 = fermo(st); if (f3) return f3;
    const stato = String((st.body as { status?: unknown } | undefined)?.status ?? "").toUpperCase();
    if (stato === "DONE") pronto = true;
    else if (/ERR|FAIL|KO/.test(stato)) return { periodo, stato: "errore", errore: "il portale non è riuscito a preparare il file" };
    else await pausa(500);
  }
  if (!pronto) return { periodo, stato: "errore", errore: "il portale non ha finito di preparare il file" };

  const sc = await d.leggi({ percorso: Q8.file + id, formato: "file" });
  const f4 = fermo(sc); if (f4) return f4;
  if (!sc.file) return { periodo, stato: "errore", errore: "il portale non ha dato il file" };

  let file: T;
  try { file = await d.apri(sc.file, `Q8_${periodo.anno}-${String(periodo.mese).padStart(2, "0")}_fino_al_${periodo.al.slice(0, 2)}.xlsx`); }
  catch (e) { return { periodo, stato: "errore", errore: e instanceof Error ? e.message : "il file non si legge" }; }
  const no = controllaFile({ periodo, attese: trovate.righe, anno: file.anno, mese: file.mese, righeExport: file.righeExport, tenute: file.tenute, giorni: file.giorni, tenutePrima: d.tenutePrima(periodo.anno, periodo.mese) });
  if (no) return { periodo, stato: "errore", errore: `non salvo ${scritto(periodo)}: ${no}` };

  d.dice?.(`Salvo ${file.tenute} rifornimenti di ${scritto(periodo)}…`);
  const s = await d.salva(file);
  if ("errore" in s) return { periodo, stato: "errore", errore: s.errore };
  return { periodo, stato: "salvato", rifornimenti: file.tenute, nuovi: s.nuovi, tolti: s.tolti, totale: file.totale, ultimo: [...file.giorni].sort().at(-1) ?? null };
}

/** Tutti i mesi di oggi, in fila. Se il portale ha fatto uscire l'utente ci si ferma: gli altri mesi non si provano. */
export async function giroQ8<T extends FileQ8>(periodi: Periodo[], d: Dipendenze<T>): Promise<EsitoMese[]> {
  const out: EsitoMese[] = [];
  for (const p of periodi) {
    const e = await scaricaMese(p, d);
    out.push(e);
    if (e.stato === "fermo") break;
  }
  return out;
}
