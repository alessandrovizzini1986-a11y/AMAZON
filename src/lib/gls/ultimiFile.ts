/**
 * I file di GLS già caricati, da riaprire senza farli trascinare di nuovo (nel browser). Chi vede quali file lo decide il
 * sito (`elencoFileCondivisi`): sono riservati, e chi non li vede trova la pagina come se non ce ne fosse nessuno.
 */
import { archivia, riprendi } from "@/lib/archivioFile";
import { scaricaCondiviso } from "@/lib/fileCondivisi";
import { elencoFileCondivisi, type FileSulSito } from "@/lib/fileCondivisiServer";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { isPresenzeGls, leggiPresenzeGls, mesePresenzeGls, type PresenzeGls } from "@/domain/gls/presenze";
import { candidatiPresenze, MAX_SCARICATI, PAGINE_PRESENZE_GLS } from "@/domain/gls/ultimiFile";

/** «da te il 05/12, 10:12» */
export const quandoChi = (f: Pick<FileSulSito, "caricatoDa" | "caricatoIl" | "mio">) => `${f.mio ? "da te" : `da ${f.caricatoDa}`} il ${new Date(f.caricatoIl).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })}`;

/** Il file se è già su questo PC, altrimenti null (anche dove il browser non tiene archivi). */
const dalPc = async (x: FileSulSito) => (await riprendi([x.hash], x.sezione).catch(() => []))[0] ?? null;
/** Lo scarica dal sito e lo lascia su questo PC, così la volta dopo non si riscarica. */
const dalSito = async (x: FileSulSito) => { const f = await scaricaCondiviso(x); void archivia([f], x.sezione); return f; };
/** Prima da questo PC, poi dal sito. */
export const prendiFile = async (x: FileSulSito) => (await dalPc(x)) ?? dalSito(x);

export type PresenzeRiprese = {
  trovati: Record<string, { nome: string; dati: PresenzeGls; chi: string }>;
  /** file del mese che ci sono ma non si sono aperti: vanno detti, non sostituiti di nascosto con una versione più vecchia */
  nonAperti: string[];
};

/**
 * Il file presenze di Castel Maggiore dei mesi chiesti (in ordine d'importanza), preso da quelli già caricati in una delle tre
 * pagine: per ogni mese il più recente. Il mese si controlla dal contenuto. Dal sito se ne scaricano al massimo due. Solo le
 * presenze: anagrafica CDL, Badgebox e payroll non si riprendono mai da soli.
 */
export async function riprendiPresenzeGls(mesi: string[], ancora: () => boolean = () => true): Promise<PresenzeRiprese> {
  const out: PresenzeRiprese = { trovati: {}, nonAperti: [] };
  if (!mesi.length) return out;
  const sito = await elencoFileCondivisi(PAGINE_PRESENZE_GLS);
  const letti = new Map<string, PresenzeGls | null>();
  // un file senza mese nel nome si prova per tutti e due i mesi: se non si apre non si riscarica, e si dice una volta sola
  const falliti = new Set<string>();
  let scaricati = 0;
  for (const mese of mesi) {
    for (const x of candidatiPresenze(sito, mese)) {
      if (!ancora()) return out;
      if (falliti.has(x.hash)) break;
      try {
        if (!letti.has(x.hash)) {
          let file = await dalPc(x);
          if (!file) {
            if (scaricati >= MAX_SCARICATI) break;
            scaricati++;
            file = await dalSito(x);
          }
          const g = await workbookToGrids(await file.arrayBuffer());
          const m = isPresenzeGls(g) ? mesePresenzeGls(g) : null;
          letti.set(x.hash, m ? leggiPresenzeGls(g, m) : null);
        }
      } catch { falliti.add(x.hash); if (!out.nonAperti.includes(x.nome)) out.nonAperti.push(x.nome); break; }
      const dati = letti.get(x.hash);
      if (dati?.mese === mese) { out.trovati[mese] = { nome: x.nome, dati, chi: quandoChi(x) }; break; }
    }
  }
  return out;
}
